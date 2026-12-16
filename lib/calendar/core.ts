// Publishing Calendar: pure helpers shared by the server and the browser (no DB, no Node APIs).
// Calendar dates are plain "YYYY-MM-DD" strings in the user's saved time zone; the server turns them into UTC.

/** What the calendar shows. "manual_due" = a manual-publishing entry whose time has come: the user must post it and record it. */
export type DisplayStatus =
  | "draft" | "awaiting_approval" | "scheduled" | "manual_due" | "publishing" | "published" | "failed" | "cancelled";

export const STATUS_LABEL: Record<DisplayStatus, string> = {
  draft: "Draft",
  awaiting_approval: "Awaiting approval",
  scheduled: "Scheduled",
  manual_due: "Manual action needed",
  publishing: "Publishing",
  published: "Published",
  failed: "Failed",
  cancelled: "Cancelled",
};

export type PublishMode = "auto" | "manual";
export const MODES: readonly PublishMode[] = ["auto", "manual"];

/**
 * Maps a scheduled_posts row to what the user sees.
 * Row states: draft (approval cleared) | pending | processing | posted | failed | cancelled.
 */
export function displayStatus(r: { status: string; mode: string; scheduledAt: Date }, now = new Date()): DisplayStatus {
  switch (r.status) {
    case "draft": return "awaiting_approval";
    case "pending": return r.mode === "manual" && r.scheduledAt.getTime() <= now.getTime() ? "manual_due" : "scheduled";
    case "processing": return "publishing";
    case "posted": return "published";
    case "failed": return "failed";
    case "cancelled": return "cancelled";
    default: return "draft";
  }
}

/** Which actions a calendar entry offers. Mirrors the checks the API makes. */
export function actionsFor(r: { status: string; mode: string }) {
  const s = r.status;
  return {
    reschedule: s === "pending" || s === "failed",
    cancel: s === "draft" || s === "pending" || s === "failed",
    retry: s === "failed" && r.mode === "auto",
    // Manual entries are recorded by hand; a failed automatic post may have gone out anyway (e.g. interrupted), so the user can record it.
    markPublished: (s === "pending" && r.mode === "manual") || s === "failed",
    review: s === "draft" || s === "cancelled", // needs a fresh approval through the scheduling steps
  };
}

export const linkedinPostUrl = (urn: string) => `https://www.linkedin.com/feed/update/${urn}`;

/** A published-post link the user typed: http(s) only, ≤ 500 chars. Returns the cleaned URL or null. */
export function cleanPostUrl(raw: string): string | null {
  const s = raw.trim();
  if (!s || s.length > 500) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch { return null; }
}

// ---------- date-only arithmetic on "YYYY-MM-DD" ----------

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const isDay = (s: string) => {
  const m = DAY_RE.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
};
const toDate = (day: string) => { const [y, m, d] = day.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fromDate = (d: Date) => d.toISOString().slice(0, 10);

export const addDays = (day: string, n: number) => { const d = toDate(day); d.setUTCDate(d.getUTCDate() + n); return fromDate(d); };
export const addMonths = (day: string, n: number) => {
  const d = toDate(day);
  const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d.getUTCDate(), last));
  return fromDate(first);
};
export const weekday = (day: string) => toDate(day).getUTCDay(); // 0 = Sunday
/** Sunday on or before `day`. */
export const startOfWeek = (day: string) => addDays(day, -weekday(day));
export const weekDays = (day: string) => Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(day), i));
/** The 6 × 7 grid for the month that contains `day`, starting on the Sunday on or before the 1st. */
export function monthGrid(day: string) {
  const first = `${day.slice(0, 7)}-01`;
  const start = startOfWeek(first);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}
export const sameMonth = (a: string, b: string) => a.slice(0, 7) === b.slice(0, 7);

/** Inclusive date range the view needs. */
export function viewRange(view: "day" | "week" | "month", anchor: string): { from: string; to: string } {
  if (view === "day") return { from: anchor, to: anchor };
  if (view === "week") { const w = weekDays(anchor); return { from: w[0], to: w[6] }; }
  const g = monthGrid(anchor);
  return { from: g[0], to: g[41] };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DOW_LABELS = DOW_SHORT;
export function dayLabel(day: string, opts: { weekday?: boolean; year?: boolean } = {}) {
  const [y, m, d] = day.split("-").map(Number);
  return `${opts.weekday ? `${DOW_SHORT[weekday(day)]}, ` : ""}${MONTHS[m - 1].slice(0, 3)} ${d}${opts.year ? `, ${y}` : ""}`;
}
export function viewTitle(view: "day" | "week" | "month" | "upcoming", anchor: string) {
  const [y, m] = anchor.split("-").map(Number);
  if (view === "month") return `${MONTHS[m - 1]} ${y}`;
  if (view === "day") return dayLabel(anchor, { weekday: true, year: true });
  if (view === "week") {
    const w = weekDays(anchor);
    return `${dayLabel(w[0])} – ${dayLabel(w[6], { year: true })}`;
  }
  return "Upcoming";
}
