"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Item = { id: string; text: string; day: string; time: string };
type Recent = { id: string; text: string; status: string; error: string | null; attempts: number; when: string; url: string };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const first = (t: string) => { const s = t.replace(/\s+/g, " ").trim(); return s.length > 110 ? s.slice(0, 110) + "…" : s; };

export default function QueueList({ items: initial, recent, summary, slots, tz }: { items: Item[]; recent: Recent[]; summary: string; slots: { days: number[]; time: string }; tz: string; linkedinConnected: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [drag, setDrag] = useState<string | null>(null);
  const [edit, setEdit] = useState<Item | null>(null);
  const [editSlots, setEditSlots] = useState(false);
  const [days, setDays] = useState(slots.days);
  const [time, setTime] = useState(slots.time);
  const [err, setErr] = useState("");
  const api = (method: string, body?: unknown, qs = "") => fetch("/api/queue" + qs, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });

  async function drop(overId: string) {
    if (!drag || drag === overId) return;
    const next = [...items]; const from = next.findIndex((i) => i.id === drag), to = next.findIndex((i) => i.id === overId);
    const [m] = next.splice(from, 1); next.splice(to, 0, m);
    // keep each slot's date/time, move only the text
    setItems(next.map((n, i) => ({ ...n, day: items[i].day, time: items[i].time })));
    await api("PATCH", { order: next.map((n) => n.id) }); router.refresh();
  }
  async function remove(id: string) { setItems((s) => s.filter((i) => i.id !== id)); await api("DELETE", undefined, `?id=${id}`); router.refresh(); }
  async function saveEdit() {
    if (!edit) return; const r = await api("PATCH", { id: edit.id, finalText: edit.text });
    if (!r.ok) return setErr("Couldn't save."); setItems((s) => s.map((i) => (i.id === edit.id ? edit : i))); setEdit(null); router.refresh();
  }
  async function saveSlots() {
    const r = await fetch("/api/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slots: { days, time } }) });
    if (r.ok) { setEditSlots(false); router.refresh(); setTimeout(() => location.reload(), 150); }
  }

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div><h1 className="text-4xl">Queue</h1><p className="mt-2 text-lg text-muted">Posts go out on your slots: {summary}.</p></div>
        <button className="btn btn-lg" onClick={() => setEditSlots(true)}>Edit slots</button>
      </div>
      <div className="mt-8 space-y-4">
        {!items.length && <div className="card p-8 text-center text-muted">Nothing queued. Reframe a tweet and click “Add to queue”.</div>}
        {items.map((it, idx) => (
          <div key={it.id} draggable onDragStart={() => setDrag(it.id)} onDragOver={(e) => e.preventDefault()} onDrop={() => drop(it.id)} onDragEnd={() => setDrag(null)}
            className="card flex items-start gap-4 p-5 sm:items-center">
            <span className="cursor-grab select-none text-muted" title="Drag to reorder">⋮⋮</span>
            <div className="w-28 shrink-0"><div className="font-semibold">{it.day}</div><div className="text-muted">{it.time}</div></div>
            <div className="min-w-0 flex-1"><p className="text-[15px]">{first(it.text)}</p>
              <span className={`chip mt-2 ${idx === 0 ? "bg-blue-50 text-brand" : "bg-black/5 text-muted"}`}>{idx === 0 ? "Next up" : "Scheduled"}</span></div>
            <button className="btn !py-2" onClick={() => setEdit(it)}>Edit</button>
            <button className="btn !h-10 !w-10 !p-0" aria-label="Remove" onClick={() => remove(it.id)}>✕</button>
          </div>))}
      </div>

      {recent.length > 0 && <h2 className="mt-12 text-xl">Recently posted</h2>}
      <div className="mt-4 space-y-3">
        {recent.map((r) => r.status === "posted" ? (
          <div key={r.id} className="card flex flex-wrap items-center justify-between gap-2 px-6 py-4 text-sm"><span>&quot;{first(r.text)}&quot;</span>
            <span className="text-muted">Posted {r.when}{r.url && <> · <a className="font-semibold text-brand" href={r.url} target="_blank" rel="noreferrer">View on LinkedIn</a></>}</span></div>
        ) : (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-red-200 bg-red-50/40 px-6 py-4 text-sm text-red-800"><span>&quot;{first(r.text)}&quot;</span>
            <span>Failed after {Math.max(r.attempts, 1)} {r.attempts > 1 ? "tries" : "try"} · {r.error}{r.error?.includes("disconnected") && <> · <a className="font-semibold underline" href="/api/linkedin/connect">Reconnect</a></>}</span></div>))}
      </div>

      {edit && (<div className="fixed inset-0 z-10 grid place-items-center bg-black/40 p-4"><div className="card w-full max-w-xl p-6">
        <h3 className="text-xl">Edit post</h3><textarea className="field mt-4 h-64" value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} />
        <div className="mt-2 text-xs text-muted">{edit.text.length} / 3,000</div>{err && <p className="text-sm text-red-700">{err}</p>}
        <div className="mt-4 flex justify-end gap-2"><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn btn-dark" disabled={!edit.text.trim() || edit.text.length > 3000} onClick={saveEdit}>Save</button></div></div></div>)}
      {editSlots && (<div className="fixed inset-0 z-10 grid place-items-center bg-black/40 p-4"><div className="card w-full max-w-md p-6">
        <h3 className="text-xl">Edit slots</h3><div className="mt-4 flex flex-wrap gap-2">{DAYS.map((d, i) => <button key={d} className={`btn !px-4 ${days.includes(i) ? "btn-dark" : ""}`} onClick={() => setDays((s) => s.includes(i) ? s.filter((x) => x !== i) : [...s, i])}>{d}</button>)}</div>
        <div className="mt-4 flex items-center gap-3"><input type="time" className="field !w-auto" value={time} onChange={(e) => setTime(e.target.value)} /><span className="text-sm text-muted">{tz}</span></div>
        <div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={() => setEditSlots(false)}>Cancel</button><button className="btn btn-dark" disabled={!days.length} onClick={saveSlots}>Save</button></div></div></div>)}
    </>
  );
}
