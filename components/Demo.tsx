"use client";
import { useState } from "react";
import Link from "next/link";

type Out = { story: string; insight: string; short: string };
const SAMPLE = "Shipped 14 features last month. Users asked for 2 of them.\n\nBuilding less is the hardest skill in indie hacking.";
const SAMPLE_OUT: Out = {
  story: "Last month I shipped 14 features.\nUsers had asked for 2 of them.\n\nThe other 12 felt like progress. Then I looked at usage.\n\nShipping is easy to measure. Value isn't.\n\nWhat's one feature you built that nobody asked for?",
  insight: "Shipping is easy to measure. Value isn't.\n\n14 features last month. Only 2 were requested by users.\n\nThe hardest skill in indie hacking isn't building more. It's building less, on purpose.\n\nWhat did you cut this month?",
  short: "I shipped 14 features last month.\nUsers asked for 2.\n\nBuilding less is the hardest skill in indie hacking.",
};
const TABS: [keyof Out, string, string][] = [
  ["story", "Story", "For people who like the journey."],
  ["insight", "Insight", "For people who want the takeaway."],
  ["short", "Short", "For people who skim."],
];
const CHECKS = ["Hook lands above “…see more”", "Your words, your point, no AI filler", "Ends with a line that invites replies"];

// First two lines show above LinkedIn's "…see more" fold; the rest sits below it.
function split(text: string) {
  const lines = text.split("\n");
  let seen = 0, i = 0;
  for (; i < lines.length && seen < 2; i++) if (lines[i].trim()) seen++;
  return { hook: lines.slice(0, i).join("\n").trim(), rest: lines.slice(i).join("\n").trim() };
}

export default function Demo() {
  const [tweet, setTweet] = useState(SAMPLE);
  const [out, setOut] = useState<Out>(SAMPLE_OUT);
  const [tab, setTab] = useState<keyof Out>("story");
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);

  async function run() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/rewrite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tweet }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Server error. Please try again.");
      setOut(j.outputs); setLive(true); setTab("story");
    } catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong."); }
    setBusy(false);
  }
  async function copy() {
    await navigator.clipboard.writeText(out[tab]);
    setCopied(true); setTimeout(() => setCopied(false), 1500);
  }
  const { hook, rest } = split(out[tab]);
  const note = TABS.find(([k]) => k === tab)![2];

  return (
    <div className="mx-auto max-w-6xl px-6" id="try">
      <div className="rounded-[28px] border border-line bg-white p-5 shadow-[0_20px_60px_-20px_rgba(17,20,25,.18)] sm:p-7">
        <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
          <div className="flex flex-col">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <span className="grid h-5 w-5 place-items-center rounded bg-ink text-[10px] text-white">X</span>Your tweet
            </div>
            <textarea aria-label="Your tweet" className="h-44 w-full resize-y rounded-2xl border border-line bg-black/[.025] p-4 text-[15px] leading-relaxed outline-none focus:border-brand" value={tweet} onChange={(e) => setTweet(e.target.value)} maxLength={1500} />
            <p className="mt-2 text-xs text-muted">Paste a tweet or a whole thread.</p>
            <button className="btn btn-dark btn-lg mt-4 w-full" onClick={run} disabled={busy || tweet.trim().length < 10}>{busy ? "Reframing…" : "Reframe it →"}</button>
            {err && <p className="mt-3 text-sm text-red-700" role="alert">{err}</p>}
            <ul className="mt-5 space-y-2 text-xs text-muted">
              {CHECKS.map((c) => <li key={c} className="flex gap-2"><span className="text-brand">✓</span>{c}</li>)}
            </ul>
          </div>

          <div className="rounded-3xl bg-slate-100/80 p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="chip bg-blue-50 text-[11px] text-brand">in · 3 versions{live ? "" : " · example"}</span>
              <div role="tablist" className="flex gap-2">
                {TABS.map(([k, l]) => (
                  <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                    className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition ${tab === k ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-ink/30"}`}>{l}</button>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-white p-5">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-brand text-sm font-bold text-white">JJ</span>
                <div className="leading-tight"><div className="text-xs font-semibold">Your Name</div><div className="text-[11px] text-muted">Indie hacker · now</div></div>
              </div>
              <p className="mt-4 whitespace-pre-wrap text-[13px] font-semibold leading-relaxed">{hook}</p>
              {rest && (<>
                <div className="my-3 flex items-center gap-3 text-[10px] text-brand"><span className="h-px flex-1 bg-line" />…see more<span className="h-px flex-1 bg-line" /></div>
                <p className="whitespace-pre-wrap text-[13px] leading-relaxed">{rest}</p>
              </>)}
            </div>
            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-xs text-muted">{note}</span>
              <button className="btn !px-4 !py-2 !text-xs" onClick={copy}>{copied ? "Copied" : "Copy"}</button>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-2xl bg-ink px-6 py-4 text-sm text-white sm:flex-row sm:items-center">
        <p><b>Liked that?</b> <span className="text-white/80">Reframe can pick your best tweet every week and do this for you.</span></p>
        <Link href="/signup" className="btn shrink-0 !py-2 !text-xs !text-ink">Get lifetime access — $49</Link>
      </div>
    </div>
  );
}
