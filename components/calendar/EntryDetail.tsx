"use client";
import { useEffect, useState } from "react";
import type { Entry } from "@/lib/calendar/server";
import { dayLabel } from "@/lib/calendar/core";
import type { LinkedInInfo } from "./ScheduleWizard";
import { StatusChip } from "./StatusChip";

type Ev = { event: string; attempt: number | null; message: string | null; when: string };
const EVENT_LABEL: Record<string, string> = {
  scheduled: "Scheduled", rescheduled: "Rescheduled", cancelled: "Cancelled", posted: "Published", retry: "Attempt failed, will retry",
  failed: "Failed", interrupted: "Interrupted", unapproved: "Sent back for approval", manual_posted: "Recorded as published",
};

/** One calendar entry: preview, result, publishing log and the actions its state allows. */
export default function EntryDetail({ id, tz, linkedin, onClose, onChanged, onReview }: {
  id: string; tz: string; linkedin: LinkedInInfo; onClose: () => void; onChanged: () => void; onReview: (draftId: string) => void;
}) {
  const [data, setData] = useState<{ entry: Entry; events: Ev[] } | null>(null);
  const [err, setErr] = useState<{ t: string; reconnect?: boolean } | null>(null);
  const [busy, setBusy] = useState("");
  const [local, setLocal] = useState("");
  const [url, setUrl] = useState("");
  const [sure, setSure] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    fetch(`/api/calendar?id=${encodeURIComponent(id)}`).then((r) => r.json()).then((j) => {
      if (j.error) setErr({ t: j.error }); else { setData(j); setLocal(j.entry.local); }
    }).catch(() => setErr({ t: "Couldn't load this post." }));
  }, [id, tick]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  async function call(key: string, url: string, method: string, body: object, done?: () => void) {
    setBusy(key); setErr(null);
    try {
      const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setErr({ t: j.error || "That didn't work. Try again.", reconnect: j.reconnect });
      else done?.();
      onChanged(); setTick((t) => t + 1); setSure(false);
    } finally { setBusy(""); }
  }

  const e = data?.entry, a = e?.actions;
  return (
    <div className="fixed inset-0 z-20 grid place-items-center overflow-y-auto bg-black/40 p-4" onClick={(ev) => { if (ev.target === ev.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-labelledby="entry-title" className="card my-8 w-full max-w-2xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="entry-title" className="text-2xl">{e ? `${dayLabel(e.day, { weekday: true, year: true })} · ${e.time}` : "Post"}</h2>
            {e && <p className="mt-1 text-sm text-muted">{tz} · {e.mode === "manual" ? "Manual publishing (you post it yourself)" : `LinkedIn${linkedin.name ? ` · ${linkedin.name}` : ""}, published automatically`}</p>}
          </div>
          <button className="btn !px-3 !py-1.5" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {!e && !err && <p className="mt-6 text-muted">Loading…</p>}

        {e && (<>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <StatusChip status={e.status} />
            {e.mode === "manual" && <span className="chip !px-2.5 !py-0.5 bg-violet-50 text-violet-800">Manual publishing</span>}
            {e.images > 0 && <span className="text-xs text-muted">{e.images} image{e.images > 1 ? "s" : ""}</span>}
          </div>

          {e.status === "published" && (
            <div className="mt-4 rounded-2xl bg-green-50 p-4 text-sm text-green-900">
              Published{e.postedAt ? ` ${new Date(e.postedAt).toLocaleString("en-US", { timeZone: tz, dateStyle: "medium", timeStyle: "short" })}` : ""}.
              {e.postUrl ? <> <a className="font-semibold underline" href={e.postUrl} target="_blank" rel="noreferrer">View the post</a></> : " No link was recorded."}
            </div>
          )}
          {e.status === "manual_due" && (
            <div className="mt-4 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-900">
              <strong>Manual action needed.</strong> Reframe doesn&apos;t post this one. Copy the text, post it on LinkedIn, then paste the post&apos;s link below and mark it published.
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn !py-2 !text-xs" onClick={() => navigator.clipboard.writeText(e.text).then(() => setCopied(true))}>{copied ? "Copied" : "Copy text"}</button>
                <a className="btn !py-2 !text-xs" href="https://www.linkedin.com/feed/" target="_blank" rel="noreferrer">Open LinkedIn</a>
              </div>
            </div>
          )}
          {e.status === "failed" && <p className="mt-4 rounded-2xl bg-red-50 p-4 text-sm text-red-800">Failed after {Math.max(e.attempts, 1)} {e.attempts > 1 ? "tries" : "try"}: {e.lastError}</p>}
          {e.status === "awaiting_approval" && <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">This post changed after you approved it, so it won&apos;t publish. Review it and confirm to put it back on the schedule.</p>}
          {e.status === "publishing" && <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">Being published right now. This updates on its own in a minute.</p>}
          {e.raw === "pending" && e.attempts > 0 && <p className="mt-4 text-sm text-amber-800">Attempt {e.attempts} failed ({e.lastError}). It retries automatically.</p>}

          <div className="mt-4 rounded-2xl border border-line bg-[#FAFAF8] p-4">
            <p className={`max-h-64 overflow-y-auto whitespace-pre-wrap break-words text-[15px] leading-relaxed ${e.status === "cancelled" ? "text-muted" : ""}`}>{e.text}</p>
          </div>

          <div className="mt-5 space-y-4">
            {a?.reschedule && (
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="resched" className="text-sm font-semibold">{e.raw === "failed" ? "Try again at" : "Reschedule to"}</label>
                <input id="resched" type="datetime-local" className="field !w-auto !py-2" value={local} onChange={(ev) => setLocal(ev.target.value)} />
                <button className="btn !py-2" disabled={!!busy || !local || local === e.local && e.raw === "pending"}
                  onClick={() => call("move", "/api/calendar", "PATCH", { action: "reschedule", id, local })}>{busy === "move" ? "Saving…" : "Save time"}</button>
              </div>
            )}
            {a?.markPublished && (
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="posturl" className="text-sm font-semibold">{e.mode === "manual" ? "Posted it?" : "It went out anyway?"}</label>
                <input id="posturl" type="url" placeholder="https://www.linkedin.com/feed/update/…" className="field !w-auto min-w-0 flex-1 !py-2" value={url} onChange={(ev) => setUrl(ev.target.value)} />
                <button className="btn !py-2" disabled={!!busy} onClick={() => call("mark", "/api/calendar", "PATCH", { action: "mark_published", id, url: url || undefined })}>
                  {busy === "mark" ? "Saving…" : "Mark as published"}
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {a?.retry && (
                <button className="btn btn-dark !py-2" disabled={!!busy} onClick={() => call("retry", "/api/schedule", "PATCH", { id, retry: true })}>{busy === "retry" ? "Retrying…" : "Retry now"}</button>
              )}
              {a?.review && <button className="btn btn-dark !py-2" onClick={() => onReview(e.draftId)}>Review &amp; schedule</button>}
              {a?.cancel && (sure
                ? <button className="btn !py-2 border-red-300 text-red-700" disabled={!!busy} onClick={() => call("cancel", "/api/calendar", "PATCH", { action: "cancel", id })}>{busy === "cancel" ? "Cancelling…" : "Yes, cancel this post"}</button>
                : <button className="btn !py-2" onClick={() => setSure(true)}>Cancel post</button>)}
              {(err?.reconnect || e.lastError?.includes("Reconnect LinkedIn")) && <a className="btn btn-blue !py-2" href="/api/linkedin/connect">Reconnect LinkedIn</a>}
            </div>
            {sure && <p className="text-xs text-muted">Cancelling takes it off the schedule and removes its approval{e.images ? " and its image files" : ""}. It stays on the calendar as Cancelled.</p>}
          </div>

          {data!.events.length > 0 && (
            <details className="mt-6">
              <summary className="cursor-pointer text-sm font-semibold">Publishing log ({data!.events.length})</summary>
              <ol className="mt-2 space-y-1.5 text-sm">
                {data!.events.map((v, i) => (
                  <li key={i} className="flex flex-wrap gap-x-3">
                    <span className="w-36 shrink-0 text-muted">{v.when}</span>
                    <span className="font-semibold">{EVENT_LABEL[v.event] ?? v.event}{v.attempt ? ` (attempt ${v.attempt})` : ""}</span>
                    {v.message && <span className="min-w-0 break-all text-muted">{v.message}</span>}
                  </li>
                ))}
              </ol>
            </details>
          )}
        </>)}
        {err && <p role="alert" className="mt-4 text-sm text-red-700">{err.t} {err.reconnect && <a className="font-semibold underline" href="/api/linkedin/connect">Reconnect LinkedIn</a>}</p>}
      </div>
    </div>
  );
}
