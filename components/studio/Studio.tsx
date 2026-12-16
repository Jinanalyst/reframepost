"use client";
import { makeLink } from "@/app/growth/actions";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { StudioData, StudioItem, DayCell } from "@/lib/studio/server";
import { dayLabel, DOW_LABELS, STATUS_LABEL, weekday, type PublishMode } from "@/lib/calendar/core";
import { guard } from "@/lib/studio/guard";
import type { ScoreContext } from "@/lib/studio/scores";
import DraftScores from "./DraftScores";

const POLL_MS = 15_000;
const FORMAT: Record<string, string> = { story: "Story", insight: "Insight", list: "List", contrarian: "Contrarian", short: "Short" };
const CELL: Record<DayCell["status"], string> = {
  empty: "border border-dashed border-line bg-[#FAFAF8] text-muted",
  draft: "bg-black/5 text-muted",
  awaiting_approval: "bg-amber-50 text-amber-800",
  scheduled: "bg-blue-50 text-brand",
  manual_due: "bg-violet-100 text-violet-800",
  publishing: "bg-amber-100 text-amber-900",
  published: "bg-green-50 text-green-800",
  failed: "bg-red-50 text-red-700",
  cancelled: "bg-black/5 text-muted",
};
const CELL_TEXT: Record<DayCell["status"], string> = {
  empty: "Empty slot", draft: "Draft", awaiting_approval: "Needs approval", scheduled: "Scheduled", manual_due: "Post it yourself",
  publishing: "Publishing…", published: "Published · confirmed", failed: "Failed · retry", cancelled: "Cancelled",
};
const QUEUE_LABEL: Partial<Record<StudioItem["status"], string>> = {
  awaiting_approval: "Awaiting your approval", draft: "Draft", scheduled: "Scheduled", failed: "Failed", manual_due: "Manual action needed", publishing: "Publishing",
};
const firstLine = (t: string) => t.split("\n").find((l) => l.trim())?.trim() ?? "Untitled";
const PLACEHOLDER = /\[tracking link\]/i;

async function post(body: object) {
  const r = await fetch("/api/studio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Something went wrong.");
  return j;
}

