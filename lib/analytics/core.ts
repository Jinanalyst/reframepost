// Live Analytics & conversions: builds the report from the growth tables' rows (pure: no DB, runs in tests).
// Headline numbers come from lib/growth's stats(), so this page and /growth always agree.
import { periodRows, stats, type Fact } from "../growth.ts";

export const RANGES = [7, 30, 90] as const;
export type RangeDays = (typeof RANGES)[number];

/** A growth_events row, plus the optional purchase value (cents) server events may send. */
export type Row = Fact & { id: string; value: number | null };
export type LinkRow = { id: string; title: string; destination: string; draftId: string | null; created: Date };
type Stats = ReturnType<typeof stats>;

export type ChannelRow = { source: string; visitors: number | null; leads: number | null; signups: number | null; purchases: number | null; revenue: number | null };
export type CampaignRow = { campaign: string; clicks: number; visitors: number | null; signups: number | null; purchases: number | null; revenue: number | null };
export type ContentRow = {
  id: string; draftId?: string | null; title: string; campaign: string | null; attached: boolean; source: string; leads: number | null; revenue: number | null;
  impressions: number | null; clicks: number; visitors: number | null; signups: number | null; purchases: number | null;
};
export type LiveEvent = { id: string; kind: string; title: string; amount: number; value: number | null; server: boolean; at: string };

export type Report = {
  range: { days: number; from: string; to: string };
  profile: { website: string } | null;
  current: Stats; previous: Stats;
  revenue: number | null; purchases: number | null; serverEvents: number;
  funnel: { impressions: number | null; clicks: number | null; visitors: number | null; signups: number | null; customers: number | null };
  weeks: { label: string; server: number; manual: number }[];
  channels: ChannelRow[]; campaigns: CampaignRow[]; content: ContentRow[];
  live: LiveEvent[];
  generatedAt: string;
};

const LEADS = ["Demo Request", "Contact Inquiry"];
/** Sum of `amount` for these kinds, or null when nothing of the kind was recorded ("—", not 0). */
const sum = (rows: Row[], ...kinds: string[]) => {
  const m = rows.filter((r) => kinds.includes(r.kind));
  return m.length ? m.reduce((a, r) => a + r.amount, 0) : null;
};
const revenueOf = (rows: Row[]) => {
  const m = rows.filter((r) => r.kind === "Purchase" && r.value !== null);
  return m.length ? m.reduce((a, r) => a + (r.value ?? 0), 0) : null;
};

/** utm_source / utm_campaign of a tracked link's destination. */
export function utm(destination: string) {
  try {
    const q = new URL(destination).searchParams;
    return { source: q.get("utm_source") || "direct", campaign: q.get("utm_campaign") || null };
  } catch { return { source: "direct", campaign: null }; }
}
export const SOURCE_LABEL: Record<string, string> = { linkedin: "LinkedIn", x: "X", twitter: "X", newsletter: "Newsletter", direct: "No utm_source" };

/** Weekly buckets (7 days each) ending on `toDay`, oldest first. */
export function weekBuckets(toDay: string, days: number) {
  const n = Math.max(1, Math.ceil(days / 7));
  const end = Date.UTC(+toDay.slice(0, 4), +toDay.slice(5, 7) - 1, +toDay.slice(8, 10));
  return Array.from({ length: n }, (_, i) => new Date(end - (n - 1 - i) * 7 * 864e5 - 6 * 864e5).toISOString().slice(0, 10));
}
export function bucketOf(day: string, starts: string[]) {
  for (let i = starts.length - 1; i >= 0; i--) if (day >= starts[i]) return i;
  return -1;
}

/**
 * `rows` and `posts` should cover two periods (this one and the one before, for the comparison).
 * `dayOf` turns a time into the user's local "YYYY-MM-DD".
 */
