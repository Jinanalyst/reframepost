"use client";
import { useEffect, useState } from "react";
import type { Pickable } from "@/lib/calendar/server";
import { addDays, STATUS_LABEL, type PublishMode } from "@/lib/calendar/core";
import { StatusChip } from "./StatusChip";

export type LinkedInInfo = { connected: boolean; name: string | null; expiresLocal: string | null; expired: boolean };
const STEPS = ["Content", "Account", "Date & time", "Preview", "Confirm"] as const;
const first = (t: string) => t.split("\n").find((l) => l.trim())?.trim() ?? "";

/** The five scheduling steps. Only the last button ("Confirm schedule") approves and schedules anything. */
export default function ScheduleWizard({ tz, today, linkedin, initialDraftId, initialLocal, onClose, onDone }: {
  tz: string; today: string; linkedin: LinkedInInfo; initialDraftId?: string; initialLocal?: string;
  onClose: () => void; onDone: (r: { id: string; day: string }) => void;
}) {
  const [step, setStep] = useState(initialDraftId ? 1 : 0);
  const [drafts, setDrafts] = useState<Pickable[] | null>(null);
  const [draftId, setDraftId] = useState(initialDraftId ?? "");
  const [mode, setMode] = useState<PublishMode>(linkedin.connected ? "auto" : "manual");
  const [local, setLocal] = useState(initialLocal ?? `${addDays(today, 1)}T09:00`);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ t: string; reconnect?: boolean } | null>(null);

  useEffect(() => {
    fetch("/api/calendar?view=drafts").then((r) => r.json()).then((j) => {
      if (j.error) setErr({ t: j.error }); else setDrafts(j.drafts);
    }).catch(() => setErr({ t: "Couldn't load your drafts. Try again." }));
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [busy, onClose]);

  const draft = drafts?.find((d) => d.draftId === draftId);
  const expiresBefore = mode === "auto" && !!linkedin.expiresLocal && linkedin.expiresLocal <= local;
  const canNext = [!!draft, mode === "manual" || linkedin.connected, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) && !expiresBefore, true, true][step];
  const when = local ? `${local.replace("T", " at ")} (${tz})` : "";

  async function confirm() {
    setBusy(true); setErr(null);
    try {
      const r = await fetch("/api/calendar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ draftId, mode, local, approve: true }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr({ t: j.error || "Couldn't schedule it.", reconnect: j.reconnect }); return; }
      onDone({ id: j.id, day: local.slice(0, 10) });
    } finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-20 grid place-items-center overflow-y-auto bg-black/40 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="wiz-title" className="card my-8 w-full max-w-2xl p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 id="wiz-title" className="text-2xl">Schedule a post</h2>
          <button className="btn !px-3 !py-1.5" onClick={onClose} disabled={busy} aria-label="Close">✕</button>
        </div>
        <ol className="mt-4 flex flex-wrap gap-1.5 text-xs" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === step ? "step" : undefined}
              className={`rounded-full px-3 py-1 font-semibold ${i === step ? "bg-ink text-white" : i < step ? "bg-blue-50 text-brand" : "bg-black/5 text-muted"}`}>
              {i + 1}. {s}
            </li>
          ))}
        </ol>

        <div className="mt-6 min-h-[220px]">
          {step === 0 && (
            <fieldset>
              <legend className="font-semibold">Pick the content</legend>
              <p className="mt-1 text-sm text-muted">Your drafts that aren&apos;t on the calendar yet. You approve the exact text in step 5.</p>
              {!drafts && !err && <p className="mt-4 text-sm text-muted">Loading drafts…</p>}
              {drafts && !drafts.length && (
                <p className="mt-4 rounded-2xl bg-black/5 p-4 text-sm">No drafts to schedule. <a className="font-semibold text-brand" href="/app/create">Create a post</a> first, or reschedule an entry already on the calendar.</p>
              )}
              <div className="mt-4 max-h-80 space-y-2 overflow-y-auto pr-1">
                {drafts?.map((d) => (
                  <label key={d.draftId} className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 ${draftId === d.draftId ? "border-brand bg-blue-50/40" : "border-line hover:border-ink/30"}`}>
                    <input type="radio" name="draft" className="mt-1" checked={draftId === d.draftId} onChange={() => setDraftId(d.draftId)} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[15px]">{first(d.text)}</span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                        <StatusChip status={d.status} />
                        {d.images > 0 && <span>{d.images} image{d.images > 1 ? "s" : ""}</span>}
                        <span>Created {d.created}</span>
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {step === 1 && (
            <fieldset>
              <legend className="font-semibold">Where should it go?</legend>
              <div className="mt-4 space-y-2">
                <label className={`flex items-start gap-3 rounded-2xl border p-4 ${!linkedin.connected ? "opacity-60" : "cursor-pointer"} ${mode === "auto" ? "border-brand bg-blue-50/40" : "border-line"}`}>
                  <input type="radio" name="mode" className="mt-1" disabled={!linkedin.connected} checked={mode === "auto"} onChange={() => setMode("auto")} />
                  <span>
                    <span className="block font-semibold">LinkedIn{linkedin.name ? ` · ${linkedin.name}` : ""}</span>
                    <span className="block text-sm text-muted">Published automatically through LinkedIn&apos;s official API at the time you pick. Your browser can be closed.</span>
                    {!linkedin.connected && <a className="mt-1 inline-block text-sm font-semibold text-brand" href="/api/linkedin/connect">{linkedin.expired ? "Reconnect LinkedIn" : "Connect LinkedIn"}</a>}
                  </span>
                </label>
                <label className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 ${mode === "manual" ? "border-violet-400 bg-violet-50/50" : "border-line"}`}>
                  <input type="radio" name="mode" className="mt-1" checked={mode === "manual"} onChange={() => setMode("manual")} />
                  <span>
                    <span className="block font-semibold">Manual publishing <span className="chip ml-1 bg-violet-100 !py-0.5 text-violet-800">Manual</span></span>
                    <span className="block text-sm text-muted">Reframe does <strong>not</strong> post this. At the time you pick, the calendar marks it &quot;Manual action needed&quot;: you copy the text, post it yourself, then record the link.</span>
                  </span>
                </label>
              </div>
            </fieldset>
          )}

          {step === 2 && (
            <div>
              <label htmlFor="wiz-when" className="font-semibold">Publication date and time</label>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <input id="wiz-when" type="datetime-local" className="field !w-auto" value={local} onChange={(e) => setLocal(e.target.value)} />
                <span className="text-sm text-muted">{tz}</span>
              </div>
              <p className="mt-2 text-sm text-muted">Times use your time zone ({tz}). Change it in Settings if that&apos;s wrong.</p>
              {expiresBefore && <p role="alert" className="mt-3 text-sm text-red-700">Your LinkedIn connection expires on {linkedin.expiresLocal?.replace("T", " ")}, before this time. <a className="font-semibold underline" href="/api/linkedin/connect">Reconnect LinkedIn</a> or pick an earlier time.</p>}
            </div>
          )}

          {step >= 3 && draft && (
            <div>
              {step === 3 && <p className="font-semibold">Preview</p>}
              {step === 4 && (
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                  <dt className="text-muted">Account</dt><dd className="font-semibold">{mode === "auto" ? `LinkedIn${linkedin.name ? ` · ${linkedin.name}` : ""} (automatic)` : "Manual publishing — you post it yourself"}</dd>
                  <dt className="text-muted">When</dt><dd className="font-semibold">{when}</dd>
                  <dt className="text-muted">Images</dt><dd>{draft.images ? `${draft.images} (uploaded at publish time)` : draft.status === "cancelled" ? "None (images are removed when a post is cancelled)" : "None"}</dd>
                </dl>
              )}
              <div className="mt-3 rounded-2xl border border-line bg-[#FAFAF8] p-4">
                <div className="text-sm font-semibold">{linkedin.name || "You"} <span className="font-normal text-muted">· LinkedIn</span></div>
                <p className="mt-2 max-h-72 overflow-y-auto whitespace-pre-wrap break-words text-[15px] leading-relaxed">{draft.text}</p>
                <div className="mt-2 text-xs text-muted">{draft.text.length.toLocaleString()} / 3,000 characters{draft.images ? ` · ${draft.images} image${draft.images > 1 ? "s" : ""}` : ""}</div>
              </div>
              {step === 3 && <p className="mt-3 text-sm text-muted">This is the exact text that will be {mode === "auto" ? "published" : "on your manual checklist"}. To change it, edit the draft first.</p>}
              {step === 4 && <p className="mt-4 text-sm">Confirming approves this exact text {mode === "auto" ? `and LinkedIn publishing at ${when}` : `as a manual post for ${when}`}. You can cancel or reschedule it until it goes out.</p>}
            </div>
          )}
        </div>

        {err && <p role="alert" className="mt-4 text-sm text-red-700">{err.t} {err.reconnect && <a className="font-semibold underline" href="/api/linkedin/connect">Reconnect LinkedIn</a>}</p>}
        <div className="mt-6 flex flex-wrap justify-between gap-2">
          <button className="btn" disabled={busy || step === 0} onClick={() => { setErr(null); setStep((s) => s - 1); }}>Back</button>
          {step < 4
            ? <button className="btn btn-dark" disabled={!canNext} onClick={() => { setErr(null); setStep((s) => s + 1); }}>{step === 3 ? "Looks right" : "Next"}</button>
            : <button className="btn btn-dark" disabled={busy || !draft} onClick={confirm}>{busy ? "Scheduling…" : "Confirm schedule"}</button>}
        </div>
        <p className="sr-only" aria-live="polite">Step {step + 1} of 5: {STEPS[step]}{draft ? `. Selected: ${STATUS_LABEL[draft.status]} draft` : ""}</p>
      </div>
    </div>
  );
}
