"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { Format } from "@/lib/ai/formats";

type Post = { hook: string; body: string };
type Out = Record<Format, Post>;
/** What /api/demo returns: only the opening of the post. The rest never leaves the server. */
type Preview = { hook: string; visible: string; lockedLines: number };

const MAX_INPUT = 500;
const LIMIT = 2;
const BUY_HREF = "/signup"; // existing purchase flow → Polar checkout
const CTA = "Get the full post + auto-pick your top tweets + schedule to LinkedIn — $49 one-time";

const SAMPLE = "Shipped 14 features last month. Users asked for 2 of them.\n\nBuilding less is the hardest skill in indie hacking.";
const SAMPLE_OUT: Out = {
  story: { hook: "Last month I shipped 14 features.\nUsers had asked for 2 of them.", body: "The other 12 felt like progress. Then I looked at usage.\n\nShipping is easy to measure. Value isn't.\n\nWhat's one feature you built that nobody asked for?" },
  insight: { hook: "Shipping is easy to measure.\nValue isn't.", body: "14 features last month. Only 2 were requested by users.\n\nThe hardest skill in indie hacking isn't building more. It's building less, on purpose.\n\nWhat did you cut this month?" },
  list: { hook: "14 features in one month taught me 3 things:", body: "1. Shipping is not the same as delivering value.\nOnly 2 of the 14 were features users asked for.\n\n2. Busy feels like progress.\nThe other 12 kept me moving, not growing.\n\n3. Building less is the real skill.\nIt's the hardest one in indie hacking.\n\nWhich one would you add?" },
  contrarian: { hook: "Everyone says shipping more is progress.\nIt isn't.", body: "Last month I shipped 14 features.\nUsers asked for 2 of them.\n\nThe other 12 made me feel productive.\nThey didn't make the product better.\n\nVolume is easy to measure. Value isn't.\n\nSo build less, on purpose. Start from what users ask for.\n\nAgree or disagree?" },
  short: { hook: "I shipped 14 features last month.\nUsers asked for 2.", body: "Building less is the hardest skill in indie hacking." },
};
const TABS: [Format, string, string][] = [
  ["story", "Story", "For people who like the journey."],
  ["insight", "Insight", "For people who want the takeaway."],
  ["list", "List", "Numbered lessons or takeaways."],
  ["contrarian", "Contrarian", "Challenge a common belief."],
  ["short", "Short", "For people who skim."],
];
const CHECKS = ["Hook lands above “…see more”", "Your words, your point, no AI filler", "Ends with a line that invites replies"];
// Placeholder lines drawn under the blur. Not the real post: that is never sent to the browser.
const FILLER = [
  "Most people never notice this part, and that is exactly the point here.",
  "It took a while to see it, but the pattern was there the whole time.",
  "So I changed one small thing about how I work every single week.",
  "The result surprised me more than anything else I tried this year.",
  "Here is what I would tell anyone starting out with the same problem.",
  "What would you do differently if you had to start over tomorrow?",
];

const leftLabel = (n: number) => (n <= 0 ? "No free previews left today" : `${n} free preview${n === 1 ? "" : "s"} left`);

function UpArrow() {
  return <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></svg>;
}
function TrendIcon() {
  return <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 11.5 6 7.5l2.5 2.5L14 4.5M10 4.5h4v4" /></svg>;
}
function LockIcon() {
  return <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="7" width="10" height="7" rx="1.5" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" /></svg>;
}

/** Blurred fake lines + "See the full result" lock. */
function Locked({ lines }: { lines: number }) {
  return (
    <div className="relative mt-3 min-h-[170px]">
      <div aria-hidden="true" className="pointer-events-none select-none space-y-2 blur-[5px]">
        {FILLER.slice(0, lines).map((l) => <p key={l} className="text-[13px] leading-relaxed text-[#3F444C]">{l}</p>)}
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-white/40 via-white/85 to-white px-4 text-center">
        <span className="flex items-center gap-1.5 text-sm font-semibold"><LockIcon />See the full result</span>
        <p className="max-w-sm text-xs text-muted">{CTA}</p>
        <Link href={BUY_HREF} className="btn btn-blue !px-4 !py-2 !text-xs">Unlock the full post — $49</Link>
      </div>
    </div>
  );
}

