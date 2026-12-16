"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { HookResult } from "@/lib/hook";

const MAX = 280;
const LIMIT = 10;
const SAMPLE = "Shipped 14 features last month. Users asked for 2 of them.\n\nBuilding less is the hardest skill in indie hacking.";
const LIMIT_MSG = "Daily limit reached. Come back tomorrow — or try Reframe.";
const SUBS: [keyof HookResult["subscores"], string][] = [
  ["hook", "Hook strength"],
  ["clarity", "Clarity"],
  ["length", "Length & readability"],
  ["curiosity", "Curiosity"],
];
const barColor = (n: number) => (n >= 80 ? "bg-[#1E8A4C]" : n >= 60 ? "bg-brand" : "bg-[#C2410C]");

function XMark({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="currentColor"><path d="M18.9 2H22l-6.8 7.8L23 22h-6.1l-4.8-6.3L6.6 22H3.5l7.3-8.3L1 2h6.3l4.3 5.7L18.9 2Zm-1.1 18.2h1.7L6.3 3.7H4.5l13.3 16.5Z" /></svg>;
}

function CopyButton({ text, large }: { text: string; large?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={large ? "btn shrink-0 !py-2" : "btn shrink-0 !px-3.5 !py-1.5 !text-xs"}
      onClick={() => navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }).catch(() => {})}>
      {done ? "Copied" : "Copy"}
    </button>
  );
}

/** "Your tweet, sharpened": the AI's full rewrite, editable, ready to post or take to LinkedIn. */
function SharpenedTweet({ initial }: { initial: string }) {
  const [text, setText] = useState(initial);
  const len = text.length;
  const over = len > MAX;
  const empty = !text.trim();
  // X's own composer, pre-filled. No X API: the visitor posts it themselves.
  const postHref = `https://x.com/intent/post?text=${encodeURIComponent(text)}`;
  const linkedinHref = `/?tweet=${encodeURIComponent(text.trim())}#try`;
  return (
    <div className="mt-8">
      <h2 className="text-xl">Your tweet, sharpened</h2>
      <p className="mt-1 text-sm text-muted">Your draft, rewritten in your words. Edit it before you post.</p>
      <textarea aria-label="Your tweet, sharpened" className="mt-4 h-40 w-full resize-y rounded-2xl border border-line bg-black/[.02] p-4 text-[15px] leading-relaxed outline-none focus:border-brand"
        value={text} onChange={(e) => setText(e.target.value)} />
      <p className="mt-1.5 text-right text-xs text-muted" aria-live="polite">
        <span className={over ? "font-semibold text-red-700" : ""}>{len}/{MAX}</span>
        {over && <span className="text-red-700"> · trim {len - MAX} to post</span>}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {over || empty ? (
          <button type="button" className="btn btn-dark !py-2" disabled aria-disabled="true"><XMark />Post on X</button>
        ) : (
          <a href={postHref} target="_blank" rel="noopener noreferrer" className="btn btn-dark !py-2"><XMark />Post on X</a>
        )}
        <CopyButton text={text} large />
        <Link href={linkedinHref} className="ml-auto text-sm font-semibold text-brand hover:underline">Turn into LinkedIn post →</Link>
      </div>
    </div>
  );
}

