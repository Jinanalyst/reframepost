"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { contentIssues, type ContentKind } from "@/lib/marketer/core";

// Shapes the server pages pass down (dates as ISO strings).
export type Task = {
  id: string; day: string; category: string; title: string; description: string; objective: string; priority: string;
  channel: string; action: string; actionKind: string; queries: string[] | null; status: string; source: string;
};
export type Draft = {
  kind: ContentKind; channel: string; title: string; text: string; notes?: string; taskId?: string | null;
  source: "task" | "chat" | "studio"; sourceNote?: string;
};
export const STUDIO = "/dashboard/marketer/studio";

/** JSON call to /api/marketer/*. Returns the parsed body, or { error }. */
export async function api<T = Record<string, unknown>>(path: string, method: string, body?: object): Promise<T & { error?: string }> {
  try {
    const r = await fetch(`/api/marketer/${path}`, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    return r.ok ? j : { ...j, error: j.error || "Something went wrong. Try again." };
  } catch {
    return { error: "Network error. Check your connection and try again." } as T & { error: string };
  }
}

const PRIORITY: Record<string, string> = { high: "bg-ink text-white", medium: "bg-[#E8F1FB] text-brand", low: "bg-black/[.06] text-[#3F444C]" };
export const Priority = ({ p }: { p: string }) => (
  <span className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-bold uppercase tracking-wide ${PRIORITY[p] ?? PRIORITY.low}`}>{p}</span>
);
export const Tag = ({ children }: { children: React.ReactNode }) => (
  <span className="inline-flex items-center rounded-full border border-line bg-white px-3 py-1 text-[13px] text-[#2B2F36]">{children}</span>
);
export const Eyebrow = ({ children }: { children: React.ReactNode }) => (
  <div className="text-[13px] font-semibold uppercase tracking-[0.14em] text-brand">{children}</div>
);
/** Page heading block used by every Marketer page. */
export function PageHead({ eyebrow, title, sub, children }: { eyebrow: string; title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h1 className="mt-2 text-[40px] leading-[1.1] sm:text-[46px]">{title}</h1>
      {sub && <p className="mt-3 text-[17px] text-muted">{sub}</p>}
      {children}
    </header>
  );
}

export function CopyButton({ text, className = "" }: { text: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={`btn ${className}`}
      onClick={async () => { await navigator.clipboard.writeText(text).catch(() => {}); setDone(true); setTimeout(() => setDone(false), 1500); }}>
      {done ? "Copied" : "Copy"}
    </button>
  );
}

export const Spinner = ({ label }: { label: string }) => (
  <span role="status" className="inline-flex items-center gap-2 text-sm text-muted">
    <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-line border-t-brand" />{label}
  </span>
);

/**
 * An unsaved draft from a mission or the chat. "Save to Content Studio" keeps it as a draft;
 * "Send to approval" saves it and opens it in the Content Studio approval panel. Nothing here posts.
 */
export function DraftCard({ draft, compact = false, onDiscard }: { draft: Draft; compact?: boolean; onDiscard?: () => void }) {
  const router = useRouter();
  const [text, setText] = useState(draft.text);
  const [state, setState] = useState<"" | "saving" | "saved">("");
  const [savedId, setSavedId] = useState("");
  const [err, setErr] = useState("");
  const issues = contentIssues(text, draft.channel, draft.kind);

  async function save(open: boolean) {
    let id = savedId;
    if (!id) {
      setState("saving"); setErr("");
      const r = await api<{ id: string }>("content", "POST", {
        op: "save", kind: draft.kind, channel: draft.channel, title: draft.title || draft.kind, text,
        taskId: draft.taskId ?? null, source: draft.source, sourceNote: draft.sourceNote ?? null,
      });
      if (r.error) { setErr(r.error); setState(""); return; }
      id = r.id; setSavedId(id); setState("saved");
    }
    if (open) router.push(`${STUDIO}?id=${id}`);
    else router.refresh();
  }
  return (
    <div className={`rounded-2xl border border-line bg-white ${compact ? "p-4" : "p-5"}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[15px] font-semibold text-brand">{draft.channel} draft · {draft.kind}</span>
        <span className="text-xs text-muted">{[...text].length}{draft.channel === "X" ? " / 280" : draft.channel === "LinkedIn" ? " / 3,000" : ""} characters</span>
      </div>
      {draft.title && <p className="mt-1 text-sm font-semibold">{draft.title}</p>}
      <textarea aria-label="Draft text" className={`field mt-3 !text-[15px] leading-relaxed ${compact ? "min-h-36" : "min-h-44"}`} value={text}
        onChange={(e) => setText(e.target.value)} disabled={state === "saved"} />
      {draft.notes && <p className="mt-2 text-xs italic text-muted">{draft.notes}</p>}
      {issues.length > 0 && <ul className="mt-2 space-y-0.5 text-xs text-amber-900">{issues.map((i) => <li key={i}>⚠ {i}</li>)}</ul>}
      {err && <p role="alert" className="mt-2 text-sm text-red-700">{err}</p>}
      {state === "saved" && <p role="status" className="mt-3 text-sm font-semibold text-[#1F8A4C]">Saved to Content Studio as a draft.</p>}
      <div className={`mt-4 flex flex-wrap gap-2 ${compact ? "flex-col items-start" : "items-center"}`}>
        {state !== "saved" && <button className="btn" disabled={state === "saving" || !text.trim()} onClick={() => save(false)}>Save to Content Studio</button>}
        <button className="btn btn-blue" disabled={state === "saving" || !text.trim()} onClick={() => save(true)}>{state === "saved" ? "Open in Content Studio" : "Send to approval"}</button>
        {onDiscard && state !== "saved" && <button className="btn !border-transparent text-muted" onClick={onDiscard}>Discard</button>}
      </div>
    </div>
  );
}
