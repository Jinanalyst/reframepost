"use client";
import { useState } from "react";
import { api, DraftCard, Priority, Spinner, Tag, type Draft, type Task } from "./shared";

const xSearch = (q: string) => `https://x.com/search?q=${encodeURIComponent(q)}&f=live`;
const redditSearch = (q: string) => `https://www.reddit.com/search/?q=${encodeURIComponent(q)}&sort=new`;
/** The one button each mission offers, by what it asks the user to do. */
const ACTION_LABEL: Record<string, string> = { draft_post: "Generate draft", draft_reply: "Draft a reply", research: "Show searches", review: "Ask for a summary" };

export default function MissionCard({ t, onStatus, onAsk }: { t: Task; onStatus: (id: string, s: string) => void; onAsk: (prompt: string) => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [showQueries, setShowQueries] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const done = t.status === "done", skipped = t.status === "skipped", closed = done || skipped;

  async function write(kind: "post" | "reply", source?: string) {
    setBusy(true); setErr("");
    const brief = `${t.title}. ${t.description} Objective: ${t.objective}. ${t.action}`;
    const r = await api<{ title: string; text: string; notes: string }>("content", "POST", { op: "generate", kind, channel: t.channel, brief, source });
    setBusy(false);
    if (r.error) return setErr(r.error);
    setDraft({ kind, channel: t.channel, title: r.title || t.title, text: r.text, notes: r.notes, taskId: t.id, source: "task", sourceNote: source ? `Replying to:\n${source}` : t.title });
    setReplyTo(null);
  }
  function act() {
    if (t.actionKind === "draft_post") write("post");
    else if (t.actionKind === "draft_reply") setReplyTo("");
    else if (t.actionKind === "research") setShowQueries((v) => !v);
    else onAsk(`Review my marketing results. ${t.action} What's working, what isn't, and what should I change this week?`);
  }

  return (
    <article className={`rounded-3xl border border-line p-5 transition sm:p-7 ${closed ? "bg-[#EFEFEB]" : "bg-white"}`}>
      <div className="flex gap-4 sm:gap-5">
        <button type="button" onClick={() => onStatus(t.id, done ? "todo" : "done")} aria-pressed={done}
          aria-label={done ? `Mark "${t.title}" as not done` : `Mark "${t.title}" as done`}
          className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 transition ${done ? "border-[#1F7A45] bg-[#1F7A45] text-white" : "border-ink/80 bg-white hover:bg-[#F0F0EC]"}`}>
          {done && <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 10.5l3.2 3L15 6.5" /></svg>}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <Priority p={t.priority} />
            <Tag>{t.channel}</Tag>
            <span className="text-sm text-muted">Objective · {t.objective}</span>
            <span className={`ml-auto text-sm font-semibold ${done ? "text-[#1F7A45]" : "text-muted"}`}>{done ? "Done" : skipped ? "Skipped" : "To do"}</span>
          </div>
          <h3 className={`mt-3 text-[21px] font-semibold leading-snug ${closed ? "text-muted line-through decoration-1" : ""}`}>{t.title}</h3>
          <p className={`mt-2 text-[16px] leading-relaxed ${closed ? "text-muted" : "text-[#4A4F57]"}`}>{t.description}</p>

          {showQueries && (t.queries?.length ?? 0) > 0 && (
            <div className="mt-4 rounded-2xl bg-bg p-4">
              <p className="text-xs text-muted">Search these yourself and note who describes the problem. Each link opens X or Reddit in a new tab.</p>
              <ul className="mt-2 space-y-1.5">{t.queries!.map((q) => (
                <li key={q} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <code className="rounded bg-white px-2 py-0.5">{q}</code>
                  <a className="text-brand underline" href={xSearch(q)} target="_blank" rel="noopener noreferrer">Search X</a>
                  <a className="text-brand underline" href={redditSearch(q)} target="_blank" rel="noopener noreferrer">Search Reddit</a>
                </li>))}
              </ul>
            </div>
          )}
          {replyTo !== null && !draft && (
            <div className="mt-4">
              <label className="text-sm font-semibold" htmlFor={`src-${t.id}`}>Paste the post or comment you want to reply to</label>
              <textarea id={`src-${t.id}`} className="field mt-2 h-28 !text-[15px]" value={replyTo} onChange={(e) => setReplyTo(e.target.value)} />
              <div className="mt-2 flex gap-2">
                <button className="btn btn-dark" disabled={busy || replyTo.trim().length < 10} onClick={() => write("reply", replyTo)}>Write the reply</button>
                <button className="btn !border-transparent text-muted" onClick={() => setReplyTo(null)}>Cancel</button>
              </div>
            </div>
          )}
          {draft && <div className="mt-4"><DraftCard draft={draft} onDiscard={() => setDraft(null)} /></div>}
          {err && <p role="alert" className="mt-3 text-sm text-red-700">{err}</p>}

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
            <p className="min-w-0 flex-1 basis-64 text-[15px]"><b>Suggested action</b> <span className="text-[#4A4F57]">· {t.action}</span></p>
            {busy && <Spinner label="Writing…" />}
            {!closed && t.source !== "fixed" && <button className="text-sm text-muted hover:text-ink" onClick={() => onStatus(t.id, "skipped")}>Skip</button>}
            {skipped && <button className="text-sm text-muted hover:text-ink" onClick={() => onStatus(t.id, "todo")}>Undo skip</button>}
            {t.source === "fixed" && <a className="btn btn-dark" href={"/dashboard/marketer/" + (t.queries?.[0] || "profile")}>Open →</a>}
            {t.source !== "fixed" && !closed && !draft && replyTo === null && (
              <button className="btn btn-dark btn-lg !px-6 !py-3" disabled={busy} onClick={act}>{t.actionKind === "research" && showQueries ? "Hide searches" : ACTION_LABEL[t.actionKind] ?? "Start"}</button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
