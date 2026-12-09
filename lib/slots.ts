export type Slots = { days: number[]; time: string }; // days: 0=Sun..6=Sat, time "HH:MM" in user's tz
export const DEFAULT_SLOTS: Slots = { days: [2, 3, 4], time: "08:30" };

function parts(date: Date, tz: string) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", weekday: "short" });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(date)) o[p.type] = p.value;
  return o;
}
/** Convert a wall-clock time in tz to a UTC Date. */
export function zonedToUtc(y: number, m: number, d: number, h: number, min: number, tz: string) {
  const guess = Date.UTC(y, m - 1, d, h, min);
  const p = parts(new Date(guess), tz);
  const asLocal = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return new Date(guess - (asLocal - guess));
}
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Next `count` slot datetimes strictly after `from`. */
export function nextSlots(slots: Slots, tz: string, count: number, from = new Date()): Date[] {
  const [h, min] = slots.time.split(":").map(Number);
  const out: Date[] = [];
  if (!slots.days.length) return out;
  const base = parts(from, tz);
  for (let i = 0; out.length < count && i < 400; i++) {
    const noon = new Date(Date.UTC(+base.year, +base.month - 1, +base.day + i, 12));
    if (!slots.days.includes(noon.getUTCDay())) continue;
    const when = zonedToUtc(noon.getUTCFullYear(), noon.getUTCMonth() + 1, noon.getUTCDate(), h, min, tz);
    if (when > from) out.push(when);
  }
  return out;
}
export const fmtDay = (d: Date, tz: string) => new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric" }).format(d);
export const fmtTime = (d: Date, tz: string) => new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(d);
export const slotSummary = (s: Slots, tz: string) => {
  const [h, m] = s.time.split(":").map(Number);
  const t = new Date(Date.UTC(2000, 0, 1, h, m)).toLocaleTimeString("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit" });
  return `${[...s.days].sort().map((d) => DOW[d]).join(", ")} at ${t} (${tz})`;
};
export { DOW };
