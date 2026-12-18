// Live Analytics & conversions: reads growth_links / growth_events (the same rows Today and Results report on).
import { and, desc, eq, gte } from "drizzle-orm";
import { db } from "@/lib/db";
import { drafts, facts, links, profileOf } from "@/lib/growth-db";
import { utcToLocal } from "@/lib/publish";
import { buildReport, type Report } from "./core";

export class AnalyticsError extends Error { constructor(message: string, public status = 400) { super(message); } }

export async function report(userId: string, tz: string, days: number): Promise<Report> {
  const since = new Date(Date.now() - days * 2 * 864e5); // this period and the one before it
  const [rows, urls, posts, profile] = await Promise.all([
    db.select().from(facts).where(and(eq(facts.userId, userId), gte(facts.at, since))),
    db.select().from(links).where(eq(links.userId, userId)).orderBy(desc(links.created)),
    db.select({ at: drafts.postedAt }).from(drafts).where(and(eq(drafts.userId, userId), eq(drafts.status, "posted"), gte(drafts.postedAt, since))),
    profileOf(userId),
  ]);
  return buildReport({
    rows, links: urls, posts: posts.filter((p): p is { at: Date } => !!p.at), days, now: Date.now(),
    dayOf: (d) => utcToLocal(d, tz).slice(0, 10),
    profile: profile ? { website: profile.profile["Website URL"] } : null,
  });
}

/** Manual entry from LinkedIn's post analytics: adds `amount` impressions to the link (like Record events on Results). */
export async function addImpressions(userId: string, linkId: string, amount: number) {
  const [link] = await db.select({ id: links.id }).from(links).where(and(eq(links.userId, userId), eq(links.id, linkId))).limit(1);
  if (!link) throw new AnalyticsError("Unknown link.", 404);
  if (!Number.isInteger(amount) || amount < 0 || amount > 100_000_000) throw new AnalyticsError("Enter a whole number.");
  const id = crypto.randomUUID();
  await db.insert(facts).values({ id, userId, linkId, kind: "Impressions", amount, at: new Date() });
  return { id };
}

/** Undo for a manual entry (only entries without a visitor, i.e. typed in by the user). */
export async function undoManual(userId: string, id: string) {
  const [row] = await db.select().from(facts).where(and(eq(facts.userId, userId), eq(facts.id, id))).limit(1);
  if (!row || row.visitor || row.kind === "Click") throw new AnalyticsError("Only entries you added by hand can be undone.", 409);
  await db.delete(facts).where(and(eq(facts.userId, userId), eq(facts.id, id)));
}
