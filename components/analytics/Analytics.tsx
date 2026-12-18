"use client";
import Evidence from "./Evidence";
import PerformanceLearning from "./PerformanceLearning";
import { learnFromPerformance } from "@/lib/analytics/learning";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  delta, fmtInt, fmtMoney, fmtPct, logWidth, pct, RANGES, SOURCE_LABEL, type ContentRow, type RangeDays, type Report,
} from "@/lib/analytics/core";
import { dayLabel } from "@/lib/calendar/core";

const POLL_MS = 10_000;

function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

function Kpi({ label, value, note, tone = "plain" }: { label: string; value: string; note: React.ReactNode; tone?: "plain" | "dark" | "empty" }) {
  const cls = tone === "dark" ? "border-ink bg-ink text-white" : tone === "empty" ? "border-dashed border-line bg-transparent" : "border-line bg-white";
  return (
    <div className={`rounded-2xl border px-5 py-4 ${cls}`}>
      <div className={`text-[13px] ${tone === "dark" ? "text-white/85" : "text-muted"}`}>{label}</div>
      <div className="mt-1 font-display text-[30px] font-bold leading-tight tabular-nums">{value}</div>
      <div className={`mt-1 text-xs ${tone === "dark" ? "text-white/90" : "text-muted"}`}>{note}</div>
    </div>
  );
}

function ImpressionsCell({ row, onSaved }: { row: ContentRow; onSaved: () => void }) {
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!edit) return <div>
    {fmtInt(row.impressions)}
    <button className="block ml-auto whitespace-nowrap text-xs font-semibold text-brand hover:underline" onClick={() => setEdit(true)}>+ Add impressions</button>
  </div>;
  const save = async (amount: number) => {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/analytics", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "impressions", link: row.id, amount }) });
      if (!r.ok) { setErr((await r.json()).error ?? "Couldn't save."); return; }
      setVal(""); setEdit(false); onSaved();
    } catch { setErr("Couldn't save. Check your connection."); }
    finally { setBusy(false); }
  };
  return (
    <form className="flex items-center justify-end gap-1" onSubmit={(e) => { e.preventDefault(); const n = val.trim() === "" ? null : Number(val.replace(/[, ]/g, "")); if (n === null || !Number.isInteger(n) || n < 0 || n > 100_000_000) { setErr("Whole number"); return; } save(n); }}>
      <input autoFocus inputMode="numeric" aria-label={`Impressions for ${row.title}`} className="w-24 rounded-lg border border-line px-2 py-1 text-right text-sm" value={val} onChange={(e) => setVal(e.target.value)} />
      <button disabled={busy} className="rounded-lg bg-ink px-2 py-1 text-xs font-semibold text-white">Save</button>
      <button type="button" className="px-1 text-xs text-muted" onClick={() => setEdit(false)}>Cancel</button>
      {err && <span role="alert" className="text-xs text-red-700">{err}</span>}
    </form>
  );
}

