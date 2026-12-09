"use client";
import { useState } from "react";
import Link from "next/link";
import type { Format, Version } from "@/lib/ai/rewrite";

type Post = { hook: string; body: string };
type Out = Record<Format, Post>;
const SAMPLE = "Shipped 14 features last month. Users asked for 2 of them.\n\nBuilding less is the hardest skill in indie hacking.";
const SAMPLE_OUT: Out = {
  story: { hook: "Last month I shipped 14 features.\nUsers had asked for 2 of them.", body: "The other 12 felt like progress. Then I looked at usage.\n\nShipping is easy to measure. Value isn't.\n\nWhat's one feature you built that nobody asked for?" },
  insight: { hook: "Shipping is easy to measure.\nValue isn't.", body: "14 features last month. Only 2 were requested by users.\n\nThe hardest skill in indie hacking isn't building more. It's building less, on purpose.\n\nWhat did you cut this month?" },
  short: { hook: "I shipped 14 features last month.\nUsers asked for 2.", body: "Building less is the hardest skill in indie hacking." },
};
const TABS: [Format, string, string][] = [
  ["story", "Story", "For people who like the journey."],
  ["insight", "Insight", "For people who want the takeaway."],
  ["short", "Short", "For people who skim."],
];
const CHECKS = ["Hook lands above “…see more”", "Your words, your point, no AI filler", "Ends with a line that invites replies"];

const fullText = ({ hook, body }: Post) => (body ? `${hook}\n\n${body}` : hook);
// Used only if the API response has no `versions` (older server): hook = before first blank line, max 2 lines.
function splitPlain(text: string): Post {
  const t = text.replace(/\r\n?/g, "\n").trim();
  const m = /\n[ \t]*\n/.exec(t);
  const lines = (m ? t.slice(0, m.index) : t).split("\n");
  const rest = [lines.slice(2).join("\n").trim(), m ? t.slice(m.index + m[0].length).trim() : ""].filter(Boolean);
  return { hook: lines.slice(0, 2).join("\n").trim(), body: rest.join("\n\n") };
}
function toOut(j: { versions?: Version[]; outputs?: Record<Format, string> }): Out {
  const res = {} as Out;
  for (const [f] of TABS) {
    const v = j.versions?.find((x) => x.format === f);
    res[f] = v ? { hook: v.hook, body: v.body } : splitPlain(j.outputs?.[f] ?? "");
  }
  return res;
}

function UpArrow() {
  return <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></svg>;
}

export default function Demo() {
  const [tweet, setTweet] = useState(SAMPLE);
  const [out, setOut] = useState<Out>(SAMPLE_OUT);
  const [tab, setTab] = useState<Format>("story");
  const [expanded, setExpanded] = useState(false);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);

  async function run() {
    setBusy(true); setErr(""); setExpanded(false);
    try {
      const r = await fetch("/api/rewrite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tweet }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Server error. Please try again.");
      setOut(toOut(j)); setLive(true); setTab("story"); setExpanded(false);
    } catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong."); }
    setBusy(false);
  }
  function pick(k: Format) { setTab(k); setExpanded(false); }
  async function copy() {
    await navigator.clipboard.writeText(fullText(out[tab]));
    setCopied(true); setTimeout(() => setCopied(false), 1500);
  }
  const { hook, body } = out[tab];
  const note = TABS.find(([k]) => k === tab)![2];
  const bodyId = "demo-post-body";

  return (
    <div className="mx-auto max-w-6xl px-6" id="try">
      <div className="rounded-[28px] border border-line bg-white p-5 shadow-[0_20px_60px_-20px_rgba(17,20,25,.18)] sm:p-7">
        <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
          <div className="flex min-w-0 flex-col">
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

          <div className="min-w-0 rounded-3xl bg-slate-100/80 p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="chip bg-blue-50 text-[11px] text-brand">in · 3 versions{live ? "" : " · example"}</span>
              <div role="tablist" className="flex flex-wrap gap-2">
                {TABS.map(([k, l]) => (
                  <button key={k} role="tab" aria-selected={tab === k} onClick={() => pick(k)}
                    className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition ${tab === k ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-ink/30"}`}>{l}</button>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-line bg-white p-5">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-brand text-sm font-bold text-white">JJ</span>
                <div className="leading-tight"><div className="text-xs font-semibold">Your Name</div><div className="text-[11px] text-muted">Indie hacker · now</div></div>
              </div>
              <p className="mt-4 whitespace-pre-line break-words text-[13px] font-semibold leading-relaxed">{hook}</p>
              {body && (<>
                {/* grid 0fr→1fr animates to the body's natural height without measuring it */}
                <div id={bodyId} inert={!expanded} aria-hidden={!expanded}
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                  <div className="overflow-hidden">
                    <p className="mt-3 whitespace-pre-line break-words text-[13px] leading-relaxed text-[#3F444C]">{body}</p>
                  </div>
                </div>
                <button type="button" aria-expanded={expanded} aria-controls={bodyId} onClick={() => setExpanded((x) => !x)}
                  className="-ml-1 flex min-h-[44px] cursor-pointer items-center rounded px-1 text-[13px] font-semibold text-[#5B6068] hover:underline focus-visible:outline-2 focus-visible:outline-brand">
                  {expanded ? "…show less" : "…see more"}
                </button>
                {!expanded && <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#0A66C2]"><UpArrow />This is all your feed sees. Would you click?</p>}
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
