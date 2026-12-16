import { db, schema } from "./db";
import { and, eq, gte, desc } from "drizzle-orm";
import { createHmac } from "node:crypto";
import { SITE } from "./site";
export const {
  marketerProfiles: profiles,
  growthEvents: facts,
  growthLinks: links,
  growthReports: reports,
  drafts,
} = schema;
export async function profileOf(id: string) {
  const [p] = await db.select().from(profiles).where(eq(profiles.userId, id)).limit(1);
  if (!p) return;
  // Compatibility shape for weekly templates and the original rewrite API.
  const profile: import("./growth").Profile = {
    "Business Name": p.businessName, "Website URL": p.website,
    Industry: p.industry || "your industry", "Product Description": p.description,
    "Target Audience": p.audience, "Customer Pain Points": p.painPoints || p.description,
    "Main Competitors": p.competitors, "Main Business Goal": p.goals,
    "Call to Action": p.callToAction || "Ask a question",
    "Weekly Posting Frequency": p.weeklyFrequency || "3",
  };
  return { profile };
}
export const tracking = (id: string) =>
  (process.env.NEXT_PUBLIC_SITE_URL || SITE).replace(/\/$/, "") + "/r/" + id;
export function digest(...parts: string[]) {
  const key = process.env.GROWTH_SECRET || process.env.AUTH_SECRET;
  if (!key) throw Error("Set GROWTH_SECRET");
  return createHmac("sha256", key).update(JSON.stringify(parts)).digest("hex");
}
export const token = (link: string) => digest("ingest", link);
export async function records(id: string, days: number) {
  const since = new Date(Date.now() - days * 2 * 864e5);
  const [posts, events, urls] = await Promise.all([
    db
      .select({
        id: drafts.id,
        title: drafts.hook,
        source: drafts.sourceText,
        format: drafts.format,
        posted: drafts.postedAt,
      })
      .from(drafts)
      .where(
        and(
          eq(drafts.userId, id),
          eq(drafts.status, "posted"),
          gte(drafts.postedAt, since),
        ),
      ),
    db
      .select()
      .from(facts)
      .where(and(eq(facts.userId, id), gte(facts.at, since))),
    db
      .select()
      .from(links)
      .where(eq(links.userId, id))
      .orderBy(desc(links.created)),
  ]);
  return { posts: posts.map((p) => ({ ...p, at: p.posted! })), events, urls };
}
