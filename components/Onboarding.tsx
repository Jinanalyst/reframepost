"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Logo from "./Logo";
import PastePosts from "./voice/PastePosts";
import CompareView from "./voice/CompareView";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const LI_REASONS: Record<string, string> = {
  user_cancelled_login: "You cancelled the LinkedIn sign-in.",
  user_cancelled_authorize: "You cancelled the LinkedIn permission screen.",
  unauthorized_scope_error: "The LinkedIn app isn't allowed these permissions yet. In the LinkedIn developer portal, add the products \"Share on LinkedIn\" and \"Sign In with LinkedIn using OpenID Connect\".",
  state_mismatch: "The sign-in session expired or was opened in another tab. Try again from this page.",
  token_invalid_client: "LinkedIn rejected the app credentials. Check LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET.",
  token_invalid_redirect_uri: "Redirect URL mismatch. Add https://reframepost.site/api/linkedin/callback in the LinkedIn app's Auth tab.",
  token_invalid_request: "LinkedIn rejected the request. Usually a redirect URL or client secret mismatch.",
  encryption_key: "Server setting missing: TOKEN_ENCRYPTION_KEY (or TOKEN_ENC_KEY) must be 64 hex characters.",
  no_access: "Your account doesn't have access yet.",
};
const linkedinError = (r?: string) => `LinkedIn connection failed${r ? ` (${r})` : ""}. ${(r && LI_REASONS[r]) || "Try again."}`;

/** Step 1 (your voice): connect X → "Learning how you write..." → comparison. Paste is the fallback at every point. */
type Phase = "connect" | "learning" | "paste" | "compare";
type Cmp = { tweet: string; generic: string; voice: string };
const post = (url: string, body?: unknown) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined })
    .then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) }))
    .catch(() => ({ ok: false, j: { error: "Network error. Check your connection and try again." } as Record<string, unknown> }));

