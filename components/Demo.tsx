"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
/** What /api/demo returns: only the opening of the post. The rest never leaves the server. */
type Preview = { hook: string; visible: string; lockedLines: number };

const MAX_INPUT = 500;
const LIMIT = 2;
const BUY_HREF = "/signup"; // existing purchase flow → Polar checkout
const CTA = "Get the full post + auto-pick your top tweets + schedule to LinkedIn — $49 one-time";

// Placeholder lines drawn under the blur. Not the real post: that is never sent to the browser.
const FILLER = [
  "Most people never notice this part, and that is exactly the point here.",
  "It took a while to see it, but the pattern was there the whole time.",
  "So I changed one small thing about how I work every single week.",
  "The result surprised me more than anything else I tried this year.",
  "Here is what I would tell anyone starting out with the same problem.",
  "What would you do differently if you had to start over tomorrow?",
];

const leftLabel = (n: number) => (n <= 0 ? "No free tries left" : `${n} free tr${n === 1 ? "y" : "ies"} left`);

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
  const [tweet, setTweet] = useState("");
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

    } catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(false); }
  }

  return (
    <section id="try" className="mx-auto max-w-3xl scroll-mt-6 px-5 py-16">
      <h2 className="text-center text-4xl">How would your tweet read on LinkedIn?</h2>
      <p className="mt-3 text-center text-sm text-muted">Paste a product update, a customer question, or a lesson you shared on X. See the opening of your Story draft for free. All five full drafts are included with lifetime access.</p>
      <div className="card mt-7 p-5 sm:p-7">
        <label htmlFor="tweet" className="font-semibold">Your tweet</label>
        <textarea id="tweet" className="field mt-3 h-36 resize-y" disabled={busy} value={tweet}
          placeholder="Paste the text of your tweet here…" maxLength={MAX_INPUT}
          onChange={e=>{setTweet(e.target.value); setPreview(null); setErr("");}} />
        <div className="mt-2 flex justify-between text-xs text-muted">
          <Link href={`/hook-checker?tweet=${encodeURIComponent(tweet.trim())}`} className="flex items-center gap-1 text-brand"><TrendIcon />Check hook score</Link>
          <span>{tweet.length}/{MAX_INPUT}</span>
        </div>
        <button className="btn btn-blue mt-5 w-full" onClick={run} disabled={busy || limited || left===0 || tweet.trim().length<10}>
          {busy ? "Reframing…" : limited || left===0 ? "Free previews used up" : "Preview my LinkedIn opening →"}
        </button>
        <p className="mt-2 text-center text-xs text-muted" aria-live="polite">{left===null ? LIMIT+" free tries" : leftLabel(left)}</p>
        {err && <p role="alert" className="mt-4 text-red-700">{err}</p>}
        <div aria-live="polite">
          {preview ? <div className="mt-6 whitespace-pre-line border-t border-line pt-5 break-words">
            <h3 className="mb-3 text-brand">Your LinkedIn preview</h3>
            <strong>{preview.hook}</strong>
            <p className="mt-3">{preview.visible}</p>
            <Locked lines={preview.lockedLines} />
          </div> : (limited || left===0) && <Link href={BUY_HREF} className="btn mt-4 w-full">Get lifetime access — $49</Link>}
        </div>
      </div>
    </section>
  );
}
