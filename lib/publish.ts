import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { ImageUploadError, LinkedInError, postToLinkedIn } from "@/lib/linkedin";
import { loadImages } from "@/lib/images";
import { DEFAULT_SLOTS, nextSlots, zonedToUtc, type Slots } from "@/lib/slots";

const { scheduledPosts: sp, drafts } = schema;
const MAX_ATTEMPTS = 4; // first try + 3 retries
const BACKOFF_MIN = [2, 10, 30]; // minutes before retry 1, 2, 3
const STUCK_MIN = 10;

/** UTC "YYYY-MM-DD HH:MM:SS" for raw SQL against DATETIME columns. */
export const sqlUtc = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");

export const postText = (d: { hook: string | null; body: string | null; finalText: string | null }) =>
  d.hook ? (d.body ? `${d.hook}\n\n${d.body}` : d.hook) : d.finalText ?? "";

export const NOT_APPROVED = "Not approved yet. Approve it to schedule.";
/** Approved = the user clicked Approve and hasn't changed the post since (an edit clears approved_at). */
export const isApproved = (d: { approvedAt: Date | null; status: string }) => d.approvedAt !== null && d.status === "scheduled";

/** Claims due rows atomically: a single UPDATE flips pending→processing with a unique token, so overlapping runs never get the same row. */
async function claim(where: ReturnType<typeof sql>, limit: number) {
  const token = randomUUID(), now = new Date();
  await db.execute(sql`UPDATE scheduled_posts SET status = 'processing', claim_token = ${token}, locked_at = ${sqlUtc(now)}
    WHERE status = 'pending' AND ${where} ORDER BY scheduled_at LIMIT ${sql.raw(String(Math.max(1, Math.floor(limit))))}`);
  return db.select().from(sp).where(eq(sp.claimToken, token));
}

/**
 * Posts one claimed row: Post now, Schedule (cron) and Retry all come through here.
 * `interactive`: a person is waiting (Post now / Retry), so an image failure stops at "failed" and they choose
 * Retry or Post without image. From the cron, an image failure is retried with backoff like any other error.
 */
async function postRow(row: typeof sp.$inferSelect, interactive = false) {
  const d = (await db.select().from(drafts).where(eq(drafts.id, row.draftId)).limit(1))[0];
  const attempts = row.attempts + 1;
  const mine = and(eq(sp.id, row.id), eq(sp.claimToken, row.claimToken!));
  // Last check before anything reaches LinkedIn: no approval, no post. The row goes back to draft untouched.
  if (d && !isApproved(d)) {
    await db.update(sp).set({ status: "draft", claimToken: null, nextAttemptAt: null, lastError: NOT_APPROVED }).where(mine);
    await db.update(drafts).set({ status: "draft" }).where(eq(drafts.id, d.id));
    return "unapproved" as const;
  }
  try {
    if (!d) throw new LinkedInError("Draft was deleted.", false, true);
    const urn = await postToLinkedIn(row.userId, postText(d), await loadImages(d.id));
    const now = new Date();
    await db.update(sp).set({ status: "posted", attempts, postedAt: now, linkedinPostUrn: urn, lastError: null, claimToken: null }).where(mine);
    await db.update(drafts).set({ status: "posted", postedAt: now, linkedinPostUrn: urn }).where(eq(drafts.id, d.id));
    return "posted" as const;
  } catch (e) {
    const msg = (e instanceof Error ? e.message : "Unknown error").slice(0, 490);
    const fatal = (e instanceof LinkedInError && e.fatal) || (interactive && e instanceof ImageUploadError);
    if (fatal || attempts >= MAX_ATTEMPTS) {
      await db.update(sp).set({ status: "failed", attempts, lastError: msg, claimToken: null, nextAttemptAt: null }).where(mine);
      if (d) await db.update(drafts).set({ status: "failed" }).where(eq(drafts.id, d.id));
      return "failed" as const;
    }
    const next = new Date(Date.now() + BACKOFF_MIN[attempts - 1] * 60e3);
    await db.update(sp).set({ status: "pending", attempts, lastError: msg, claimToken: null, nextAttemptAt: next }).where(mine);
    return "retry" as const;
  }
}

/** One worker tick: recover stuck rows, then post everything due. */
export async function runDue(limit = 10) {
  const now = sqlUtc(new Date());
  // A row left in 'processing' (process killed mid-post) may or may not have reached LinkedIn: never resend blindly.
  await db.execute(sql`UPDATE scheduled_posts SET status = 'failed', claim_token = NULL,
    last_error = 'Interrupted while posting. Check LinkedIn before retrying.'
    WHERE status = 'processing' AND locked_at < ${sqlUtc(new Date(Date.now() - STUCK_MIN * 60e3))}`);
  // Anything queued without a current approval goes back to draft instead of waiting to be claimed.
  await db.execute(sql`UPDATE scheduled_posts SET status = 'draft', next_attempt_at = NULL, last_error = ${NOT_APPROVED}
    WHERE status = 'pending' AND NOT EXISTS (SELECT 1 FROM drafts d WHERE d.id = scheduled_posts.draft_id
      AND d.approved_at IS NOT NULL AND d.status = 'scheduled')`);
  const rows = await claim(sql`COALESCE(next_attempt_at, scheduled_at) <= ${now}`, limit);
  const out = { claimed: rows.length, posted: 0, failed: 0, retry: 0, unapproved: 0 };
  for (const r of rows) out[await postRow(r)]++;
  return out;
}

/** Post one row right now ("Approve & post now", Retry) through the same lock and the same approval check. */
export async function runOne(id: string) {
  const [row] = await claim(sql`id = ${id}`, 1);
  if (!row) return null;
  const result = await postRow(row, true);
  return { result, row: (await db.select().from(sp).where(eq(sp.id, id)).limit(1))[0] };
}

// ---------- scheduling helpers ----------

/** First default slot after `from` that the user doesn't already have a pending post in. */
export async function nextFreeSlot(userId: string, slots: Slots | null, tz: string, from = new Date()) {
  const taken = new Set((await db.select({ at: sp.scheduledAt }).from(sp)
    .where(and(eq(sp.userId, userId), inArray(sp.status, ["pending", "processing"])))).map((r) => Math.floor(r.at.getTime() / 60e3)));
  return nextSlots(slots ?? DEFAULT_SLOTS, tz, 60, from).find((d) => !taken.has(Math.floor(d.getTime() / 60e3))) ?? null;
}

/** "YYYY-MM-DDTHH:MM" wall-clock in tz → UTC Date. */
export function localToUtc(local: string, tz: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  return zonedToUtc(y, mo, d, h, mi, tz);
}
/** UTC Date → "YYYY-MM-DDTHH:MM" in tz (for <input type="datetime-local">). */
export function utcToLocal(date: Date, tz: string) {
  const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(date)) p[x.type] = x.value;
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export async function listForUser(userId: string, statuses: string[]) {
  return db.select({ post: sp, draft: drafts }).from(sp).innerJoin(drafts, eq(drafts.id, sp.draftId))
    .where(and(eq(sp.userId, userId), inArray(sp.status, statuses))).orderBy(asc(sp.scheduledAt));
}
