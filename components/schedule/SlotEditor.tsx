"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Edit slots": the fixed weekly publishing times that "Next free slot" uses. */
export default function SlotEditor({ slots, tz, summary }: { slots: { days: number[]; time: string }; tz: string; summary: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState(slots.days);
  const [time, setTime] = useState(slots.time);
  const [err, setErr] = useState("");
  async function save() {
    setErr("");
    const r = await fetch("/api/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slots: { days, time } }) });
    if (r.ok) { setOpen(false); router.refresh(); } else setErr("Couldn't save your slots. Try again.");
  }
  return (
    <>
      <button className="btn btn-lg" title={`Next free slot uses: ${summary}`} onClick={() => setOpen(true)}>Edit slots</button>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
          <div role="dialog" aria-modal="true" aria-label="Edit slots" className="card w-full max-w-md p-6">
            <h3 className="text-xl">Edit slots</h3>
            <p className="mt-1 text-sm text-muted">Used by &quot;Next free slot&quot;. Now: {summary}. Already scheduled posts keep their time.</p>
            <div className="mt-4 flex flex-wrap gap-2">{DAYS.map((d, i) => <button key={d} aria-pressed={days.includes(i)} className={`btn !px-4 ${days.includes(i) ? "btn-dark" : ""}`} onClick={() => setDays((s) => s.includes(i) ? s.filter((x) => x !== i) : [...s, i])}>{d}</button>)}</div>
            <div className="mt-4 flex items-center gap-3"><input type="time" aria-label="Time" className="field !w-auto" value={time} onChange={(e) => setTime(e.target.value)} /><span className="text-sm text-muted">{tz}</span></div>
            {err && <p role="alert" className="mt-3 text-sm text-red-700">{err}</p>}
            <div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={() => setOpen(false)}>Cancel</button><button className="btn btn-dark" disabled={!days.length} onClick={save}>Save</button></div>
          </div>
        </div>
      )}
    </>
  );
}
