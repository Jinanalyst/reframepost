"use client";
import { useId, useState } from "react";
import { MIN_PASTED_POSTS } from "@/lib/voice-dna/core";

const MAX_POSTS = 30;

/** Fallback when X has too few posts or isn't available: the user pastes their best posts, one per box. */
export default function PastePosts({ onSubmit, busy }: { onSubmit: (posts: string[]) => void; busy: boolean }) {
  const uid = useId();
  const [posts, setPosts] = useState<string[]>(() => Array(MIN_PASTED_POSTS).fill(""));
  const filled = posts.filter((p) => p.trim().length >= 15).length;
  const set = (i: number, v: string) => setPosts((ps) => ps.map((p, j) => (j === i ? v : p)));

  /** Pasting several posts at once into one box (separated by a line with ---) spreads them over the boxes. */
  function paste(i: number, e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const text = e.clipboardData.getData("text");
    const parts = text.split(/\n\s*-{3,}\s*\n/).map((s) => s.trim()).filter(Boolean);
    if (parts.length < 2) return;
    e.preventDefault();
    setPosts((ps) => {
      const next = [...ps];
      parts.forEach((p, k) => { if (i + k < MAX_POSTS) next[i + k] = p; });
      return next;
    });
  }

  return (
    <div>
      <p className="text-sm text-muted">One post per box. Pick posts you&apos;re proud of: they teach us your words, rhythm and tone. Tip: paste many at once, separated by a line with <code>---</code>.</p>
      <ol className="mt-4 space-y-2.5">
        {posts.map((p, i) => (
          <li key={i}>
            <label className="sr-only" htmlFor={`${uid}-${i}`}>Post {i + 1}</label>
            <textarea id={`${uid}-${i}`} rows={2} maxLength={1500} value={p} onChange={(e) => set(i, e.target.value)} onPaste={(e) => paste(i, e)}
              placeholder={`Post ${i + 1}`} className="w-full resize-y rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm leading-[1.5] outline-none focus:border-brand" />
          </li>
        ))}
      </ol>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="btn !py-2 !text-xs" disabled={posts.length >= MAX_POSTS} onClick={() => setPosts((ps) => [...ps, ""])}>+ Add another post</button>
        <span className={`text-sm ${filled >= MIN_PASTED_POSTS ? "text-green-800" : "text-muted"}`} aria-live="polite">{filled} of {MIN_PASTED_POSTS} posts</span>
      </div>
      <div className="mt-6 flex justify-end">
        <button type="button" className="btn btn-dark btn-lg" disabled={busy || filled < MIN_PASTED_POSTS} onClick={() => onSubmit(posts.map((p) => p.trim()).filter((p) => p.length >= 15))}>
          {busy ? "Learning…" : "Learn my voice →"}
        </button>
      </div>
    </div>
  );
}
