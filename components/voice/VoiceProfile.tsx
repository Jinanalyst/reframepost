"use client";
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { SENTENCE_LENGTHS, EMOJI_FREQUENCIES, type VoiceDna } from "@/lib/voice-dna/core";
import { describeVoice } from "@/lib/voice-dna/describe";

/**
 * The Voice DNA page: how the person writes, in plain words, and one place to correct it.
 * Every draft in Create is written with this profile.
 */
export default function VoiceProfile({ profile, meta, xUsername, undo }: {
  profile: VoiceDna | null;
  meta: { source: string; posts: number; analyzedAt: string } | null;
  xUsername: string | null;
  /** The latest change, when it can be undone. */
  undo: { id: string; label: string } | null;
}) {
  const router = useRouter();
  const uid = useId();
  const [dna, setDna] = useState<VoiceDna | null>(profile);
  const [draft, setDraft] = useState<VoiceDna | null>(profile);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ t: string; ok?: boolean }>({ t: "" });

  if (!dna || !draft) return (
    <div className="card mt-7 p-8 text-center">
      <p className="font-display text-xl font-bold">Reframe hasn&apos;t read your posts yet</p>
      <p className="mt-2 text-muted">Connect X or paste 10 of your posts. In about a minute you&apos;ll see how you write, and every draft will sound like you.</p>
      <a href="/onboarding?step=1" className="btn btn-dark btn-lg mt-6">Learn my voice</a>
    </div>
  );

  async function call(kind: string, method: string, url: string, body: unknown, ok: string) {
    setBusy(kind); setMsg({ t: "" });
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok || j.error) return setMsg({ t: j.error || "Something went wrong. Try again." });
    if (j.profile) { setDna(j.profile); setDraft(j.profile); }
    setMsg({ t: ok, ok: true }); router.refresh();
  }

  const d = describeVoice(dna);
  const dirty = JSON.stringify(draft) !== JSON.stringify(dna);
  const field = "mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand";

  return (
    <div className="mt-7 grid max-w-3xl gap-6">
      <section aria-labelledby={`${uid}-tone`} className="card p-6 sm:p-8">
        <div className="eyebrow">Your tone</div>
        <h2 id={`${uid}-tone`} className="mt-2 text-2xl leading-snug">{d.headline}</h2>
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {d.style.map((s) => <li key={s} className="chip bg-[#F0F0EC] text-[#3F444C]">{s}</li>)}
        </ul>
        {(d.opens.length > 0 || d.closes.length > 0 || d.phrases.length > 0) && (
          <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-2">
            {d.opens.length > 0 && <div><dt className="font-semibold">You usually open with</dt><dd className="mt-1 text-muted">{d.opens.join(" · ")}</dd></div>}
            {d.closes.length > 0 && <div><dt className="font-semibold">You usually end with</dt><dd className="mt-1 text-muted">{d.closes.join(" · ")}</dd></div>}
            {d.phrases.length > 0 && <div className="sm:col-span-2"><dt className="font-semibold">Words you actually use</dt><dd className="mt-1 text-muted">{d.phrases.map((p) => `“${p}”`).join(", ")}</dd></div>}
          </dl>
        )}
        {d.example && (
          <figure className="mt-6 rounded-2xl bg-bg p-4">
            <figcaption className="text-xs font-semibold uppercase tracking-wider text-muted">One of your posts</figcaption>
            <blockquote className="mt-1.5 line-clamp-6 whitespace-pre-line text-sm leading-[1.5] text-[#3F444C]">{d.example}</blockquote>
          </figure>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="text-xs text-muted">{meta && `Read from ${meta.posts} ${meta.source === "paste" ? "pasted" : "X"} posts · ${meta.analyzedAt}`}</p>
          <div className="flex flex-wrap gap-2">
            {undo && <button type="button" className="btn !py-2 !text-xs" disabled={!!busy} onClick={() => call("undo", "POST", "/api/voice/profile", { revert: undo.id }, "Undone.")}>{busy === "undo" ? "Undoing…" : `Undo: ${undo.label}`}</button>}
            {xUsername && <button type="button" className="btn !py-2 !text-xs" disabled={!!busy} onClick={() => call("relearn", "POST", "/api/voice/analyze", { source: "x", redo: true }, "Read your latest X posts again.")}
              title="Reads your stored posts again, no new X reads">{busy === "relearn" ? "Reading…" : "Read my X posts again"}</button>}
          </div>
        </div>
      </section>

      <p className="text-sm text-muted">Every post in Create is written in this tone. When you edit a draft before posting, Reframe notices and adjusts. Generic AI phrases are rewritten automatically.</p>

      <details className="card group p-6">
        <summary className="cursor-pointer list-none font-semibold [&::-webkit-details-marker]:hidden">
          Doesn&apos;t sound like you? Adjust it <span aria-hidden="true" className="inline-block transition group-open:rotate-90">›</span>
        </summary>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="text-sm font-semibold" htmlFor={`${uid}-t`}>Your tone in a few words</label>
            <input id={`${uid}-t`} className={field} value={draft.tone} maxLength={200} onChange={(e) => setDraft({ ...draft, tone: e.target.value })} />
          </div>
          <div>
            <label className="text-sm font-semibold" htmlFor={`${uid}-l`}>Sentences</label>
            <select id={`${uid}-l`} className={field} value={draft.sentence_length} onChange={(e) => setDraft({ ...draft, sentence_length: e.target.value as VoiceDna["sentence_length"] })}>
              {SENTENCE_LENGTHS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="text-sm font-semibold" htmlFor={`${uid}-e`}>Emoji</label>
            <select id={`${uid}-e`} className={field} value={draft.formatting.emoji_frequency} onChange={(e) => setDraft({ ...draft, formatting: { ...draft.formatting, emoji_frequency: e.target.value as VoiceDna["formatting"]["emoji_frequency"] } })}>
              {EMOJI_FREQUENCIES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="text-sm font-semibold" htmlFor={`${uid}-n`}>Never write like this</label>
            <textarea id={`${uid}-n`} rows={3} className="mt-1.5 w-full resize-y rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand"
              placeholder="One per line, e.g. motivational quotes" defaultValue={draft.avoid.join("\n")}
              onChange={(e) => setDraft({ ...draft, avoid: e.target.value.split("\n").map((s) => s.trim()).filter(Boolean) })} />
          </div>
        </div>
        <div className="mt-5 flex justify-end">
          <button type="button" className="btn btn-dark" disabled={!dirty || !!busy} onClick={() => call("save", "PUT", "/api/voice/profile", { profile: draft }, "Saved. New drafts use it right away.")}>{busy === "save" ? "Saving…" : "Save"}</button>
        </div>
      </details>

      {msg.t && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-green-800" : "text-red-700"}`}>{msg.t}</p>}
    </div>
  );
}
