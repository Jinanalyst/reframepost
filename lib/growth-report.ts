// Growth numbers shared by Today and Results (moved from the old /growth page, unchanged).
import { missions, periodRows, stats } from "@/lib/growth";
import { records } from "@/lib/growth-db";

export type Stats = ReturnType<typeof stats>;

/** Headline stats for the last `days` and the period before it, plus tracked posts ranked by clicks. */
export async function growthReport(id: string, days: number) {
  const data = await records(id, days);
  const now = Date.now(), rows = periodRows(data.events, now, days);
  const summary = (end: number) => stats(periodRows(data.events, end, days), periodRows(data.posts, end, days).length);
  const current = summary(now), prev = summary(now - days * 864e5);
  const ranked = periodRows(data.posts, now, days)
    .map((post) => {
      const ids = new Set(data.urls.filter((l) => l.draftId === post.id).map((l) => l.id));
      return {
        title: (post.title || post.source).slice(0, 160),
        format: post.format,
        clicks: rows.filter((r) => r.kind === "Click" && ids.has(r.linkId)).length,
        tracked: ids.size > 0,
      };
    })
    .filter((post) => post.tracked)
    .sort((a, b) => b.clicks - a.clicks);
  const formats = new Map<string, number>();
  for (const post of ranked) if (post.format) formats.set(post.format, (formats.get(post.format) || 0) + post.clicks);
  const byFormat = [...formats.entries()].sort((a, b) => b[1] - a[1]);
  /** Enough tracked clicks to say one post did better than another. */
  const enough = ranked.length >= 2 && ranked[0].clicks >= 3 && ranked[0].clicks > ranked[1].clicks;
  return { data, rows, now, current, prev, ranked, byFormat, enough, performance: { current, prev, topics: ranked.slice(0, 5) } };
}

/** The 30-day plan's missions, one per day (day 1 = index 0), with their week. */
export const dailyMissions = missions.flatMap(([title, ...items], i) => items.map((task, j) => ({ day: i * 7 + j + 1, week: i + 1, weekTitle: title, task })));

/** Day of the 30-day plan (1–30) for a profile started at `started`. */
export const planDay = (started: Date | number, now = Date.now()) => Math.min(30, 1 + Math.floor((now - +started) / 864e5));

/** "1,234", "12.5%", "30 min" or "—" when there is no data. */
export const fmtStat = (n: number | null, k = "") =>
  n === null ? "—" : n.toLocaleString("en-US") + (k === "Conversion Rate" ? "%" : k === "Estimated Time Saved" ? " min" : "");
