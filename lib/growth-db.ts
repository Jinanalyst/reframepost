import { db, schema } from "./db";
import { and, eq, isNull, gte, desc } from "drizzle-orm";
import { createHmac } from "node:crypto";
import { unpackDestination } from "./growth";
import { SITE } from "./site";
export const {
  growthProfiles: profiles,
  growthEvents: facts,
  growthLinks: links,
  growthReports: reports,
  drafts,
} = schema;
export const profileOf = async (id: string) =>
  (await db.select().from(profiles).where(eq(profiles.userId, id)).limit(1))[0];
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

export async function attachLinks(tx: Parameters<Parameters<typeof db.transaction>[0]>[0],userId:string,draftId:string,text:string){
  for(const match of text.matchAll(/\/r\/([0-9a-f-]{36})/g)){
    if(text.includes(tracking(match[1]))) await tx.update(links).set({draftId})
      .where(and(eq(links.userId,userId),eq(links.id,match[1]),isNull(links.draftId)));
  }
}

export async function savedDestinations(userId: string) {
  const rows = await db.select({ target: links.destination }).from(links)
    .where(eq(links.userId, userId)).orderBy(desc(links.created));
  return [...new Set(rows.map(({ target }) => unpackDestination(target).url))];
}