export default function Onboarding({ initialStep, linkedinConnected, xConnected, hasProfile, xError, error, reason }: {
  initialStep: number; linkedinConnected: boolean; xConnected: boolean; hasProfile: boolean; xError?: boolean; error?: string; reason?: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState(initialStep);
  const [phase, setPhase] = useState<Phase>(hasProfile ? "compare" : xError ? "paste" : xConnected ? "learning" : "connect");
  const [voiceMsg, setVoiceMsg] = useState(xError ? "We couldn't connect X. You can paste a few of your posts instead." : "");
  const [needMore, setNeedMore] = useState<number | null>(null);
  const [cmp, setCmp] = useState<Cmp | null>(null);
  const [cmpErr, setCmpErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(error ? linkedinError(reason) : "");
  const [days, setDays] = useState<number[]>([2, 3, 4]);
  const [time, setTime] = useState("08:30");
  const [tz, setTz] = useState("UTC");
  const started = useRef(false);
  useEffect(() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone), []);

  const loadCompare = useCallback(async () => {
    setCmp(null); setCmpErr("");
    const { ok, j } = await post("/api/voice/compare");
    if (ok) setCmp({ tweet: String(j.tweet), generic: String(j.generic), voice: String(j.voice) });
    else setCmpErr(String(j.error || "Couldn't write the comparison."));
  }, []);

  /** Runs the analysis; any problem (too few posts, X down, rate limit) moves to the paste box instead of stopping. */
  const analyze = useCallback(async (body: { source: "x" } | { source: "paste"; posts: string[] }) => {
    setPhase("learning"); setVoiceMsg(""); setBusy(true);
    const { ok, j } = await post("/api/voice/analyze", body);
    setBusy(false);
    if (ok && j.ok) { setPhase("compare"); loadCompare(); return; }
    if (j.code === "need_more") { setNeedMore(Number(j.count) || 0); setVoiceMsg(""); setPhase("paste"); return; }
    setVoiceMsg(String(j.error || "Something went wrong."));
    setPhase(body.source === "paste" || j.fallback === "paste" ? "paste" : "connect");
  }, [loadCompare]);

  useEffect(() => {
    if (started.current || step !== 1) return;
    started.current = true;
    if (phase === "learning") analyze({ source: "x" });
    else if (phase === "compare") loadCompare();
  }, [analyze, loadCompare, phase, step]);

  async function save() {
    setBusy(true);
    const r = await fetch("/api/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slots: { days, time }, timezone: tz }) });
    if (r.ok) router.push("/dashboard"); else { setBusy(false); setMsg("Couldn't save your schedule."); }
  }
  const bar = (n: number) => <div className={`h-1 rounded-full ${step >= n ? "bg-ink" : "bg-black/10"}`} />;

  return (
    <main className="mx-auto max-w-4xl px-6 py-10">
      <div className="flex items-center justify-between"><Logo /><button onClick={() => router.push("/growth")} className="text-sm text-muted">Skip for now</button></div>
      <div className="mt-8 grid grid-cols-3 gap-3 text-sm font-semibold text-muted">
        {["1. Your voice", "2. Connect LinkedIn", "3. Schedule"].map((l, i) => <div key={l} className="space-y-3">{bar(i + 1)}<div className={step === i + 1 ? "text-ink" : ""}>{l}</div></div>)}
      </div>
      <div className="card mt-8 p-8 sm:p-12">
        {step === 1 && phase === "connect" && (<>
          <h1 className="text-4xl">Teach Reframe how you write</h1>
          <p className="mt-3 text-lg text-muted">We learn your voice from your X posts, so every LinkedIn post sounds like you wrote it. Not like AI.</p>
          {voiceMsg && <p role="alert" className="mt-4 text-sm text-red-700">{voiceMsg}</p>}
          <div className="mt-8 rounded-2xl border border-line p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div><b>Connect X</b><div className="text-sm text-muted">Read-only. We read up to 200 of your recent posts.</div></div>
              <a href="/api/x/connect?next=onboarding" className="btn btn-dark btn-lg">Connect X</a>
            </div>
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-bg px-4 py-3 text-sm text-[#3F444C]">
              <span aria-hidden="true">🔒</span>We only read your posts. Nothing gets published without your approval.
            </p>
          </div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <button type="button" className="text-sm font-semibold text-brand hover:underline" onClick={() => { setVoiceMsg(""); setPhase("paste"); }}>No X account? Paste your posts instead</button>
          </div>
        </>)}

        {step === 1 && phase === "learning" && (
          <div className="py-12 text-center" role="status" aria-live="polite">
            <div aria-hidden="true" className="mx-auto h-12 w-12 rounded-full border-4 border-[#E3EEF9] border-t-brand motion-safe:animate-spin" />
            <h1 className="mt-8 text-4xl">Learning how you write...</h1>
            <p className="mt-3 text-lg text-muted">Reading your best posts: your hooks, rhythm, words and tone. This takes about 20 seconds.</p>
          </div>
        )}

        {step === 1 && phase === "paste" && (<>
          <h1 className="text-4xl">{needMore !== null ? "We need a bit more to learn your voice" : "Paste a few of your posts"}</h1>
          <p className="mt-3 text-lg text-muted">
            {needMore !== null
              ? `We found ${needMore} post${needMore === 1 ? "" : "s"} of your own on X. Paste at least 10 posts you wrote (from X, LinkedIn or anywhere) and we'll learn from those.`
              : "Paste at least 10 posts you wrote, from X, LinkedIn or anywhere. We learn your voice from them."}
          </p>
          {voiceMsg && <p role="alert" className="mt-4 text-sm text-red-700">{voiceMsg}</p>}
          <div className="mt-6"><PastePosts busy={busy} onSubmit={(posts) => analyze({ source: "paste", posts })} /></div>
          {!xConnected && <p className="mt-4 text-sm text-muted">Have X? <a className="font-semibold text-brand hover:underline" href="/api/x/connect?next=onboarding">Connect it instead</a></p>}
        </>)}

        {step === 1 && phase === "compare" && (<>
          <div className="eyebrow">Your Voice DNA is ready</div>
          <h1 className="mt-2 text-4xl">Sounds like you. Not like AI.</h1>
          <p className="mt-3 text-lg text-muted">The same post, written two ways. Every post you reframe from now on uses the version on the right.</p>
          <div className="mt-8" aria-live="polite" aria-busy={!cmp && !cmpErr}>
            {cmp ? <CompareView {...cmp} /> : cmpErr ? (
              <div className="rounded-2xl border border-line p-6 text-sm">
                <p className="text-red-700">{cmpErr}</p>
                <button type="button" className="btn mt-4" onClick={loadCompare}>Try again</button>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2" aria-hidden="true">
                {[0, 1].map((k) => (
                  <div key={k} className="space-y-2.5 rounded-2xl border border-line p-5 motion-safe:animate-pulse">
                    <div className="h-5 w-24 rounded-full bg-[#E6E6E1]" /><div className="h-3 w-11/12 rounded-full bg-[#EDEDE9]" />
                    <div className="h-3 w-4/5 rounded-full bg-[#EDEDE9]" /><div className="h-3 w-3/5 rounded-full bg-[#EDEDE9]" /><div className="h-3 w-2/3 rounded-full bg-[#EDEDE9]" />
                  </div>
                ))}
                <p className="col-span-full text-center text-sm text-muted">Writing both versions…</p>
              </div>
            )}
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
            <a href="/dashboard/voice" className="text-sm font-semibold text-muted hover:text-ink">See or edit your Voice DNA</a>
            <button type="button" className="btn btn-dark btn-lg" onClick={() => setStep(linkedinConnected ? 3 : 2)}>
              {linkedinConnected ? "Next: pick your posting slots →" : "Next: connect LinkedIn and schedule →"}
            </button>
          </div>
        </>)}

        {step === 2 && (<>
          <h1 className="text-4xl">Connect LinkedIn</h1>
          <p className="mt-3 text-lg text-muted">We post only through LinkedIn&apos;s official API, and only posts you approve. No auto-DMs, no auto-connects.</p>
          {msg && <p className="mt-3 text-sm text-red-700">{msg}</p>}
          <div className="mt-8 flex items-center justify-between rounded-2xl border border-line p-5">
            <div><b>LinkedIn</b><div className="text-sm text-muted">{linkedinConnected ? "Connected" : "Permission to post on your behalf"}</div></div>
            {linkedinConnected ? <span className="chip bg-green-50 text-green-800">Connected</span> : <a href="/api/linkedin/connect" className="btn btn-blue">Connect LinkedIn</a>}
          </div>
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-line p-5">
            <div><b>X</b> <span className="text-sm text-muted">(read-only)</span><div className="text-sm text-muted">{xConnected ? "Connected: we rank your best tweets for you" : "We rank your best tweets for you"}</div></div>
            {xConnected ? <span className="chip bg-green-50 text-green-800">Connected</span> : <a href="/api/x/connect?next=onboarding" className="btn btn-dark">Connect X</a>}
          </div>
          <div className="mt-6 flex justify-between">
            <button className="btn btn-lg" onClick={() => setStep(1)}>← Back</button>
            <button className="btn btn-dark btn-lg" onClick={() => setStep(3)}>{linkedinConnected ? "Continue" : "Skip for now"}</button>
          </div>
        </>)}
        {step === 3 && (<>
          <h1 className="text-4xl">Pick your posting slots</h1>
          <p className="mt-3 text-lg text-muted">&quot;Next free slot&quot; picks the first of these that&apos;s open. You can always pick an exact time instead.</p>
          <div className="mt-6 flex flex-wrap gap-2">{DAYS.map((d, i) => (
            <button key={d} onClick={() => setDays((s) => s.includes(i) ? s.filter((x) => x !== i) : [...s, i])} className={`btn !px-4 ${days.includes(i) ? "btn-dark" : ""}`}>{d}</button>))}</div>
          <div className="mt-5 flex items-center gap-3"><input type="time" className="field !w-auto" value={time} onChange={(e) => setTime(e.target.value)} /><span className="text-sm text-muted">{tz}</span></div>
          {msg && <p className="mt-3 text-sm text-red-700">{msg}</p>}
          <div className="mt-8 flex justify-end"><button className="btn btn-dark btn-lg" disabled={busy || !days.length} onClick={save}>Finish → Reframe my first post</button></div>
        </>)}
      </div>
    </main>
  );
}