export default function Demo() {
  const [tweet, setTweet] = useState(SAMPLE);
  const [tab, setTab] = useState<Format>("story");
  const [expanded, setExpanded] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [limited, setLimited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    // Tweet handed back from the Hook Checker (?tweet=…).
    const t = new URLSearchParams(window.location.search).get("tweet");
    if (t?.trim()) setTweet(t.slice(0, MAX_INPUT));
    fetch("/api/demo").then((r) => r.json()).then((j) => {
      if (typeof j.remaining === "number") { setLeft(j.remaining); if (j.remaining <= 0) setLimited(true); }
    }).catch(() => {});
  }, []);

  async function run() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/demo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tweet }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 429 || j.limit) { setLimited(true); setLeft(0); return; }
      if (!r.ok) throw new Error(j.error || "Server error. Please try again.");
      setPreview({ hook: j.hook, visible: j.visible, lockedLines: j.lockedLines });
      if (typeof j.remaining === "number") setLeft(j.remaining);
      setTab("story");
    } catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(false); }
  }
  function pick(k: Format) { setTab(k); setExpanded(false); }

  const live = !!preview;
  const sample = SAMPLE_OUT[tab];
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
            <textarea aria-label="Your tweet" className="h-44 w-full resize-y rounded-2xl border border-line bg-black/[.025] p-4 text-[15px] leading-relaxed outline-none focus:border-brand" value={tweet} onChange={(e) => setTweet(e.target.value.slice(0, MAX_INPUT))} maxLength={MAX_INPUT} />
            <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted"><span>Paste one tweet.</span>
              <span className="flex items-center gap-3">
                <Link href={`/hook-checker?tweet=${encodeURIComponent(tweet.trim())}`} className="chip gap-1.5 bg-blue-50 !py-1.5 text-brand hover:bg-blue-100"><TrendIcon />Check hook score</Link>
                <span>{tweet.length}/{MAX_INPUT}</span>
              </span>
            </div>
            <button className="btn btn-dark btn-lg mt-4 w-full" onClick={run} disabled={busy || limited || tweet.trim().length < 10}>{busy ? "Reframing…" : limited ? "Free previews used up" : "Preview it →"}</button>
            <p className="mt-2 text-center text-xs font-medium text-muted" aria-live="polite">{left === null ? `${LIMIT} free previews a day` : leftLabel(left)}</p>
            {err && <p className="mt-3 text-sm text-red-700" role="alert">{err}</p>}
            <ul className="mt-5 space-y-2 text-xs text-muted">
              {CHECKS.map((c) => <li key={c} className="flex gap-2"><span className="text-brand">✓</span>{c}</li>)}
            </ul>
          </div>

          {limited ? (
            <div className="flex min-w-0 flex-col items-center justify-center rounded-3xl bg-slate-100/80 p-8 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-white text-ink"><LockIcon /></span>
              <h3 className="mt-4 text-xl font-semibold">You've used your free previews for today</h3>
              <p className="mt-2 max-w-md text-sm text-muted">{CTA}</p>
              <Link href={BUY_HREF} className="btn btn-blue btn-lg mt-6 !text-sm">Get lifetime access — $49</Link>
              <p className="mt-3 text-xs text-muted">One-time payment · 30-day refund</p>
            </div>
          ) : (
            <div className="min-w-0 rounded-3xl bg-slate-100/80 p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <span className="chip bg-blue-50 text-[11px] text-brand">in · 5 versions{live ? " · preview" : " · example"}</span>
                <div role="tablist" className="flex flex-wrap gap-2">
                  {TABS.map(([k, l]) => (
                    <button key={k} role="tab" aria-selected={tab === k} onClick={() => pick(k)}
                      className={`flex items-center gap-1 rounded-full border px-4 py-1.5 text-xs font-semibold transition ${tab === k ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-ink/30"}`}>
                      {live && k !== "story" && <LockIcon />}{l}
                    </button>
                  ))}
                </div>
              </div>
              {/* No copy button and no text selection: the demo shows quality, it isn't a free tool. */}
              <div className="select-none rounded-2xl border border-line bg-white p-5" onCopy={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}>
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-brand text-sm font-bold text-white">JJ</span>
                  <div className="leading-tight"><div className="text-xs font-semibold">Your Name</div><div className="text-[11px] text-muted">Indie hacker · now</div></div>
                </div>
                {live ? (
                  tab === "story" ? (<>
                    <p className="mt-4 whitespace-pre-line break-words text-[13px] font-semibold leading-relaxed">{preview.hook}</p>
                    {preview.visible && <p className="mt-3 whitespace-pre-line break-words text-[13px] leading-relaxed text-[#3F444C]">{preview.visible}</p>}
                    <Locked lines={preview.lockedLines} />
                  </>) : <Locked lines={5} />
                ) : (<>
                  <p className="mt-4 whitespace-pre-line break-words text-[13px] font-semibold leading-relaxed">{sample.hook}</p>
                  {sample.body && (<>
                    {/* grid 0fr→1fr animates to the body's natural height without measuring it */}
                    <div id={bodyId} inert={!expanded} aria-hidden={!expanded}
                      className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                      <div className="overflow-hidden">
                        <p className="mt-3 whitespace-pre-line break-words text-[13px] leading-relaxed text-[#3F444C]">{sample.body}</p>
                      </div>
                    </div>
                    <button type="button" aria-expanded={expanded} aria-controls={bodyId} onClick={() => setExpanded((x) => !x)}
                      className="-ml-1 flex min-h-[44px] cursor-pointer items-center rounded px-1 text-[13px] font-semibold text-[#5B6068] hover:underline focus-visible:outline-2 focus-visible:outline-brand">
                      {expanded ? "…show less" : "…see more"}
                    </button>
                    {!expanded && <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#0A66C2]"><UpArrow />This is all your feed sees. Would you click?</p>}
                  </>)}
                </>)}
              </div>
              <div className="mt-4 text-xs text-muted">{live && tab !== "story" ? `${TABS.find(([k]) => k === tab)![1]} version is included in the full version.` : note}</div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-2xl bg-ink px-6 py-4 text-sm text-white sm:flex-row sm:items-center">
        <p><b>Liked that?</b> <span className="text-white/80">Reframe can pick your best tweet every week and do this for you.</span></p>
        <Link href={BUY_HREF} className="btn shrink-0 !py-2 !text-xs !text-ink">Get lifetime access — $49</Link>
      </div>
    </div>
  );
}
