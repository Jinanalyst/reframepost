"use client";
import { useState } from "react";

type Out = { story: string; insight: string; short: string };
const SAMPLE = "Shipped 14 features last month. Users asked for 2 of them.\n\nBuilding less is the hardest skill in indie hacking.";
const LABELS: [keyof Out, string][] = [["story", "Story"], ["insight", "Insight"], ["short", "Short"]];

export default function Demo() {
  const [tweet, setTweet] = useState(SAMPLE);
  const [out, setOut] = useState<Out | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState("");

  async function run() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/rewrite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tweet }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Server error. Please try again.");
      setOut(j.outputs);
    } catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong."); }
    setBusy(false);
  }
  async function copy(k: string, t: string) { await navigator.clipboard.writeText(t); setCopied(k); setTimeout(() => setCopied(""), 1500); }

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-6 lg:grid-cols-[2fr_3fr]" id="try">
      <div className="card p-6 self-start">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold"><span className="grid h-5 w-5 place-items-center rounded bg-ink text-[10px] text-white">X</span>Your tweet</div>
        <textarea className="field h-44 resize-y text-[15px]" value={tweet} onChange={(e) => setTweet(e.target.value)} maxLength={1500} />
        <p className="mt-2 text-xs text-muted">Paste the tweet text. Threads work too.</p>
        <button className="btn btn-dark btn-lg mt-4 w-full" onClick={run} disabled={busy || tweet.trim().length < 10}>{busy ? "Reframing…" : "Reframe it →"}</button>
        {err && <p className="mt-3 text-sm text-red-700">{err}</p>}
      </div>
      <div>
        <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><span className="grid h-5 w-5 place-items-center rounded bg-brand text-[10px] text-white">in</span>LinkedIn versions</div>
        <div className="space-y-4">
          {!out && <div className="card grid h-64 place-items-center p-6 text-center text-muted">Your three LinkedIn versions appear here.</div>}
          {out && LABELS.map(([k, label]) => (
            <div key={k} className="card p-5">
              <div className="mb-2 flex items-center justify-between">
                <span className="eyebrow">{label}</span>
                <button className="btn !px-3 !py-1.5 !text-xs" onClick={() => copy(k, out[k])}>{copied === k ? "Copied" : "Copy"}</button>
              </div>
              <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{out[k]}</p>
            </div>
          ))}
          <div className="rounded-2xl bg-black/[.04] p-5 text-sm">
            <b>Post this automatically every week.</b> Reframe picks your best tweets for you.
            <a href="/signup" className="mt-1 block font-semibold text-brand">Get lifetime access →</a>
          </div>
        </div>
      </div>
    </div>
  );
}
