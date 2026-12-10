import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { checkImageBytes, fetchXPhoto, ImageInputError, MAX_ALT, MAX_IMAGES, type ImageMime } from "@/lib/image-check";
import { getTweet } from "@/lib/x";

const { postImages } = schema;
export const KEEP_DAYS_AFTER_POST = 7;

export type ImageRef =
  | { source: "upload"; file: number; alt?: string } // index of a file in the same multipart request
  | { source: "x"; key: string; alt?: string }; // media_key of a photo on the tweet being reframed
export type PreparedImage = { data: Buffer; mime: ImageMime; alt: string };

/**
 * Turns the client's image list into checked bytes, in order. Uploads: real type sniffed, ≤ 5 MB.
 * X photos: the URL is looked up in our DB for this user's tweet (never taken from the request) and must be on pbs.twimg.com.
 */
export async function prepareImages(userId: string, tweetId: string | undefined, refs: ImageRef[], files: File[]): Promise<PreparedImage[]> {
  if (refs.length > MAX_IMAGES) throw new ImageInputError(`Max ${MAX_IMAGES} images per post.`);
  const tweet = refs.some((r) => r.source === "x") && tweetId ? await getTweet(userId, tweetId) : null;
  const used = new Set<number>();
  return Promise.all(refs.map(async (r, i) => {
    const alt = (r.alt ?? "").trim().slice(0, MAX_ALT);
    if (r.source === "upload") {
      const f = files[r.file];
      if (!f || used.has(r.file)) throw new ImageInputError(`Image ${i + 1} is missing. Add it again.`);
      used.add(r.file);
      const data = Buffer.from(await f.arrayBuffer());
      return { data, mime: checkImageBytes(data, `Image ${i + 1}`), alt };
    }
    const photo = tweet?.media?.find((m) => m.key === r.key);
    if (!photo) throw new ImageInputError(`Image ${i + 1} isn't on this tweet anymore. Remove it and try again.`);
    return { ...(await fetchXPhoto(photo.url)), alt };
  }));
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export async function saveImages(tx: Tx, draftId: string, userId: string, imgs: PreparedImage[]) {
  for (const [position, im] of imgs.entries()) {
    // One row per insert keeps each packet ≤ ~5 MB (MySQL max_allowed_packet).
    await tx.insert(postImages).values({ id: randomUUID(), draftId, userId, position, mime: im.mime, altText: im.alt, bytes: im.data.length, data: im.data });
  }
}

export const loadImages = (draftId: string) =>
  db.select({ data: postImages.data, mime: postImages.mime, alt: postImages.altText }).from(postImages)
    .where(eq(postImages.draftId, draftId)).orderBy(asc(postImages.position));

export async function imageCounts(draftIds: string[]) {
  if (!draftIds.length) return new Map<string, number>();
  const rows = await db.select({ draftId: postImages.draftId, n: sql<number>`COUNT(*)` }).from(postImages)
    .where(sql`${postImages.draftId} IN (${sql.join(draftIds.map((d) => sql`${d}`), sql`, `)})`).groupBy(postImages.draftId);
  return new Map(rows.map((r) => [r.draftId, Number(r.n)]));
}

export const deleteImages = (draftId: string, userId: string) =>
  db.delete(postImages).where(and(eq(postImages.draftId, draftId), eq(postImages.userId, userId)));

/** Cron: drop files 7 days after posting, and any left without a scheduled post (e.g. a crash mid-insert). */
export async function cleanupImages() {
  const [posted] = await db.execute(sql`DELETE pi FROM post_images pi JOIN scheduled_posts s ON s.draft_id = pi.draft_id
    WHERE s.status = 'posted' AND s.posted_at < UTC_TIMESTAMP() - INTERVAL ${sql.raw(String(KEEP_DAYS_AFTER_POST))} DAY`);
  const [orphans] = await db.execute(sql`DELETE pi FROM post_images pi LEFT JOIN scheduled_posts s ON s.draft_id = pi.draft_id
    WHERE s.id IS NULL AND pi.created_at < UTC_TIMESTAMP() - INTERVAL 1 DAY`);
  const n = (r: unknown) => (r as { affectedRows?: number }).affectedRows ?? 0;
  return { posted: n(posted), orphans: n(orphans) };
}
