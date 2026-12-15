"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Logo from "./Logo";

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
export default function Onboarding({ initialStep, linkedinConnected, xConnected, error, reason }: { initialStep: number; linkedinConnected: boolean; xConnected: boolean; error?: string; reason?: string }) {
  const router = useRouter();
  const [step, setStep] = useState(initialStep);
  const [tweet, setTweet] = useState("");
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(error ? linkedinError(reason) : "");
  const [days, setDays] = useState<number[]>([2, 3, 4]);
  const [time, setTime] = useState("08:30");
  const [tz, setTz] = useState("UTC");
  useEffect(() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone), []);

  async function tryIt() {
    setBusy(true); setMsg("");
    const r = await fetch("/api/rewrite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tweet, format: "story" }) });
    const j = await r.json(); setBusy(false);
    if (!r.ok) return setMsg(j.error);
    setPreview(j.outputs.story);
  }
  async function save() {
    setBusy(true);
    const r = await fetch("/api/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slots: { days, time }, timezone: tz, voiceSamples: tweet.trim() ? [tweet.trim()] : undefined }) });
    if (r.ok) router.push("/growth"); else { setBusy(false); setMsg("Couldn't save your schedule."); }
  }
  const bar = (n: number) => <div className={`h-1 rounded-full ${step >= n ? "bg-ink" : "bg-black/10"}`} />;

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="flex items-center justify-between"><Logo /><button onClick={() => router.push("/growth")} className="text-sm text-muted">Skip for now</button></div>
      <div className="mt-8 grid grid-cols-3 gap-3 text-sm font-semibold text-muted">
        {["1. Try it", "2. Connect", "3. Schedule"].map((l, i) => <div key={l} className="space-y-3">{bar(i + 1)}<div className={step === i + 1 ? "text-ink" : ""}>{l}</div></div>)}
      </div>
      <div className="card mt-8 p-8 sm:p-12">
        {step === 1 && (<>
          <h1 className="text-4xl">Paste a tweet that did well</h1>
          <p className="mt-3 text-lg text-muted">Pick one with more likes than usual. We&apos;ll show you what it looks like on LinkedIn.</p>
          <textarea className="field mt-6 h-36" value={tweet} onChange={(e) => setTweet(e.target.value)} placeholder="Paste your tweet…" />
          {preview && <div className="mt-6 rounded-2xl border border-line bg-bg p-6"><div className="eyebrow mb-2">Preview · Story</div><p className="whitespace-pre-wrap">{preview}</p></div>}
          {msg && <p className="mt-3 text-sm text-red-700">{msg}</p>}
          <div className="mt-6 flex justify-end gap-3">
            {!preview && <button className="btn btn-lg" disabled={busy || tweet.trim().length < 10} onClick={tryIt}>{busy ? "Reframing…" : "Preview it"}</button>}
            <button className="btn btn-dark btn-lg" onClick={() => setStep(2)}>{preview ? "Looks good → Connect LinkedIn" : "Continue"}</button>
          </div>
        </>)}
        {step === 2 && (<>
          <h1 className="text-4xl">Connect your accounts</h1>
          <p className="mt-3 text-lg text-muted">We post only through LinkedIn&apos;s official API. No auto-DMs, no auto-connects.</p>
          {msg && <p className="mt-3 text-sm text-red-700">{msg}</p>}
          <div className="mt-8 flex items-center justify-between rounded-2xl border border-line p-5">
            <div><b>LinkedIn</b><div className="text-sm text-muted">{linkedinConnected ? "Connected" : "Permission to post on your behalf"}</div></div>
            {linkedinConnected ? <span className="chip bg-green-50 text-green-800">Connected</span> : <a href="/api/linkedin/connect" className="btn btn-blue">Connect LinkedIn</a>}
          </div>
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-line p-5">
            <div><b>X</b> <span className="text-sm text-muted">(optional)</span><div className="text-sm text-muted">{xConnected ? "Connected" : "Read-only: we rank your best tweets for you"}</div></div>
            {xConnected ? <span className="chip bg-green-50 text-green-800">Connected</span> : <a href="/api/x/connect" className="btn btn-dark">Connect X</a>}
          </div>
          <div className="mt-6 flex justify-end"><button className="btn btn-dark btn-lg" onClick={() => setStep(3)}>{linkedinConnected ? "Continue" : "Skip for now"}</button></div>
        </>)}
        {step === 3 && (<>
          <h1 className="text-4xl">Pick your posting slots</h1>
          <p className="mt-3 text-lg text-muted">&quot;Next free slot&quot; picks the first of these that&apos;s open. You can always pick an exact time instead.</p>
          <div className="mt-6 flex flex-wrap gap-2">{DAYS.map((d, i) => (
            <button key={d} onClick={() => setDays((s) => s.includes(i) ? s.filter((x) => x !== i) : [...s, i])} className={`btn !px-4 ${days.includes(i) ? "btn-dark" : ""}`}>{d}</button>))}</div>
          <div className="mt-5 flex items-center gap-3"><input type="time" className="field !w-auto" value={time} onChange={(e) => setTime(e.target.value)} /><span className="text-sm text-muted">{tz}</span></div>
          {msg && <p className="mt-3 text-sm text-red-700">{msg}</p>}
          <div className="mt-8 flex justify-end"><button className="btn btn-dark btn-lg" disabled={busy || !days.length} onClick={save}>Finish → Dashboard</button></div>
        </>)}
      </div>
    </main>
  );
}
