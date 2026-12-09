"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Out = { story: string; insight: string; short: string };
const TABS: [keyof Out, string][] = [["story", "Story"], ["insight", "Insight"], ["short", "Short"]];

export default function Reframer({ nextSlot }: { nextSlot: string }) {
  const router = useRouter();
  const [tweet, setTweet] = useState("");
  const [src, setSrc] = useState("");
  const [out, setOut] = useState<Out | null>(null);
  const [tab, setTab] = useState<keyof Out>("story");
  const [text, setText] = useState("");
  const [variation, setVariation] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok?: boolean; reconnect?: boolean }>({ t: "" });

  async function gen(v: number) {
    setBusy(true); setMsg({ t: "" });
    const r = await fetch("/api/rewrite", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tweet, variation: v }) });
    const j = await r.json().catch(() => ({})); setBusy(false);
    if (!r.ok) return setMsg({ t: j.error || "Server error. Please try again." });
    setSrc(tweet); setOut(j.outputs); setVariation(v); setText(j.outputs[tab]); router.refresh();
  }
  function pick(k: keyof Out) { setTab(k); if (out) setText(out[k]); }
  async function send(action: "queue" | "now") {
    setBusy(true); setMsg({ t: "" });
    const r = await fetch("/api/queue", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, sourceText: src, outputs: out, finalText: text }) });
    const j = await r.json().catch(() => ({})); setBusy(false);
    if (!r.ok) return setMsg({ t: j.error || "Server error. Please try again.", reconnect: j.disconnected });
    setMsg({ t: action === "now" ? "Posted to LinkedIn." : `Added to queue — goes out ${nextSlot}.`, ok: true }); router.refresh();
  }
  const lines2 = text.split("\n").filter(Boolean).slice(0, 2).join(" ");

  return (
    <div className="mt-8 grid gap-6 xl:grid-cols-[1fr_1.6fr]">
      <div className="card self-start p-5">
        <label className="text-sm font-semibold" htmlFor="t">Paste a tweet</label>
        <textarea id="t" className="field mt-3 h-40" value={tweet} onChange={(e) => setTweet(e.target.value)} placeholder="Your first 10 customers won't come from ads. They'll come from replies." maxLength={1500} />
        <button className="btn btn-dark mt-4 w-full" disabled={busy || tweet.trim().length < 10} onClick={() => gen(0)}>{busy && !out ? "Reframing…" : "Reframe it →"}</button>
        <p className="mt-3 text-xs text-muted">Top posts from X will appear here once X connection ships.</p>
      </div>
      <div>
        {!out ? <div className="card grid h-72 place-items-center p-6 text-muted">Your LinkedIn versions appear here.</div> : (<>
          <div className="rounded-3xl bg-ink p-6 text-white"><div className="text-xs font-semibold uppercase tracking-wider text-white/60">Original on X</div><p className="mt-2 whitespace-pre-wrap text-lg">{src}</p></div>
          <div className="card mt-5 p-6">
            <div className="flex items-center justify-between">
              <span className="eyebrow">LinkedIn version</span>
              <div className="flex gap-1 rounded-full bg-black/5 p-1">{TABS.map(([k, l]) => <button key={k} onClick={() => pick(k)} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === k ? "bg-ink text-white" : "text-muted"}`}>{l}</button>)}</div>
            </div>
            <textarea className="field mt-5 h-72 leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} />
            <div className="mt-4 flex items-center justify-between text-sm text-muted">
              <span>First 2 lines show before &quot;…see more&quot; · {text.length} / 3,000{lines2.length > 210 ? " · hook is long" : ""}</span>
              <button className="btn" disabled={busy} onClick={() => gen(variation + 1)}>↻ Regenerate</button>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
            <span className="text-muted">Next slot: {nextSlot}</span>
            <button className="btn btn-lg" disabled={busy || !text.trim() || text.length > 3000} onClick={() => send("now")}>Post now</button>
            <button className="btn btn-blue btn-lg" disabled={busy || !text.trim() || text.length > 3000} onClick={() => send("queue")}>Add to queue</button>
          </div>
        </>)}
        {msg.t && <p className={`mt-3 text-right text-sm ${msg.ok ? "text-green-800" : "text-red-700"}`}>{msg.t} {msg.reconnect && <a className="font-semibold underline" href="/api/linkedin/connect">Reconnect</a>}</p>}
      </div>
    </div>
  );
}
