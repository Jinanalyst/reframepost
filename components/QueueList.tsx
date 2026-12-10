"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Item = { id: string; text: string; status: string; day: string; time: string; local: string; retrying: string | null; note: string | null; images: number };
type Recent = { id: string; text: string; status: string; error: string | null; attempts: number; when: string; url: string; images: number; imageFailed: boolean };
type When = { type: "now" } | { type: "next" } | { type: "at"; local: string };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const first = (t: string) => { const s = t.replace(/\s+/g, " ").trim(); return s.length > 110 ? s.slice(0, 110) + "…" : s; };
const imgLabel = (n: number) => `${n} image${n === 1 ? "" : "s"}`;

export default function QueueList({ items, recent, summary, slots, tz }: { items: Item[]; recent: Recent[]; summary: string; slots: { days: number[]; time: string }; tz: string }) {
  const router = useRouter();
  const [edit, setEdit] = useState<Item | null>(null);
  const [resched, setResched] = useState<Item | null>(null);
  const [editSlots, setEditSlots] = useState(false);
  const [days, setDays] = useState(slots.days);
  const [time, setTime] = useState(slots.time);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState<{ t: string; reconnect?: boolean }>({ t: "" });

  async function call(method: string, body?: object, qs = "") {
    setBusy(method + ((body as { id?: string })?.id ?? qs)); setErr({ t: "" });
    const r = await fetch("/api/schedule" + qs, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({})); setBusy("");
    if (!r.ok) { setErr({ t: j.error || "Something went wrong.", reconnect: j.reconnect }); router.refresh(); return false; }
    router.refresh(); return true;
  }
  const cancel = (id: string) => call("DELETE", undefined, `?id=${id}`);
  const retry = (id: string) => call("PATCH", { id, retry: true });
  const postWithoutImages = (id: string) => call("PATCH", { id, retry: true, dropImages: true });
  const approve = (id: string) => call("PATCH", { id, approve: true });
  // Saving an edit always sends the post back to draft; "Approve & schedule" saves and re-approves in one click.
  async function saveEdit(andApprove: boolean) { if (edit && (await call("PATCH", { id: edit.id, text: edit.text, ...(andApprove ? { approve: true } : {}) }))) setEdit(null); }
  async function move(when: When) { if (resched && (await call("PATCH", { id: resched.id, when }))) setResched(null); }
  async function saveSlots() {
    const r = await fetch("/api/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slots: { days, time } }) });
    if (r.ok) { setEditSlots(false); router.refresh(); }
  }
  const modal = "fixed inset-0 z-10 grid place-items-center bg-black/40 p-4";
  const drafts = items.filter((it) => it.status === "draft");
  const queued = items.filter((it) => it.status !== "draft");

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-4xl">Queue</h1><p className="mt-2 text-lg text-muted">Times are in {tz}. &quot;Next free slot&quot; uses: {summary}.</p></div>
        <button className="btn btn-lg" onClick={() => setEditSlots(true)}>Edit slots</button>
      </div>
      {err.t && <p role="alert" className="mt-4 text-sm text-red-700">{err.t} {err.reconnect && <a className="font-semibold underline" href="/api/linkedin/connect">Reconnect LinkedIn</a>}</p>}

      {drafts.length > 0 && (<>
        <h2 className="mt-8 text-xl">Waiting for your approval</h2>
        <p className="mt-1 text-sm text-muted">Drafts never post. Approve one to put it back in the queue.</p>
        <div className="mt-4 space-y-4">
          {drafts.map((it) => (
            <div key={it.id} className="card flex flex-wrap items-start gap-4 border-dashed p-5 sm:flex-nowrap sm:items-center">
              <div className="w-28 shrink-0"><div className="font-semibold text-muted">Draft</div><div className="text-xs text-muted">was {it.day} {it.time}</div></div>
              <div className="min-w-0 flex-1 basis-48"><p className="break-words text-[15px]">{first(it.text)}</p>
                {it.images > 0 && <span className="chip mr-2 mt-2 bg-black/5 text-muted">{imgLabel(it.images)}</span>}
                <span className="chip mt-2 bg-amber-50 text-amber-800">Needs approval</span>
                {it.note && <p className="mt-2 text-xs text-amber-800">{it.note}</p>}</div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <button className="btn !py-2" onClick={() => setEdit(it)}>Edit</button>
                <button className="btn !py-2" disabled={!!busy} onClick={() => cancel(it.id)}>Remove</button>
                <button className="btn btn-dark !py-2" disabled={!!busy} onClick={() => approve(it.id)}>{busy === `PATCH${it.id}` ? "Approving…" : "Approve & schedule"}</button>
              </div>
            </div>))}
        </div>
      </>)}

      {drafts.length > 0 && <h2 className="mt-12 text-xl">Scheduled</h2>}
      <div className={drafts.length ? "mt-4 space-y-4" : "mt-8 space-y-4"}>
        {!queued.length && <div className="card p-8 text-center text-muted">Nothing scheduled. Reframe a tweet, then approve and schedule it.</div>}
        {queued.map((it, idx) => (
          <div key={it.id} className="card flex flex-wrap items-start gap-4 p-5 sm:flex-nowrap sm:items-center">
            <div className="w-28 shrink-0"><div className="font-semibold">{it.day}</div><div className="text-muted">{it.time}</div></div>
            <div className="min-w-0 flex-1 basis-48"><p className="break-words text-[15px]">{first(it.text)}</p>
              {it.images > 0 && <span className="chip mr-2 mt-2 bg-black/5 text-muted">{imgLabel(it.images)}</span>}
              <span className={`chip mt-2 ${it.status === "processing" ? "bg-amber-50 text-amber-800" : idx === 0 ? "bg-blue-50 text-brand" : "bg-black/5 text-muted"}`}>{it.status === "processing" ? "Posting now…" : idx === 0 ? "Next up" : "Scheduled"}</span>
              {it.retrying && <p className="mt-2 text-xs text-amber-800">{it.retrying}</p>}</div>
            {it.status === "pending" && (
              <div className="flex shrink-0 gap-2">
                <button className="btn !py-2" onClick={() => setEdit(it)}>Edit</button>
                <button className="btn !py-2" onClick={() => setResched(it)}>Reschedule</button>
                <button className="btn !py-2" disabled={!!busy} onClick={() => cancel(it.id)}>Cancel</button>
              </div>
            )}
          </div>))}
      </div>

      {recent.length > 0 && <h2 className="mt-12 text-xl">Posted &amp; failed</h2>}
      <div className="mt-4 space-y-3">
        {recent.map((r) => r.status === "posted" ? (
          <div key={r.id} className="card flex flex-wrap items-center justify-between gap-2 px-6 py-4 text-sm"><span className="min-w-0 break-words">&quot;{first(r.text)}&quot;</span>
            <span className="text-muted">Posted {r.when}{r.images > 0 && ` · ${imgLabel(r.images)}`}{r.url && <> · <a className="font-semibold text-brand" href={r.url} target="_blank" rel="noreferrer">View on LinkedIn</a></>}</span></div>
        ) : (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-red-200 bg-red-50/40 px-6 py-4 text-sm text-red-800">
            <div className="min-w-0"><div className="break-words">&quot;{first(r.text)}&quot;</div>
              <div className="mt-1 text-xs">Failed after {Math.max(r.attempts, 1)} {r.attempts > 1 ? "tries" : "try"} · {r.error}</div></div>
            <div className="flex shrink-0 gap-2">
              {r.error?.includes("Reconnect LinkedIn") && <a className="btn btn-blue !py-2 !text-xs" href="/api/linkedin/connect">Reconnect LinkedIn</a>}
              <button className="btn !py-2 !text-xs" disabled={!!busy} onClick={() => retry(r.id)}>{busy === `PATCH${r.id}` ? "Retrying…" : "Retry now"}</button>
              {r.imageFailed && r.images > 0 && <button className="btn !py-2 !text-xs" disabled={!!busy} onClick={() => postWithoutImages(r.id)}>Post without image</button>}
              <button className="btn !py-2 !text-xs" disabled={!!busy} onClick={() => cancel(r.id)}>Remove</button>
            </div>
          </div>))}
      </div>

      {edit && (<div className={modal}><div role="dialog" aria-modal="true" aria-label="Edit post" className="card w-full max-w-xl p-6">
        <h3 className="text-xl">Edit post</h3><p className="mt-1 text-sm text-muted">Saving moves it back to draft. It won&apos;t post until you approve it again.</p><textarea className="field mt-4 h-64" value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} />
        <div className="mt-2 text-xs text-muted">{edit.text.length} / 3,000 · lines before the first blank line show above &quot;…see more&quot;</div>
        <div className="mt-4 flex flex-wrap justify-end gap-2"><button className="btn" onClick={() => setEdit(null)}>Close</button>
          <button className="btn" disabled={!!busy || !edit.text.trim() || edit.text.length > 3000} onClick={() => saveEdit(false)}>Save as draft</button>
          <button className="btn btn-dark" disabled={!!busy || !edit.text.trim() || edit.text.length > 3000} onClick={() => saveEdit(true)}>Approve &amp; schedule</button></div></div></div>)}
      {resched && (<div className={modal}><div role="dialog" aria-modal="true" aria-label="Reschedule post" className="card w-full max-w-md p-6">
        <h3 className="text-xl">Reschedule</h3>
        <div className="mt-4 flex flex-wrap items-center gap-3"><input type="datetime-local" aria-label="New date and time" className="field !w-auto" value={resched.local} onChange={(e) => setResched({ ...resched, local: e.target.value })} /><span className="text-sm text-muted">{tz}</span></div>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button className="btn" onClick={() => setResched(null)}>Close</button>
          <button className="btn" disabled={!!busy} onClick={() => move({ type: "next" })}>Next free slot</button>
          <button className="btn" disabled={!!busy} onClick={() => move({ type: "now" })}>Post now</button>
          <button className="btn btn-dark" disabled={!!busy || !resched.local} onClick={() => move({ type: "at", local: resched.local })}>Save</button>
        </div></div></div>)}
      {editSlots && (<div className={modal}><div role="dialog" aria-modal="true" aria-label="Edit slots" className="card w-full max-w-md p-6">
        <h3 className="text-xl">Edit slots</h3><p className="mt-1 text-sm text-muted">Used by &quot;Next free slot&quot;. Already scheduled posts keep their time.</p>
        <div className="mt-4 flex flex-wrap gap-2">{DAYS.map((d, i) => <button key={d} className={`btn !px-4 ${days.includes(i) ? "btn-dark" : ""}`} onClick={() => setDays((s) => s.includes(i) ? s.filter((x) => x !== i) : [...s, i])}>{d}</button>)}</div>
        <div className="mt-4 flex items-center gap-3"><input type="time" className="field !w-auto" value={time} onChange={(e) => setTime(e.target.value)} /><span className="text-sm text-muted">{tz}</span></div>
        <div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={() => setEditSlots(false)}>Cancel</button><button className="btn btn-dark" disabled={!days.length} onClick={saveSlots}>Save</button></div></div></div>)}
    </>
  );
}
