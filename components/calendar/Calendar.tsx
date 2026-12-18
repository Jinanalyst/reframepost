"use client";
import { useCallback, useEffect, useState } from "react";
import type { Entry } from "@/lib/calendar/server";
import { addDays, addMonths, dayLabel, DOW_LABELS, monthGrid, sameMonth, STATUS_LABEL, viewRange, viewTitle, weekDays, type DisplayStatus } from "@/lib/calendar/core";
import ScheduleWizard, { type LinkedInInfo } from "./ScheduleWizard";
import EntryDetail from "./EntryDetail";
import { StatusChip, STATUS_STYLE } from "./StatusChip";

type View = "day" | "week" | "month" | "upcoming";
const VIEWS: [View, string][] = [["day", "Day"], ["week", "Week"], ["month", "Month"], ["upcoming", "Upcoming"]];
const first = (t: string) => t.split("\n").find((l) => l.trim())?.trim() ?? "";
const NEEDS_YOU: DisplayStatus[] = ["manual_due", "failed", "awaiting_approval"];
const LEGEND: DisplayStatus[] = ["awaiting_approval", "scheduled", "manual_due", "publishing", "published", "failed", "cancelled"];

/** initialDay opens the Day view on that date (e.g. right after scheduling a post); actions go next to "Schedule a post". */
export default function Calendar({ tz, today, linkedin, initialDay, actions }: { tz: string; today: string; linkedin: LinkedInInfo; initialDay?: string; actions?: React.ReactNode }) {
  const [view, setView] = useState<View>(initialDay ? "day" : "month");
  const [anchor, setAnchor] = useState(initialDay || today);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [err, setErr] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [wizard, setWizard] = useState<{ draftId?: string; local?: string } | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let live = true;
    setErr("");
    const qs = view === "upcoming" ? "view=upcoming" : new URLSearchParams(viewRange(view, anchor)).toString();
    fetch(`/api/calendar?${qs}`).then((r) => r.json()).then((j) => {
      if (!live) return;
      if (j.error) { setErr(j.error); setEntries([]); } else setEntries(j.entries);
    }).catch(() => live && setErr("Couldn't load the calendar. Check your connection and try again."));
    return () => { live = false; };
  }, [view, anchor, tick]);

  // Publishing happens on the server; refresh every minute so "Publishing" turns into "Published" or "Failed" on its own.
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") reload(); }, 60_000);
    return () => clearInterval(t);
  }, [reload]);

  const byDay = new Map<string, Entry[]>();
  for (const e of entries ?? []) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e]);
  const move = (n: number) => setAnchor((a) => view === "month" ? addMonths(a, n) : addDays(a, view === "week" ? 7 * n : n));
  const goDay = (d: string) => { setAnchor(d); setView("day"); };

  const chip = (e: Entry) => (
    <button key={e.id} onClick={() => setOpen(e.id)}
      className={`block w-full truncate rounded-lg px-2 py-1 text-left text-xs font-medium hover:ring-1 hover:ring-ink/20 ${STATUS_STYLE[e.status]}`}
      title={`${e.time} · ${STATUS_LABEL[e.status]} · ${first(e.text)}`}>
      <span className="font-semibold">{e.time}</span> {first(e.text)}
      <span className="sr-only"> ({STATUS_LABEL[e.status]})</span>
    </button>
  );

  const card = (e: Entry) => (
    <button key={e.id} onClick={() => setOpen(e.id)} className="card flex w-full flex-wrap items-start gap-4 p-4 text-left hover:border-ink/30 sm:flex-nowrap">
      <div className="w-24 shrink-0"><div className="font-semibold">{e.time}</div><div className="text-xs text-muted">{e.mode === "manual" ? "Manual" : "LinkedIn"}</div></div>
      <div className="min-w-0 flex-1">
        <p className="break-words text-[15px]">{first(e.text)}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StatusChip status={e.status} />
          {e.mode === "manual" && <span className="chip !px-2.5 !py-0.5 bg-violet-50 text-violet-800">Manual publishing</span>}
          {e.images > 0 && <span className="text-xs text-muted">{e.images} image{e.images > 1 ? "s" : ""}</span>}
          {e.raw === "pending" && e.attempts > 0 && <span className="text-xs text-amber-800">Retry {e.attempts}/3 pending: {e.lastError}</span>}
          {e.status === "failed" && <span className="text-xs text-red-700">{e.lastError}</span>}
        </div>
      </div>
    </button>
  );

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <p className="max-w-xl text-muted">Times are in {tz}. Scheduled LinkedIn posts publish from our server, even with this tab closed.</p>
        <div className="flex flex-wrap gap-2">
        {actions}
        <button className="btn btn-dark btn-lg" onClick={() => setWizard({ local: view === "day" && anchor > today ? `${anchor}T09:00` : undefined })}>Schedule a post</button>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Calendar view" className="inline-flex rounded-full border border-line bg-white p-1">
          {VIEWS.map(([v, l]) => (
            <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}
              className="min-h-[40px] rounded-full px-4 text-sm font-semibold text-muted aria-selected:bg-ink aria-selected:text-white">{l}</button>
          ))}
        </div>
        {view !== "upcoming" && (
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn !px-3 !py-2" onClick={() => move(-1)} aria-label={`Previous ${view}`}>←</button>
            <button className="btn !py-2" onClick={() => setAnchor(today)}>Today</button>
            <button className="btn !px-3 !py-2" onClick={() => move(1)} aria-label={`Next ${view}`}>→</button>
            <h2 className="ml-2 text-xl" aria-live="polite">{viewTitle(view, anchor)}</h2>
          </div>
        )}
      </div>

      <ul className="mt-4 flex flex-wrap gap-2" aria-label="Status legend">
        {LEGEND.map((s) => <li key={s}><StatusChip status={s} /></li>)}
      </ul>

      {err && <p role="alert" className="mt-4 text-sm text-red-700">{err}</p>}
      {!entries && !err && <p className="mt-6 text-muted">Loading…</p>}

      {entries && view === "month" && (
        <div className="mt-6 overflow-x-auto">
          <div className="grid min-w-[720px] grid-cols-7 overflow-hidden rounded-3xl border border-line bg-line gap-px">
            {DOW_LABELS.map((d) => <div key={d} className="bg-[#FAFAF8] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted">{d}</div>)}
            {monthGrid(anchor).map((d) => {
              const list = byDay.get(d) ?? [];
              return (
                <div key={d} className={`min-h-[112px] p-1.5 ${sameMonth(d, anchor) ? "bg-white" : "bg-[#F6F6F3] text-[#9A9EA5]"}`}>
                  <button onClick={() => goDay(d)} aria-label={dayLabel(d, { weekday: true, year: true })}
                    className={`mb-1 grid h-7 w-7 place-items-center rounded-full text-sm font-semibold hover:bg-black/5 ${d === today ? "bg-ink text-white hover:bg-ink" : ""}`}>
                    {Number(d.slice(8))}
                  </button>
                  <div className="space-y-1">
                    {list.slice(0, 3).map((e) => chip(e))}
                    {list.length > 3 && <button className="px-2 text-xs font-semibold text-brand" onClick={() => goDay(d)}>+{list.length - 3} more</button>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {entries && view === "week" && (
        <div className="mt-6 grid gap-3 md:grid-cols-7">
          {weekDays(anchor).map((d) => {
            const list = byDay.get(d) ?? [];
            return (
              <div key={d} className={`rounded-3xl border bg-white p-3 ${d === today ? "border-ink" : "border-line"}`}>
                <button onClick={() => goDay(d)} className="text-sm font-semibold hover:text-brand">{dayLabel(d, { weekday: true })}</button>
                <div className="mt-2 space-y-1.5">
                  {list.map((e) => (
                    <button key={e.id} onClick={() => setOpen(e.id)} className={`block w-full rounded-xl p-2 text-left text-xs hover:ring-1 hover:ring-ink/20 ${STATUS_STYLE[e.status].replace("line-through", "")}`}>
                      <span className="block font-semibold">{e.time}{e.mode === "manual" ? " · Manual" : ""}</span>
                      <span className="block text-[11px] opacity-80">{STATUS_LABEL[e.status]}</span>
                      <span className={`mt-0.5 line-clamp-2 break-words ${e.status === "cancelled" ? "line-through" : ""}`}>{first(e.text)}</span>
                    </button>
                  ))}
                  {!list.length && <p className="text-xs text-muted">—</p>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {entries && view === "day" && (
        <div className="mt-6 space-y-3">
          {(byDay.get(anchor) ?? []).map(card)}
          {!(byDay.get(anchor) ?? []).length && (
            <div className="card p-8 text-center text-muted">
              Nothing on {dayLabel(anchor, { weekday: true })}.
              {anchor >= today && <> <button className="font-semibold text-brand" onClick={() => setWizard({ local: `${anchor > today ? anchor : addDays(today, 1)}T09:00` })}>Schedule a post</button></>}
            </div>
          )}
        </div>
      )}

      {entries && view === "upcoming" && (() => {
        const needs = entries.filter((e) => NEEDS_YOU.includes(e.status));
        const rest = entries.filter((e) => !NEEDS_YOU.includes(e.status));
        const days = [...new Set(rest.map((e) => e.day))];
        return (
          <div className="mt-6">
            {needs.length > 0 && (
              <section aria-labelledby="needs-you">
                <h2 id="needs-you" className="text-xl">Needs you</h2>
                <p className="mt-1 text-sm text-muted">Manual posts that are due, failed posts, and posts waiting for your approval.</p>
                <div className="mt-3 space-y-3">{needs.map((e) => <div key={e.id}><div className="mb-1 text-xs font-semibold text-muted">{dayLabel(e.day, { weekday: true })}</div>{card(e)}</div>)}</div>
              </section>
            )}
            <section aria-labelledby="coming-up" className={needs.length ? "mt-10" : ""}>
              <h2 id="coming-up" className="text-xl">Coming up</h2>
              {!rest.length && <div className="card mt-3 p-8 text-center text-muted">Nothing scheduled. <button className="font-semibold text-brand" onClick={() => setWizard({})}>Schedule a post</button></div>}
              {days.map((d) => (
                <div key={d} className="mt-4">
                  <h3 className="text-sm font-semibold text-muted">{dayLabel(d, { weekday: true, year: d.slice(0, 4) !== today.slice(0, 4) })}{d === today ? " · Today" : ""}</h3>
                  <div className="mt-2 space-y-3">{rest.filter((e) => e.day === d).map(card)}</div>
                </div>
              ))}
            </section>
          </div>
        );
      })()}

      {open && (
        <EntryDetail id={open} tz={tz} linkedin={linkedin} onClose={() => setOpen(null)} onChanged={reload}
          onReview={(draftId) => { setOpen(null); setWizard({ draftId }); }} />
      )}
      {wizard && (
        <ScheduleWizard tz={tz} today={today} linkedin={linkedin} initialDraftId={wizard.draftId} initialLocal={wizard.local}
          onClose={() => setWizard(null)}
          onDone={({ id, day }) => { setWizard(null); setAnchor(day); reload(); setOpen(id); }} />
      )}
    </>
  );
}
