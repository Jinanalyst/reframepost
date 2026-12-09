"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Format = "story" | "insight" | "short";
type Out = Record<Format, string>;
type Metrics = { likes: number; retweets: number; replies: number; quotes: number; bookmarks: number; impressions: number };
export type TopTweet = { id: string; text: string; why: string; date: string; m: Metrics };
type XInfo = { username: string; lastSynced: string | null; syncsLeft: number; error: string | null } | null;

const TABS: [Format, string][] = [["story", "Story"], ["insight", "Insight"], ["short", "Short"]];
const n = (v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v));

function TweetMetrics({ m }: { m: Metrics }) {
  const items: [string, number][] = [["likes", m.likes], ["reposts", m.retweets], ["replies", m.replies], ["quotes", m.quotes], ["bookmarks", m.bookmarks]];
  if (m.impressions) items.push(["views", m.impressions]);
  return <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">{items.map(([l, v]) => <span key={l}><b className="font-semibold text-ink">{n(v)}</b> {l}</span>)}</div>;
}

export default function Reframer({ nextSlot, tz, x, top, linkedin }: {
  nextSlot: string | null; tz: string; x: XInfo; top: TopTweet[]; linkedin: { connected: boolean; expired: boolean };
}) {
  const router = useRouter();
  const [tweet, setTweet] = useState("");
  const [src, setSrc] = useState<{ text: string; tweetId?: string }>({ text: "" });
  const [out, setOut] = useState<Out | null>(null);
  const [tab, setTab] = useState<Format>("story");
  const [text, setText] = useState("");
  const [variation, setVariation] = useState(0);
  const [busy, setBusy] = useState<string>("");
  const [msg, setMsg] = useState<{ t: string; ok?: boolean; reconnect?: boolean }>({ t: "" });
  const [pickTime, setPickTime] = useState(false);
  const [local, setLocal] = useState("");
  const [syncMsg, setSyncMsg] = useState(x?.error ?? "");

  async function gen(v: number, from?: { text: string; tweetId?: string }) {
    const source = from ?? (v ? src : { text: tweet });
    setBusy(from?.tweetId ? `t:${from.tweetId}` : "gen"); setMsg({ t: "" });
    const r = await fetch("/api/rewrite", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(source.tweetId ? { tweetId: source.tweetId, variation: v } : { tweet: source.text, variation: v }) });
    const j = await r.json().catch(() => ({})); setBusy("");
    if (!r.ok) return setMsg({ t: j.error || "Server error. Please try again." });
    setSrc({ text: j.source ?? source.text, tweetId: source.tweetId }); setOut(j.outputs); setVariation(v); setText(j.outputs[tab]);
    setPickTime(false);
    if (source.tweetId) router.refresh(); // the tweet is now marked used
    document.getElementById("result")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function pick(k: Format) { setTab(k); if (out) setText(out[k]); }

  async function schedule(when: { type: "now" } | { type: "next" } | { type: "at"; local: string }) {
    setBusy(when.type); setMsg({ t: "" });
    const r = await fetch("/api/schedule", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sourceText: src.text, tweetId: src.tweetId, format: tab, text, when }) });
    const j = await r.json().catch(() => ({})); setBusy("");
    if (!r.ok) return setMsg({ t: j.error || "Server error. Please try again.", reconnect: j.reconnect });
    const at = j.scheduledAt ? new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(j.scheduledAt)) : "";
    setMsg({ t: j.posted ? "Posted to LinkedIn." : `Scheduled for ${at} (${tz}).`, ok: true });
    setPickTime(false); router.refresh();
  }
  async function sync() {
    setBusy("sync"); setSyncMsg("");
    const r = await fetch("/api/x/sync", { method: "POST" });
    const j = await r.json().catch(() => ({})); setBusy("");
    setSyncMsg(r.ok ? (j.fetched ? `Fetched ${j.fetched} new post${j.fetched === 1 ? "" : "s"}.` : "No new posts since last sync.") : j.error || "Sync failed.");
    router.refresh();
  }

  const lines2 = text.split("\n").filter(Boolean).slice(0, 2).join(" ");
  const canPost = linkedin.connected && !linkedin.expired;
  const valid = !!text.trim() && text.length <= 3000;

  return (
    <div className="mt-8 grid gap-6 xl:grid-cols-[1fr_1.6fr]">
      <div className="min-w-0 space-y-6 self-start">
        {x ? (
          <div className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><h2 className="text-lg">Your top tweets</h2><p className="text-xs text-muted">@{x.username} · {x.lastSynced ? `synced ${x.lastSynced}` : "not synced yet"}</p></div>
              <button className="btn !py-2 !text-xs" disabled={!!busy || x.syncsLeft === 0} onClick={sync} title="Manual syncs are limited because X charges per post read">
                {busy === "sync" ? "Syncing…" : `Sync now (${x.syncsLeft} left)`}
              </button>
            </div>
            {syncMsg && <p className={`mt-2 text-xs ${syncMsg.includes("Reconnect") || syncMsg.includes("error") || syncMsg.includes("used all") ? "text-red-700" : "text-muted"}`}>{syncMsg}{syncMsg.includes("Reconnect X") && <> · <a className="font-semibold underline" href="/api/x/connect">Reconnect X</a></>}</p>}
            <ol className="mt-4 space-y-3">
              {!top.length && <li className="rounded-2xl bg-black/[.03] p-4 text-sm text-muted">No picks yet. We skip replies, retweets, link-only posts, posts under 80 characters and ones you&apos;ve already reframed.</li>}
              {top.map((t) => (
                <li key={t.id} className="rounded-2xl border border-line p-4">
                  <p className="line-clamp-4 whitespace-pre-line break-words text-sm">{t.text}</p>
                  <TweetMetrics m={t.m} />
                  <p className="mt-2 text-xs font-semibold text-brand">Why it&apos;s picked: {t.why}</p>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-muted">{t.date}</span>
                    <button className="btn btn-dark !py-2 !text-xs" disabled={!!busy} onClick={() => { setTweet(""); gen(0, { text: t.text, tweetId: t.id }); }}>
                      {busy === `t:${t.id}` ? "Reframing…" : "Reframe this →"}
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <div className="card p-5">
            <h2 className="text-lg">Let Reframe pick your best tweets</h2>
            <p className="mt-1 text-sm text-muted">Connect X (read-only) and we&apos;ll rank your recent posts against your usual engagement.</p>
            <a href="/api/x/connect" className="btn btn-dark mt-4">Connect X</a>
          </div>
        )}
        <div className="card p-5">
          <label className="text-sm font-semibold" htmlFor="t">{x ? "Or paste any tweet" : "Paste a tweet"}</label>
          <textarea id="t" className="field mt-3 h-40" value={tweet} onChange={(e) => setTweet(e.target.value)} placeholder="Your first 10 customers won't come from ads. They'll come from replies." maxLength={1500} />
          <button className="btn btn-dark mt-4 w-full" disabled={!!busy || tweet.trim().length < 10} onClick={() => gen(0, { text: tweet })}>{busy === "gen" && !out ? "Reframing…" : "Reframe it →"}</button>
        </div>
      </div>

      <div id="result" className="min-w-0 scroll-mt-6">
        {!out ? <div className="card grid h-72 place-items-center p-6 text-center text-muted">Your LinkedIn versions appear here.</div> : (<>
          <div className="rounded-3xl bg-ink p-6 text-white"><div className="text-xs font-semibold uppercase tracking-wider text-white/60">Original on X</div><p className="mt-2 whitespace-pre-wrap break-words text-lg">{src.text}</p></div>
          <div className="card mt-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="eyebrow">LinkedIn version</span>
              <div className="flex gap-1 rounded-full bg-black/5 p-1">{TABS.map(([k, l]) => <button key={k} onClick={() => pick(k)} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === k ? "bg-ink text-white" : "text-muted"}`}>{l}</button>)}</div>
            </div>
            <textarea className="field mt-5 h-72 leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} />
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
              <span>Lines before the first blank line show above &quot;…see more&quot; · {text.length} / 3,000{lines2.length > 210 ? " · hook is long" : ""}</span>
              <button className="btn" disabled={!!busy} onClick={() => gen(variation + 1)}>↻ Regenerate</button>
            </div>
          </div>

          <div className="card mt-5 p-6">
            <h3 className="text-lg">Approve &amp; schedule</h3>
            {!canPost ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                <span className="text-muted">{linkedin.expired ? "Your LinkedIn connection expired." : "Connect LinkedIn to post or schedule."}</span>
                <a className="btn btn-blue" href="/api/linkedin/connect">{linkedin.expired ? "Reconnect LinkedIn" : "Connect LinkedIn"}</a>
              </div>
            ) : (<>
              <div className="mt-4 flex flex-wrap gap-3">
                <button className="btn btn-lg" disabled={!!busy || !valid} onClick={() => schedule({ type: "now" })}>{busy === "now" ? "Posting…" : "Post now"}</button>
                <button className="btn btn-blue btn-lg" disabled={!!busy || !valid || !nextSlot} onClick={() => schedule({ type: "next" })}>
                  {busy === "next" ? "Scheduling…" : nextSlot ? `Next free slot · ${nextSlot}` : "No free slot"}
                </button>
                <button className="btn btn-lg" aria-expanded={pickTime} disabled={!!busy || !valid} onClick={() => setPickTime((p) => !p)}>Pick a time…</button>
              </div>
              {pickTime && (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <input type="datetime-local" aria-label="Post date and time" className="field !w-auto" value={local} onChange={(e) => setLocal(e.target.value)} />
                  <span className="text-sm text-muted">{tz}</span>
                  <button className="btn btn-dark" disabled={!!busy || !local || !valid} onClick={() => schedule({ type: "at", local })}>{busy === "at" ? "Scheduling…" : "Schedule"}</button>
                </div>
              )}
            </>)}
          </div>
        </>)}
        {msg.t && <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-right text-sm ${msg.ok ? "text-green-800" : "text-red-700"}`}>{msg.t} {msg.ok && <a className="font-semibold underline" href="/dashboard/queue">View queue</a>}{msg.reconnect && <a className="font-semibold underline" href="/api/linkedin/connect">Reconnect LinkedIn</a>}</p>}
      </div>
    </div>
  );
}
