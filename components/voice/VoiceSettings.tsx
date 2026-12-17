"use client";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CAPITALIZATIONS, EDITS_PER_LEARNING, EMOJI_FREQUENCIES, SENTENCE_LENGTHS, type VoiceDna,
} from "@/lib/voice-dna/core";
import { BANNED_PHRASES } from "@/lib/voice-dna/banned";

type Hist = { id: string; reason: string; summary: string; at: string; canRevert: boolean; reverted: boolean };
const REASON: Record<string, string> = { analysis: "Learned from your posts", manual: "You edited it", learned: "Learned from your edits", revert: "Reverted" };
const LIST_FIELDS: [keyof VoiceDna, string, string][] = [
  ["hook_patterns", "How you open posts", "One pattern per line"],
  ["closing_patterns", "How you end posts", "One pattern per line"],
  ["signature_phrases", "Signature phrases", "Words and expressions you really use, one per line"],
  ["topics", "Topics", "One per line"],
  ["avoid", "Never write like this", "Styles that would sound fake for you, one per line"],
];
const lines = (v: string) => v.split("\n").map((s) => s.trim()).filter(Boolean);

export default function VoiceSettings({ profile, meta, history, pendingEdits, xUsername }: {
  profile: VoiceDna | null; meta: { source: string; posts: number; analyzedAt: string } | null;
  history: Hist[]; pendingEdits: number; xUsername: string | null;
}) {
  const router = useRouter();
  const uid = useId();
  const [dna, setDna] = useState<VoiceDna | null>(profile);
  const [dirty, setDirty] = useState(false);
  const [ver, setVer] = useState(0); // remounts the list boxes when the server sends a new profile
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ t: string; ok?: boolean }>({ t: "" });

  if (!dna) return (
    <div className="card mt-7 p-8 text-center">
      <p className="font-display text-xl font-bold">Your voice isn&apos;t learned yet</p>
      <p className="mt-2 text-muted">Takes about a minute: connect X or paste 10 posts, and we&apos;ll show you the difference.</p>
      <a href="/onboarding?step=1" className="btn btn-dark btn-lg mt-6">Learn my voice</a>
    </div>
  );

  const set = <K extends keyof VoiceDna>(k: K, v: VoiceDna[K]) => { setDna({ ...dna, [k]: v }); setDirty(true); };
  const setFmt = <K extends keyof VoiceDna["formatting"]>(k: K, v: VoiceDna["formatting"][K]) => set("formatting", { ...dna.formatting, [k]: v });

  async function call(kind: string, url: string, method: string, body: unknown, ok: string) {
    setBusy(kind); setMsg({ t: "" });
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok || j.error) return setMsg({ t: j.error || "Something went wrong. Try again." });
    if (j.profile) { setDna(j.profile); setVer((v) => v + 1); }
    setDirty(false); setMsg({ t: ok, ok: true }); router.refresh();
  }
  const save = () => call("save", "/api/voice/profile", "PUT", { profile: dna }, "Saved. New posts use it right away.");
  const revert = (id: string) => call(`rev:${id}`, "/api/voice/profile", "POST", { revert: id }, "Reverted.");
  const relearn = () => call("relearn", "/api/voice/analyze", "POST", { source: "x", redo: true }, "Re-learned from your latest X posts.");

  const label = "text-sm font-semibold";
  const select = "mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand";
  const area = "mt-1.5 w-full resize-y rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm leading-[1.5] outline-none focus:border-brand";

  return (
    <div className="mt-7 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <section aria-label="Your Voice DNA" className="card p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">{meta && `Learned from ${meta.posts} ${meta.source === "paste" ? "pasted" : "X"} posts · ${meta.analyzedAt}`}</p>
          {xUsername && <button type="button" className="btn !py-2 !text-xs" disabled={!!busy} onClick={relearn} title="Reads your stored posts again, no new X reads">{busy === "relearn" ? "Learning…" : "Re-learn from X"}</button>}
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className={label} htmlFor={`${uid}-tone`}>Tone</label>
            <input id={`${uid}-tone`} className={select} value={dna.tone} maxLength={200} onChange={(e) => set("tone", e.target.value)} />
          </div>
          <div>
            <label className={label} htmlFor={`${uid}-len`}>Sentence length</label>
            <select id={`${uid}-len`} className={select} value={dna.sentence_length} onChange={(e) => set("sentence_length", e.target.value as VoiceDna["sentence_length"])}>
              {SENTENCE_LENGTHS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor={`${uid}-form`}>Formality: {dna.formality}/5 <span className="font-normal text-muted">({dna.formality <= 2 ? "casual" : dna.formality >= 4 ? "formal" : "neutral"})</span></label>
            <input id={`${uid}-form`} type="range" min={1} max={5} step={1} value={dna.formality} onChange={(e) => set("formality", Number(e.target.value))} className="mt-4 w-full accent-[#0a66c2]" />
          </div>
          <div>
            <label className={label} htmlFor={`${uid}-emoji`}>Emoji</label>
            <select id={`${uid}-emoji`} className={select} value={dna.formatting.emoji_frequency} onChange={(e) => setFmt("emoji_frequency", e.target.value as VoiceDna["formatting"]["emoji_frequency"])}>
              {EMOJI_FREQUENCIES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className={label} htmlFor={`${uid}-caps`}>Capitalization</label>
            <select id={`${uid}-caps`} className={select} value={dna.formatting.capitalization} onChange={(e) => setFmt("capitalization", e.target.value as VoiceDna["formatting"]["capitalization"])}>
              {CAPITALIZATIONS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <label className="flex min-h-[44px] items-center gap-2.5 text-sm"><input type="checkbox" checked={dna.formatting.uses_line_breaks} onChange={(e) => setFmt("uses_line_breaks", e.target.checked)} className="h-4 w-4 accent-[#0a66c2]" />Uses line breaks</label>
          <label className="flex min-h-[44px] items-center gap-2.5 text-sm"><input type="checkbox" checked={dna.formatting.uses_lists} onChange={(e) => setFmt("uses_lists", e.target.checked)} className="h-4 w-4 accent-[#0a66c2]" />Uses lists</label>
          {LIST_FIELDS.map(([k, l, hint]) => (
            <div key={`${k}-${ver}`} className="sm:col-span-2">
              <label className={label} htmlFor={`${uid}-${k}`}>{l}</label>
              <textarea id={`${uid}-${k}`} rows={3} className={area} placeholder={hint}
                defaultValue={(dna[k] as string[]).join("\n")} onChange={(e) => set(k, lines(e.target.value) as never)} />
            </div>
          ))}
          <div className="sm:col-span-2">
            <div className={label}>Sample posts <span className="font-normal text-muted">(your real posts, used as examples)</span></div>
            <ol className="mt-1.5 space-y-2">
              {dna.sample_posts.map((p, i) => (
                <li key={i} className="flex items-start gap-2">
                  <textarea aria-label={`Sample post ${i + 1}`} rows={3} className={`${area} !mt-0`} maxLength={1500} value={p}
                    onChange={(e) => set("sample_posts", dna.sample_posts.map((s, j) => (j === i ? e.target.value : s)))} />
                  <button type="button" aria-label={`Remove sample post ${i + 1}`} className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full border border-line text-lg hover:border-ink/30"
                    onClick={() => set("sample_posts", dna.sample_posts.filter((_, j) => j !== i))}>×</button>
                </li>
              ))}
            </ol>
            {dna.sample_posts.length < 5 && <button type="button" className="btn mt-2 !py-2 !text-xs" onClick={() => set("sample_posts", [...dna.sample_posts, ""])}>+ Add a sample post</button>}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-5">
          {msg.t && <p role={msg.ok ? "status" : "alert"} className={`mr-auto text-sm ${msg.ok ? "text-green-800" : "text-red-700"}`}>{msg.t}</p>}
          <button type="button" className="btn btn-dark" disabled={!dirty || !!busy} onClick={save}>{busy === "save" ? "Saving…" : "Save changes"}</button>
        </div>
      </section>

      <aside className="space-y-6">
        <section aria-label="Learning from your edits" className="card p-6">
          <h2 className="text-lg">Learning from your edits</h2>
          <p className="mt-2 text-sm text-muted">When you edit a post before approving it, we keep the difference. Every {EDITS_PER_LEARNING} edits, your Voice DNA updates.</p>
          <div className="mt-4 h-2 rounded-full bg-black/10"><div className="h-2 rounded-full bg-brand" style={{ width: `${Math.min(100, (pendingEdits / EDITS_PER_LEARNING) * 100)}%` }} /></div>
          <p className="mt-2 text-xs text-muted">{pendingEdits} of {EDITS_PER_LEARNING} edits until the next update</p>
        </section>
        <section aria-label="History" className="card p-6">
          <h2 className="text-lg">History</h2>
          <ol className="mt-3 space-y-3">
            {history.map((h) => (
              <li key={h.id} className="rounded-xl border border-line p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{REASON[h.reason] ?? h.reason}</span>
                  <span className="shrink-0 text-xs text-muted">{h.at}</span>
                </div>
                {h.summary && <p className="mt-1 break-words text-xs leading-[1.5] text-[#3F444C]">{h.summary}</p>}
                {h.reverted ? <p className="mt-2 text-xs text-muted">Reverted</p> : h.canRevert && (
                  <button type="button" className="mt-2 cursor-pointer text-xs font-semibold text-brand hover:underline disabled:opacity-50" disabled={!!busy}
                    onClick={() => { if (confirm("Go back to your Voice DNA as it was before this change?")) revert(h.id); }}>
                    {busy === `rev:${h.id}` ? "Reverting…" : "Undo this change"}
                  </button>
                )}
              </li>
            ))}
          </ol>
        </section>
        <section aria-label="Banned phrases" className="card p-6">
          <h2 className="text-lg">Never in your posts</h2>
          <p className="mt-2 text-sm text-muted">If a version uses one of these, we rewrite it automatically.</p>
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {[...BANNED_PHRASES.map((b) => b.label), "em dash (—) overuse", "emoji bullets"].map((l) => <li key={l} className="chip bg-[#F0F0EC] text-[#3F444C]">{l}</li>)}
          </ul>
        </section>
      </aside>
    </div>
  );
}