export default function HookChecker() {
  const [tweet, setTweet] = useState(SAMPLE);
  const [checked, setChecked] = useState(""); // the draft the current result belongs to
  const [result, setResult] = useState<HookResult | null>(null);
  const [unlimited,setUnlimited]=useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    // Tweet handed over from the homepage demo (?tweet=…).
    const t = new URLSearchParams(window.location.search).get("tweet");
    if (t?.trim()) setTweet(t);
    fetch("/api/hook-check",{cache:"no-store"}).then((r) => r.json()).then((j) => { if (j.unlimited) setUnlimited(true); else if (typeof j.remaining === "number") setLeft(j.remaining); }).catch(() => {});
  }, []);

  const len = tweet.length;
  const over = len > MAX;
  const limited = !unlimited && left === 0;

  async function run() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/hook-check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tweet }) });
      const j = await r.json().catch(() => ({}));
      if (j.unlimited) setUnlimited(true); else if (typeof j.remaining === "number") setLeft(j.remaining);
      if (r.status === 429) { setLeft(0); throw new Error(j.error || LIMIT_MSG); }
      if (!r.ok || !j.result) throw new Error(j.error || "Couldn't score that one. Give it another try.");
      setResult(j.result); setChecked(tweet);
      requestAnimationFrame(() => document.getElementById("hook-result")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      setErr(e instanceof Error && e.message ? e.message : "Something went wrong. Try again.");
    } finally { setBusy(false); }
  }

  const draft = (checked || tweet).trim();
  const shareText = result ? `My tweet hook scored ${result.score}/100 on Reframe's free Hook Checker. What's yours?` : "";
  const shareHref = `https://x.com/intent/post?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent("https://reframepost.net/hook-checker")}`;
  const reframeHref = `/?tweet=${encodeURIComponent(draft)}#try`;

  return (
    <div className="mx-auto max-w-3xl px-6">
      <div className="card p-5 sm:p-6">
        <label htmlFor="hook-draft" className="mb-4 flex items-center gap-2 text-sm font-semibold">
          <span className="grid h-5 w-5 place-items-center rounded bg-ink text-white"><XMark className="h-3 w-3" /></span>Your tweet draft
        </label>
        <textarea id="hook-draft" className="h-32 w-full resize-y rounded-2xl border border-line bg-black/[.025] p-4 text-[15px] leading-relaxed outline-none focus:border-brand"
          value={tweet} maxLength={over ? undefined : MAX} onChange={(e) => setTweet(e.target.value)} placeholder="Paste your tweet draft…" />
        <p className="mt-2 flex justify-between gap-3 text-xs text-muted">
          <span aria-live="polite">{unlimited ? "Unlimited hook checks" : left === null ? `${LIMIT} free checks a day` : `${left} of ${LIMIT} free checks left today`}</span>
          <span className={over ? "font-semibold text-red-700" : ""}>{len}/{MAX}</span>
        </p>
        <button className="btn btn-dark btn-lg mt-4 w-full" onClick={run} disabled={busy || limited || over || !tweet.trim()} aria-busy={busy}>
          {busy ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />Checking your hook…</>
            : over ? `Trim to ${MAX} characters` : limited ? "No free checks left today" : "Check my hook →"}
        </button>
        {(err || limited) && (
          <p className="mt-3 text-center text-sm text-red-700" role="alert">
            {limited ? <>Daily limit reached. Come back tomorrow — or <Link href="/" className="font-semibold underline">try Reframe</Link>.</> : err}
          </p>
        )}
      </div>

      {result && (
        <section id="hook-result" aria-label="Hook score" className="card mt-7 scroll-mt-6 p-5 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="flex shrink-0 items-end gap-1.5">
              <span className="font-display text-6xl font-bold leading-none tracking-tight">{result.score}</span>
              <span className="pb-1 text-lg text-muted">/100</span>
            </div>
            <div className="min-w-0 flex-1 sm:px-4">
              <p className="text-base font-semibold">{result.verdict}</p>
              <p className="mt-1 text-sm text-muted">{result.tip}</p>
            </div>
            <a href={shareHref} target="_blank" rel="noopener noreferrer" className="btn shrink-0 self-start border-ink !py-2 sm:self-center"><XMark />Share score</a>
          </div>

          <div className="mt-7 grid gap-x-7 gap-y-5 sm:grid-cols-2">
            {SUBS.map(([k, label]) => (
              <div key={k}>
                <div className="flex justify-between text-sm font-semibold"><span>{label}</span><span>{result.subscores[k]}</span></div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[.07]" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={result.subscores[k]}>
                  <div className={`h-full rounded-full ${barColor(result.subscores[k])}`} style={{ width: `${result.subscores[k]}%` }} />
                </div>
                <p className="mt-2 text-xs text-muted">{result.notes[k]}</p>
              </div>
            ))}
          </div>

          {/* Hidden when the AI's rewrite didn't pass (over 280 characters even after a retry). key: fresh text per check. */}
          {result.recommended_tweet && <SharpenedTweet key={result.recommended_tweet} initial={result.recommended_tweet} />}

          <h2 className="mt-8 text-xl">Stronger first lines</h2>
          <ul className="mt-4 space-y-3">
            {result.rewrites.map((r) => (
              <li key={r} className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-black/[.02] px-4 py-3.5">
                <span className="min-w-0 break-words text-sm">{r}</span><CopyButton text={r} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-7 flex flex-col items-start justify-between gap-5 rounded-3xl bg-ink px-7 py-8 text-white sm:flex-row sm:items-center">
        <div>
          <h2 className="text-2xl">Hook fixed. Now take it to LinkedIn.</h2>
          <p className="mt-2 max-w-md text-sm text-white/80">Reframe turns this tweet into five LinkedIn posts in your voice and schedules them. $100 once, no subscription.</p>
        </div>
        <Link href={reframeHref} className="btn shrink-0 !text-ink">Reframe this tweet →</Link>
      </section>

      <p className="mt-6 text-center text-xs text-muted">The score rates the writing of your hook. It can&apos;t predict reach — timing and audience matter too.</p>
    </div>
  );
}