/** Results: KPIs, the customer funnel and per-post tables. The range is kept in ?days= so the rest of the page follows it. */
export default function Analytics({ userId, initialRange = 30 }: { userId: string; initialRange?: RangeDays }) {
  const [range, setRangeState] = useState<RangeDays>(initialRange);
  const router = useRouter(), path = usePathname(), params = useSearchParams();
  const setRange = (r: RangeDays) => {
    setRangeState(r);
    const next = new URLSearchParams(params);
    next.set("days", String(r));
    router.replace(path + "?" + next, { scroll: false });
  };
  const [data, setData] = useState<Report | null>(null);
  const [err, setErr] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [flash, setFlash] = useState(false);
  const lastLive = useRef<string | null>(null);

  const request = useRef(0);
  const load = useCallback(async (r: RangeDays) => {
    const seq = ++request.current;
    try {
      const res = await fetch(`/api/analytics?range=${r}`, { cache: "no-store" });
      const j = await res.json();
      if (seq !== request.current) return;
      if (!res.ok) { setErr(j.error ?? "Couldn't load analytics."); return; }
      setErr("");
      const newest = (j as Report).live[0]?.at ?? null;
      if (lastLive.current !== null && newest && newest !== lastLive.current) { setFlash(true); setTimeout(() => setFlash(false), 1500); }
      lastLive.current = newest;
      setData(j);
    } catch { if (seq === request.current) setErr("Couldn't reach the server. Retrying…"); }
  }, []);

  useEffect(() => { setData(null); lastLive.current = null; load(range); }, [range, load]);
  // Live: refresh every 10 s while the tab is visible, and right away when it comes back.
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") load(range); };
    const t = setInterval(tick, POLL_MS);
    const c = setInterval(() => setNow(Date.now()), 1000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); clearInterval(c); document.removeEventListener("visibilitychange", tick); };
  }, [range, load]);

  const t = data?.current, f = data?.funnel;
  const lesson = useMemo(() => data ? learnFromPerformance(data.content) : null, [data]);
  const maxWeek = Math.max(1, ...(data?.weeks ?? []).map((w) => w.server + w.manual));
  const top = Math.max(f?.impressions ?? 0, f?.clicks ?? 0, f?.visitors ?? 0, f?.signups ?? 0, f?.customers ?? 0, 1);
  const steps = f ? [
    { label: <>Impressions <span className="text-muted">(LinkedIn, added manually)</span></>, n: f.impressions, rate: null as number | null, color: "bg-brand" },
    { label: "Link clicks", n: f.clicks, rate: f.impressions ? pct(f.clicks, f.impressions) : null, color: "bg-brand" },
    { label: "Visitors from tracked links", n: f.visitors, rate: pct(f.visitors, f.clicks), color: "bg-brand" },
    { label: "Signups", n: f.signups, rate: pct(f.signups, f.visitors), color: "bg-brand" },
    { label: "Customers", n: f.customers, rate: pct(f.customers, f.signups), color: "bg-[#1F2A44]" },
  ] : [];
  const empty = data && !data.live.length;
  const change = (key: keyof Report["current"], fallback: string) => {
    if (!data) return fallback;
    const d = delta(data.current[key], data.previous[key]);
    return d ? d + " vs previous " + range + " days" : fallback;
  };

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[34px] leading-tight">Results</h1>
        <span className="inline-flex items-center gap-1.5 rounded-md bg-green-50 px-2 py-0.5 text-xs font-semibold text-green-800" aria-live="polite">
          <span className={`h-1.5 w-1.5 rounded-full bg-[#1F8A4C] ${flash ? "animate-ping" : "animate-pulse"}`} aria-hidden="true" />
          Live{data ? ` · updated ${ago(data.generatedAt, now)}` : ""}
        </span>
      </div>
      <p className="mt-1 text-[15px] text-muted">See which posts and campaigns led to signups, inquiries and purchases.</p>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {data && <Link className="rounded-full border border-line bg-white px-4 py-3 text-sm font-medium text-brand" href={data.profile ? "/app/settings?tab=tracking" : "/app/settings?tab=profile"}>
          {data.profile ? "Website tracking · " + new URL(data.profile.website).hostname : "+ Set up Business Profile"}
        </Link>}
        <div role="tablist" aria-label="Date range" className="inline-flex flex-wrap items-center rounded-full border border-line bg-white p-1">
          {RANGES.map((r) => (
            <button key={r} role="tab" aria-selected={range === r} onClick={() => setRange(r)}
              className="min-h-[36px] rounded-full px-4 text-sm font-medium text-ink/80 aria-selected:bg-ink aria-selected:font-semibold aria-selected:text-white">{r} days</button>
          ))}
          {data && <span className="px-4 text-sm text-ink/80">{dayLabel(data.range.from)} – {dayLabel(data.range.to)}</span>}
        </div>
      </div>

      {err && <p role="alert" className="mt-4 text-sm text-red-700">{err}</p>}
      {!data && !err && <p className="mt-8 text-muted">Loading live numbers…</p>}

      {data && t && f && (
        <>
          {empty && (
            <div className="mt-5 rounded-2xl border border-brand/20 bg-[#EEF5FC] px-5 py-4 text-sm text-ink">
              <b>No events yet in this range.</b>{" "}
              {data.profile ? "Numbers appear here within seconds of the first visit, click or signup." : "Connect your website and add a tracking link to a post to start counting."}{" "}
              <Link className="font-semibold text-brand" href={data.profile ? "/app/create" : "/app/settings?tab=profile"}>{data.profile ? "Add a tracking link to a post in Create" : "Set up Business Profile"} →</Link>
            </div>
          )}

          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Kpi label="Published posts" value={fmtInt(t["Published Posts"])} note={change("Published Posts", "Posts Reframe published")} />
            <Kpi label="Website visitors" value={fmtInt(f.visitors)} note={change("Website Visitors", "Tracked visits and manual counts")} />
            <Kpi label="Signups" value={fmtInt(t.Signups)} note={change("Signups", "Server and manual entries")} />
            <Kpi label="Customers" value={fmtInt(t.Customers)} note={change("Customers", "Unique buyers and manual counts")} />
            <Kpi tone="dark" label="Revenue" value={fmtMoney(data.revenue)} note={fmtInt(data.purchases) + " purchases · USD"} />
            <Kpi label="Total impressions" value={fmtInt(f.impressions)} note={change("Total Impressions", "Add impressions below")} />
            <Kpi label="Link clicks" value={fmtInt(f.clicks)} note={change("Link Clicks", "Known bots and previews filtered")} />
            <Kpi label="Leads" value={fmtInt(t.Leads)} note={change("Leads", "Demo requests and inquiries")} />
            <Kpi label="Visitor → signup" value={fmtPct(t["Conversion Rate"])} note={change("Conversion Rate", "Matched visitor IDs only")} />
          </div>

          <h2 className="mt-10 text-2xl">What brought you customers</h2>
          {!err && <div className="mt-4"><PerformanceLearning lesson={lesson} days={data.range.days} nextStrategy /></div>}
          <Evidence data={data} userId={userId} stale={!!err} />
          <div className="mt-6 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
            <section className="rounded-3xl border border-line bg-white p-6">
              <div className="flex items-center justify-between"><h2 className="font-sans text-base font-semibold">Customer acquisition funnel · tracked content only</h2><span className="text-xs text-muted">Step rate</span></div>
              <ol className="mt-4 space-y-3">
                {steps.map((s, i) => (
                  <li key={i}>
                    <div className="flex items-baseline justify-between text-sm"><span>{s.label}</span>
                      <span className="tabular-nums"><b>{fmtInt(s.n)}</b>{i > 0 && <span className="text-muted"> · {fmtPct(s.rate)}</span>}</span></div>
                    <div className="mt-1 h-3 rounded-full bg-[#F0F0EC]"><div className={`h-3 rounded-full ${s.color} transition-[width] duration-700`} style={{ width: `${logWidth(s.n ?? 0, top)}%` }} /></div>
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-xs text-muted">Bars use a log scale so small steps stay visible. Step rates compare totals, including manual entries.</p>
            </section>

            <section className="rounded-3xl border border-line bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-sans text-base font-semibold">Signups per week</h2>
                <div className="flex gap-3 text-xs"><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand" />Server</span><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#C9C8C0]" />Manual</span></div>
              </div>
              <div className="mt-4 flex h-[210px] items-end gap-2 border-b border-line" role="img" aria-label={`Signups per week: ${data.weeks.map((w) => `${dayLabel(w.label)} ${w.server + w.manual}`).join(", ")}`}>
                {data.weeks.map((w) => {
                  const total = w.server + w.manual;
                  return (
                    <div key={w.label} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${w.server} server · ${w.manual} manual`}>
                      <span className="mb-1 text-xs font-semibold tabular-nums">{total}</span>
                      <div className="flex w-full max-w-[56px] flex-col overflow-hidden rounded-t-md transition-all duration-700" style={{ height: `${(total / maxWeek) * 82}%` }}>
                        <div className="bg-[#C9C8C0]" style={{ flex: w.manual }} />
                        <div className="bg-brand" style={{ flex: w.server }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex gap-2">{data.weeks.map((w) => <span key={w.label} className="flex-1 truncate text-center text-xs text-muted">{data.weeks.length > 6 ? dayLabel(w.label).replace(/^\w+ /, "") : dayLabel(w.label)}</span>)}</div>
            </section>
          </div>

          <div className="mt-7 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-sans text-base font-semibold">Channel performance</h2>
            <span className="text-xs text-muted">Grouped by tracking link source</span>
          </div>
          <div className="mt-2 overflow-x-auto rounded-2xl border border-line bg-white">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="border-b border-line text-right [&>th]:px-4 [&>th]:py-3 [&>th]:font-semibold"><th className="!text-left">Channel (utm_source)</th><th>Visitors</th><th>Leads</th><th>Signups</th><th>Purchases</th><th>Revenue</th><th>Visit → signup</th></tr></thead>
              <tbody>
                {data.channels.map((c) => {
                  const r = pct(c.signups, c.visitors);
                  return (
                    <tr key={c.source} className={`border-b border-line text-right tabular-nums [&>td]:px-4 [&>td]:py-3 ${c.source === "direct" ? "bg-[#FAFAF8] text-muted" : ""}`}>
                      <td className="!text-left">{Object.hasOwn(SOURCE_LABEL, c.source) ? SOURCE_LABEL[c.source] : c.source}</td><td>{fmtInt(c.visitors)}</td><td>{fmtInt(c.leads)}</td><td>{fmtInt(c.signups)}</td><td>{fmtInt(c.purchases)}</td><td>{fmtMoney(c.revenue)}</td>
                      <td>{fmtPct(r)}</td>
                    </tr>
                  );
                })}
                {data.channels.length > 0 && (
                  <tr className="text-right font-semibold tabular-nums [&>td]:px-4 [&>td]:py-3"><td className="!text-left">Total</td><td>{fmtInt(f.visitors)}</td><td>{fmtInt(t.Leads)}</td><td>{fmtInt(t.Signups)}</td><td>{fmtInt(data.purchases)}</td><td>{fmtMoney(data.revenue)}</td><td>{fmtPct(pct(t.Signups, f.visitors))}</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-7 grid gap-5 xl:grid-cols-[1fr_1.25fr]">
            <section className="min-w-0">
              <h2 className="font-sans text-base font-semibold">Campaign performance <span className="font-normal text-muted">· utm_campaign</span></h2>
              <div className="mt-2 overflow-x-auto rounded-2xl border border-line bg-white">
                <table className="w-full min-w-[440px] text-sm">
                  <thead><tr className="border-b border-line text-right [&>th]:px-4 [&>th]:py-3 [&>th]:font-semibold"><th className="!text-left">Campaign</th><th>Visitors</th><th>Signups</th><th>Purchases</th><th>Revenue</th></tr></thead>
                  <tbody>
                    {data.campaigns.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">No campaigns yet. Give a tracking link a campaign name when you add it in Create.</td></tr>}
                    {data.campaigns.map((c) => (
                      <tr key={c.campaign} className="border-b border-line text-right tabular-nums last:border-0 [&>td]:px-4 [&>td]:py-3"><td className="!text-left">{c.campaign}</td><td>{fmtInt(c.visitors)}</td><td>{fmtInt(c.signups)}</td><td>{fmtInt(c.purchases)}</td><td>{fmtMoney(c.revenue)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="min-w-0">
              <h2 className="font-sans text-base font-semibold">Content performance <span className="font-normal text-muted">· by content ID</span></h2>
              <div className="mt-2 overflow-x-auto rounded-2xl border border-line bg-white">
                <table className="w-full min-w-[560px] text-sm">
                  <thead><tr className="border-b border-line text-right [&>th]:px-4 [&>th]:py-3 [&>th]:font-semibold"><th className="!text-left">Post</th><th>Impressions</th><th>Clicks</th><th>Visitors</th><th>Signups</th></tr></thead>
                  <tbody>
                    {data.content.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-muted">No tracked posts yet. <Link href="/app/create" className="font-semibold text-brand">Add a tracking link</Link> to a post.</td></tr>}
                    {data.content.map((c) => (
                      <tr key={c.id} className="border-b border-line text-right tabular-nums last:border-0 [&>td]:px-4 [&>td]:py-3">
                        <td className="max-w-[260px] !text-left"><div className="truncate font-medium" title={c.title}>{c.title}</div><div className="text-xs text-muted">{c.campaign ?? "No campaign"} · {c.id.slice(0, 8)}</div></td>
                        <td><ImpressionsCell row={c} onSaved={() => load(range)} /></td>
                        <td>{fmtInt(c.clicks)}</td><td>{fmtInt(c.visitors)}</td>
                        <td>{fmtInt(c.signups)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <section className="mt-7 rounded-2xl border border-line bg-white p-5">
            <div className="flex items-center justify-between"><h2 className="font-sans text-base font-semibold">Live events</h2><span className="text-xs text-muted">Refreshes every 10 seconds</span></div>
            {data.live.length === 0 ? <p className="mt-3 text-sm text-muted">Nothing yet. Open your site with a tracking link to see the first visit arrive here.</p> : (
              <ul className="mt-3 divide-y divide-line text-sm">
                {data.live.map((e, i) => (
                  <li key={`${e.at}-${i}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="min-w-0 flex-1 truncate"><b>{e.kind}</b> · {e.title}</span>
                    <span className="text-muted">{e.server ? "Server" : "Manual"} · {e.kind === "Purchase" && e.value !== null ? fmtMoney(e.value) : fmtInt(e.amount)}</span>
                    <span className="text-xs text-muted tabular-nums">{ago(e.at, now)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="mt-5 grid gap-5 rounded-2xl border border-line bg-white p-5 text-sm md:grid-cols-3">
            <div><div className="font-semibold text-green-800">✓ Verified only</div><p className="mt-1 text-ink/80">Revenue includes only server purchases with a value. Manual purchases count toward customers and purchases.</p></div>
            <div><div className="font-semibold">Website events</div><p className="mt-1 text-ink/80">Send visits, signups and purchase values in cents. <Link className="text-brand" href="/app/settings?tab=tracking">Set up server events</Link></p></div>
            <div><div className="font-semibold">&quot;—&quot; vs &quot;0&quot;</div><p className="mt-1 text-ink/80">— means no value was recorded or a rate is unavailable. 0 means a zero count or value.</p></div>
          </div>
        </>
      )}
    </div>
  );
}