export default function Studio({ tz, slotTime, voice, website, scoreContext }: { website: string | null; tz: string; slotTime: string; voice: boolean; scoreContext: ScoreContext }) {
  const router = useRouter();
  const [data, setData] = useState<StudioData | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [base, setBase] = useState(""); // what the server has for the selected draft
  const [local, setLocal] = useState("");
  const [mode, setMode] = useState<PublishMode>("auto");
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [hook, setHook] = useState<{ score: number; verdict: string; tip: string; for: string } | null>(null);
  const [linkForm, setLinkForm] = useState<{ destination: string; campaign: string } | null>(null);
  const selRef = useRef<string | null>(null);
  const baseRef = useRef(base);
  baseRef.current = base;
  const dirtyRef = useRef(false);

  const item = data?.items.find((i) => i.draftId === sel) ?? null;
  const dirty = !!item && text.trim() !== base.trim();
  dirtyRef.current = dirty;

  const pick = useCallback((it: StudioItem | null, d: StudioData | null) => {
    selRef.current = it?.draftId ?? null;
    setSel(it?.draftId ?? null);
    setText(it?.text ?? ""); setBase(it?.text ?? "");
    setLocal(it?.local && it.local > (d ? d.today : "") ? it.local : d?.nextSlotLocal ?? "");
    setMode(it?.mode ?? "auto");
    setChecked(false); setHook(null); setLinkForm(null); setMsg(null);
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/studio", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) { setLoadErr(j.error ?? "Couldn't load Content Studio."); return; }
      setLoadErr("");
      const d = j as StudioData;
      setData(d);
      const cur = d.items.find((i) => i.draftId === selRef.current);
      if (!selRef.current || !cur) { if (!dirtyRef.current) pick(d.items[0] ?? null, d); return; }
      // Live update of the open draft, unless the user is mid-edit.
      if (!dirtyRef.current) { if (cur.text !== baseRef.current) setChecked(false); setText(cur.text); setBase(cur.text); }
    } catch { setLoadErr("Couldn't reach the server. Retrying…"); }
  }, [pick]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") load(); };
    const t = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [load]);

  const g = useMemo(() => guard(text, item?.source ?? ""), [text, item?.source]);
  const locked = item?.status === "publishing";
  const hasLink = /\/r\/[0-9a-f-]{36}\b/i.test(text);

  async function act(kind: "save" | "approve") {
    if (!item) return;
    setBusy(kind); setMsg(null);
    try {
      if (kind === "save") {
        const j = await post({ action: "save", draftId: item.draftId, text });
        setBase(text);
        setMsg({ ok: true, text: j.changed ? (item.status === "scheduled" ? "Saved. It needs your approval again before it posts." : "Saved to Content Studio.") : "No changes to save." });
      } else {
        await post({ action: "approve", draftId: item.draftId, text, local, mode, checked });
        setBase(text);
        setMsg({ ok: true, text: mode === "manual" ? "Approved. We'll remind you when it's time to post it." : "Approved and scheduled. It publishes from our server, even with this tab closed." });
        setChecked(false);
      }
      router.refresh();
      await load();
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(null);
  }

  async function scoreHook() {
    setBusy("hook");
    try { const j = await post({ action: "hook", text }); setHook({ ...j, for: text.split(/\n\s*\n/)[0] }); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(null);
  }

  async function addLink() {
    if (!item || !linkForm) return;
    setBusy("link"); setMsg(null);
    try {
      const result = await makeLink(firstLine(text), linkForm.destination.trim(), linkForm.campaign.trim());
      if (!result.url) throw new Error(result.error);
      if (selRef.current !== item.draftId) { setBusy(null); return; }
      const url = result.url;
      setChecked(false);
      setText(t => PLACEHOLDER.test(t) ? t.replace(PLACEHOLDER, url) : t.trimEnd() + "\n\n" + url);
      setLinkForm(null);
      setMsg({ ok: true, text: "Tracking link added. Save the draft to attach it." });
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
    setBusy(null);
  }

  const weekTitle = data ? `${dayLabel(data.week[0].day)}–${data.week[6].day.slice(5, 7) === data.week[0].day.slice(5, 7) ? Number(data.week[6].day.slice(8)) : dayLabel(data.week[6].day)}` : "";
  const hookStale = hook && hook.for !== text.split(/\n\s*\n/)[0];

  return (
    <div className="min-w-0">
      <span className="eyebrow">Content Studio</span>
      <h1 className="mt-2 text-[40px] leading-tight">Review, approve, schedule</h1>
      <p className="mt-1 text-[15px] text-muted">Review your drafts and approve the exact text before publishing.</p>

      {loadErr && <p role="alert" className="mt-4 text-sm text-red-700">{loadErr}</p>}
      {!data && !loadErr && <p className="mt-8 text-muted">Loading…</p>}

      {data && (
        <>
          <section className="card mt-6 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-sans text-base font-semibold">Publishing calendar · {weekTitle}</h2>
              <Link href="/dashboard/calendar" className="text-xs text-muted hover:text-ink">LinkedIn · {slotTime} your time</Link>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {data.week.map((c) => {
                const first = data.items.find((i) => i.local?.startsWith(c.day));
                return (
                  <button key={c.day} disabled={!first || !!busy} onClick={() => first && (!dirty || confirm("Discard your unsaved edits?")) && pick(first, data)}
                    className={`min-h-[64px] rounded-xl px-3 py-2 text-left text-[13px] enabled:hover:ring-1 enabled:hover:ring-ink/20 ${CELL[c.status]} ${c.day === data.today ? "ring-2 ring-ink/70" : ""}`}>
                    <span className="block font-semibold">{DOW_LABELS[weekday(c.day)]} <span className="font-normal opacity-70">{Number(c.day.slice(8))}</span></span>
                    {CELL_TEXT[c.status]}{c.count > 1 ? ` · ${c.count}` : ""}
                  </button>
                );
              })}
            </div>
          </section>

          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
            <section className="min-w-0">
              <h2 className="font-sans text-base font-semibold">Queue <span className="font-normal text-muted">· {data.items.length}</span></h2>
              {data.items.length === 0 && (
                <div className="card mt-3 p-5 text-sm text-muted">Nothing waiting. <Link href="/dashboard" className="font-semibold text-brand">Reframe a tweet</Link> to make a draft.</div>
              )}
              <ul className="mt-3 space-y-3">
                {data.items.map((it) => (
                  <li key={it.draftId}>
                    <button disabled={!!busy} onClick={() => { if (dirty && !confirm("Discard your unsaved edits?")) return; pick(it, data); }} aria-current={sel === it.draftId}
                      className="w-full rounded-2xl border border-line bg-white px-5 py-4 text-left hover:border-ink/30 aria-[current=true]:border-2 aria-[current=true]:border-brand aria-[current=true]:px-[19px] aria-[current=true]:py-[15px]">
                      <span className={`text-[13px] font-medium ${it.status === "awaiting_approval" ? "text-brand" : it.status === "failed" ? "text-red-700" : "text-muted"}`}>{QUEUE_LABEL[it.status] ?? STATUS_LABEL[it.status]}</span>
                      <span className="mt-0.5 block truncate font-semibold">{firstLine(it.text)}</span>
                      <span className="mt-0.5 block text-[13px] text-muted">
                        {it.mode === "manual" ? "Manual" : "LinkedIn"}{it.format ? ` · ${FORMAT[it.format] ?? it.format}` : ""} · {it.when ?? "no slot yet"}{it.links.length ? " · tracked" : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            {item && (
              <section className="card min-w-0 p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-sans text-base font-semibold text-brand">LinkedIn draft{item.format ? ` · ${FORMAT[item.format] ?? item.format}` : ""}</h2>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={scoreHook} disabled={busy === "hook" || !text.trim()} className="chip min-h-[32px] border border-line bg-[#F4F4F0] text-ink hover:border-ink/30" title={hook?.tip}>
                      {busy === "hook" ? "Scoring…" : hook ? `Hook score ${hook.score}/100${hookStale ? " · re-check" : ""}` : "Check hook score"}
                    </button>
                    <Link href="/dashboard#voice-panel" className="chip min-h-[32px] border border-line bg-[#F4F4F0] text-ink">Voice DNA: {voice ? "on" : "add samples"}</Link>
                  </div>
                </div>
                {hook && <p className="mt-2 text-xs text-muted">{hook.verdict} {hook.tip}</p>}

                {item.source.trim() && (
                  <div className="mt-4 rounded-xl bg-[#F4F4F0] px-4 py-3">
                    <div className="text-xs font-medium text-muted">Original</div>
                    <p className="mt-1 whitespace-pre-wrap break-words text-[15px]">{item.source}</p>
                  </div>
                )}

                {item.error && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700">{item.error}</p>}

                <label htmlFor="studio-text" className="mt-5 block text-sm font-semibold">Post text · edit before approving</label>
                <textarea id="studio-text" value={text} disabled={locked || !!busy} onChange={(e) => { setText(e.target.value); setChecked(false); if (e.target.value.trim() === base.trim()) setMode(item.mode); }} rows={9} maxLength={3000}
                  className="field mt-2 min-h-[200px] resize-y text-[15px] leading-relaxed" />
                <div className="mt-1 text-right text-xs text-muted tabular-nums">{text.length.toLocaleString()} / 3,000{dirty ? " · unsaved" : ""}</div>

                <DraftScores text={text} context={scoreContext} />

                <div className={`mt-3 rounded-xl px-4 py-3 text-sm ${g.ok ? "bg-green-50 text-green-900" : "bg-amber-50 text-amber-900"}`} aria-live="polite">
                  <div className="font-semibold">Anti-Slop Guard</div>
                  <ul className="mt-1 space-y-0.5">
                    <li>{g.figures.ok ? "✓ Detected figures match the source" : `⚠ Figures not in the source: ${g.figures.added.join(", ")}`}</li>
                    <li>{g.cliches.length ? `⚠ Clichés: ${g.cliches.map((c) => `“${c}”`).join(", ")}` : "✓ No listed clichés"}{g.addedQuestion ? " · ⚠ Added a closing question" : " · ✓ No added closing question"}</li>
                    {g.hashtags && <li>⚠ Hashtags the source didn&apos;t have</li>}
                  </ul>
                  <p className="mt-1 text-xs opacity-80">Pattern checks can miss errors. Verify names, claims and context before posting.</p>
                </div>

                <div className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                  <label className="block"><span className="font-semibold">Publish to</span>
                    <select className="field mt-1 !py-2 text-sm" value={mode} onChange={(e) => setMode(e.target.value as PublishMode)} disabled={locked || !!busy || (!dirty && ["scheduled", "failed", "manual_due"].includes(item.status))}>
                      <option value="auto">LinkedIn (your profile)</option>
                      <option value="manual">Manual: I&apos;ll post it</option>
                    </select>
                  </label>
                  <label className="block"><span className="font-semibold">When</span> <span className="text-xs text-muted">({tz})</span>
                    <input type="datetime-local" className="field mt-1 !py-2 text-sm" value={local} onChange={(e) => setLocal(e.target.value)} disabled={locked} />
                  </label>
                  <div><span className="font-semibold">Tracking link</span>
                    <div className="mt-1 flex min-h-[42px] items-center">
                      {hasLink ? <span className="text-green-800">✓ added</span>
                        : !website ? <Link className="font-semibold text-brand" href="/growth?view=Settings">Set up Business Profile</Link>
                        : <button className="font-semibold text-brand hover:underline" onClick={() => setLinkForm({ destination: website, campaign: "" })} disabled={locked}>+ Add tracking link</button>}
                    </div>
                  </div>
                </div>
                {mode === "auto" && !data.linkedin.connected && <p className="mt-2 text-sm text-amber-800">LinkedIn isn&apos;t connected. <a className="font-semibold text-brand" href="/api/linkedin/connect">Connect LinkedIn</a> or choose manual.</p>}

                {linkForm && (
                  <form className="mt-3 grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[1fr_180px_auto]" onSubmit={(e) => { e.preventDefault(); addLink(); }}>
                    <input className="field !py-2 text-sm" placeholder="https://yourproduct.com/pricing" type="url" required value={linkForm.destination} autoFocus aria-label="Where the link goes"
                      onChange={(e) => setLinkForm({ ...linkForm, destination: e.target.value })} />
                    <input className="field !py-2 text-sm" placeholder="Campaign" required maxLength={80} value={linkForm.campaign} aria-label="Campaign"
                      onChange={(e) => setLinkForm({ ...linkForm, campaign: e.target.value })} />
                    <div className="flex gap-2"><button className="btn btn-dark !py-2" disabled={!!busy || !linkForm.campaign.trim() || !linkForm.destination.trim()}>Add</button><button type="button" className="btn !py-2" onClick={() => setLinkForm(null)}>Cancel</button></div>
                    <p className="text-xs text-muted sm:col-span-3">Use an HTTPS URL on your Business Profile website. We add campaign tags and track clicks.{" "}<Link href="/growth?view=Conversions" className="text-brand">(set up tracking)</Link>.</p>
                  </form>
                )}

                <label className="mt-5 flex cursor-pointer items-center gap-3 text-[15px]">
                  <input type="checkbox" className="h-5 w-5 accent-[#0a66c2]" checked={checked} onChange={(e) => setChecked(e.target.checked)} disabled={locked} />
                  I checked names, claims and context in this post
                </label>

                {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm ${msg.ok ? "text-green-800" : "text-red-700"}`}>{msg.text}</p>}
                {item.status === "scheduled" && !dirty && <p className="mt-3 text-sm text-muted">Approved and scheduled for {item.when}. Editing sends it back for approval.</p>}

                <div className="mt-5 flex flex-wrap justify-end gap-3">
                  <button className="btn btn-lg" onClick={() => act("save")} disabled={!!busy || locked || !dirty}>{busy === "save" ? "Saving…" : "Save to Content Studio"}</button>
                  <button className="btn btn-blue btn-lg" onClick={() => act("approve")} disabled={!!busy || locked || !checked || !local || !text.trim()}>
                    {busy === "approve" ? "Approving…" : item.status === "scheduled" && !dirty ? "Update time" : "Approve & schedule"}
                  </button>
                </div>
              </section>
            )}
          </div>
        </>
      )}
    </div>
  );
}