export function buildReport(input: {
  rows: Row[]; links: LinkRow[]; posts: { at: Date }[]; days: number; now: number;
  dayOf: (d: Date) => string; profile: { website: string } | null;
}): Report {
  const { rows: all, links, posts, days, now, dayOf } = input;
  const rows = periodRows(all, now, days);
  const current = stats(rows, periodRows(posts, now, days).length);
  const previous = stats(periodRows(all, now - days * 864e5, days), periodRows(posts, now - days * 864e5, days).length);
  const linkOf = new Map(links.map((l) => [l.id, l]));
  const bySource = new Map<string, Row[]>(), byCampaign = new Map<string, Row[]>(), byLink = new Map<string, Row[]>();
  const tags = new Map(links.map(l => [l.id, utm(l.destination)]));
  for (const [id, {source, campaign}] of tags) {
    bySource.set(source, []);
    if (campaign) byCampaign.set(campaign, []);
    byLink.set(id, []);
  }
  for (const row of rows) {
    const tag = tags.get(row.linkId);
    if (!tag) continue;
    byLink.get(row.linkId)!.push(row);
    bySource.get(tag.source)!.push(row);
    if (tag.campaign) byCampaign.get(tag.campaign)!.push(row);
  }
  const channels: ChannelRow[] = Array.from(bySource, ([source, m]) => {
    return { source, visitors: stats(m, 0)["Website Visitors"], leads: sum(m, ...LEADS), signups: sum(m, "Signup"), purchases: sum(m, "Purchase"), revenue: revenueOf(m) };
  });

  const campaigns: CampaignRow[] = Array.from(byCampaign, ([campaign, m]) => {
    return { campaign, clicks: sum(m, "Click") ?? 0, visitors: stats(m, 0)["Website Visitors"], signups: sum(m, "Signup"), purchases: sum(m, "Purchase"), revenue: revenueOf(m) };
  }).sort((a, b) => (b.signups ?? 0) - (a.signups ?? 0) || b.clicks - a.clicks);

  const content: ContentRow[] = links.map((l) => {
    const m = byLink.get(l.id)!;
    return {
      id: l.id, draftId: l.draftId, title: l.title, campaign: tags.get(l.id)!.campaign, attached: !!l.draftId,
      source: tags.get(l.id)!.source, leads: sum(m, ...LEADS),
      revenue: m.some(r => r.kind === "Purchase" && r.value === null) ? null : revenueOf(m),
      impressions: sum(m, "Impressions"), clicks: sum(m, "Click") ?? 0, visitors: stats(m, 0)["Website Visitors"],
      signups: sum(m, "Signup"), purchases: sum(m, "Purchase"),
    };
  });

  const toDay = dayOf(new Date(now));
  const starts = weekBuckets(toDay, days);
  // The rolling window can include a partial first calendar day.
  const from = dayOf(new Date(now - days * 864e5));
  starts[0] = from;
  const weeks = starts.map((label) => ({ label, server: 0, manual: 0 }));
  for (const r of rows) {
    if (r.kind !== "Signup") continue;
    const i = bucketOf(dayOf(r.at), starts);
    weeks[Math.max(0, i)][r.visitor ? "server" : "manual"] += r.amount;
  }

  const live = [...rows].sort((a, b) => +b.at - +a.at).slice(0, 12).map((r): LiveEvent => ({
    id: r.id, kind: r.kind, title: linkOf.get(r.linkId)?.title ?? "Deleted link", amount: r.amount, value: r.value,
    server: r.kind === "Click" || !!r.visitor, at: r.at.toISOString(),
  }));

  return {
    range: { days, from, to: toDay },
    profile: input.profile, current, previous,
    revenue: revenueOf(rows), purchases: sum(rows, "Purchase"), serverEvents: rows.filter((r) => r.visitor).length,
    funnel: { impressions: current["Total Impressions"], clicks: current["Link Clicks"], visitors: current["Website Visitors"], signups: current.Signups, customers: current.Customers },
    weeks, channels, campaigns, content, live, generatedAt: new Date(now).toISOString(),
  };
}

// ---------- formatting (page) ----------

export const pct = (n: number | null, d: number | null) => (n !== null && d ? (n / d) * 100 : null);
export const fmtPct = (p: number | null, digits = 1) => (p === null ? "—" : `${p.toFixed(digits)}%`);
export const fmtInt = (n: number | null) => (n === null ? "—" : n.toLocaleString("en-US"));
export const fmtMoney = (cents: number | null) =>
  cents === null ? "—" : (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0 });
/** Change against the previous period, e.g. "+12%" / "new" / null when there is nothing to compare. */
export function delta(now: number | null, before: number | null) {
  if (now === null || before === null) return null;
  if (before === 0) return now === 0 ? "±0" : "new";
  const d = Math.round(((now - before) / before) * 100);
  return `${d > 0 ? "+" : d < 0 ? "−" : "±"}${Math.abs(d)}%`;
}
/** Funnel bar width on a log scale, so small steps stay visible: 100% for the top step, at least 6%. */
export function logWidth(n: number, top: number) {
  if (n <= 0 || top <= 0) return 0;
  if (top <= 1) return 100;
  return Math.max(6, Math.min(100, (Math.log10(n + 1) / Math.log10(top + 1)) * 100));
}
