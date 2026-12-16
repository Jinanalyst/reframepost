// Publishing Calendar: database side. Publishing itself stays in lib/publish.ts (the cron worker); this file
// lists calendar entries and makes the user's changes: schedule, reschedule, cancel, record a manual result.
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { deleteImages, imageCounts } from "@/lib/images";
import { linkedinStatus } from "@/lib/linkedin";
import { localToUtc, logEvent, postText, utcToLocal } from "@/lib/publish";
import { fmtTime } from "@/lib/slots";
import { actionsFor, addDays, cleanPostUrl, displayStatus, type DisplayStatus, type PublishMode } from "./core";

const { scheduledPosts: sp, drafts, publishEvents } = schema;
type Row = { post: typeof sp.$inferSelect; draft: typeof drafts.$inferSelect };

export class CalendarError extends Error {
  constructor(message: string, public status = 400, public extra: Record<string, unknown> = {}) { super(message); }
}

export type Entry = {
  id: string; draftId: string; text: string; status: DisplayStatus; raw: string; mode: PublishMode; channel: string;
  day: string; time: string; local: string; at: string; postedAt: string | null; postUrl: string | null;
  lastError: string | null; attempts: number; images: number; actions: ReturnType<typeof actionsFor>;
};

const dayOf = (d: Date, tz: string) => utcToLocal(d, tz).slice(0, 10);

async function toEntries(rows: Row[], tz: string): Promise<Entry[]> {
  const imgs = await imageCounts(rows.map((r) => r.draft.id));
  const now = new Date();
  return rows.map(({ post, draft }) => {
    // Published entries sit on the day they actually went out; everything else on its scheduled day.
    const shown = post.status === "posted" && post.postedAt ? post.postedAt : post.scheduledAt;
    return {
      id: post.id, draftId: draft.id, text: postText(draft), status: displayStatus(post, now), raw: post.status,
      mode: post.mode === "manual" ? "manual" : "auto", channel: post.channel,
      day: dayOf(shown, tz), time: fmtTime(shown, tz), local: utcToLocal(post.scheduledAt, tz), at: post.scheduledAt.toISOString(),
      postedAt: post.postedAt?.toISOString() ?? null,
      postUrl: post.postUrl ?? (post.linkedinPostUrn ? `https://www.linkedin.com/feed/update/${post.linkedinPostUrn}` : null),
      lastError: post.lastError, attempts: post.attempts, images: imgs.get(draft.id) ?? 0, actions: actionsFor(post),
    };
  });
}

const base = () => db.select({ post: sp, draft: drafts }).from(sp).innerJoin(drafts, eq(drafts.id, sp.draftId));

/** Entries whose scheduled (or, once published, actual) time falls in [from, to], both "YYYY-MM-DD" in tz, inclusive. */
export async function listRange(userId: string, tz: string, from: string, to: string) {
  const start = localToUtc(`${from}T00:00`, tz), end = localToUtc(`${addDays(to, 1)}T00:00`, tz);
  if (!start || !end || end <= start || end.getTime() - start.getTime() > 50 * 86400e3) throw new CalendarError("Invalid date range.");
  const inRange = (c: typeof sp.scheduledAt | typeof sp.postedAt) => and(gte(c, start), lt(c, end));
  const rows = await base().where(and(eq(sp.userId, userId), or(
    and(eq(sp.status, "posted"), inRange(sp.postedAt)),
    and(sql`${sp.status} <> 'posted'`, inRange(sp.scheduledAt)),
    and(eq(sp.status, "posted"), isNull(sp.postedAt), inRange(sp.scheduledAt)),
  ))).orderBy(asc(sp.scheduledAt)).limit(500);
  return toEntries(rows, tz);
}

/** Everything still to happen, plus anything needing the user: awaiting approval, scheduled, publishing, manual due, failed. */
export async function listUpcoming(userId: string, tz: string) {
  const rows = await base().where(and(eq(sp.userId, userId), inArray(sp.status, ["draft", "pending", "processing", "failed"])))
    .orderBy(asc(sp.scheduledAt)).limit(300);
  // Failed posts only while recent (14 days): older ones stay in the calendar views.
  const cutoff = Date.now() - 14 * 86400e3;
  return toEntries(rows.filter((r) => r.post.status !== "failed" || r.post.scheduledAt.getTime() > cutoff), tz);
}

export type Pickable = { draftId: string; text: string; status: "draft" | "awaiting_approval" | "cancelled"; postId: string | null; images: number; created: string };

/** Content the scheduling steps can pick: drafts not on the calendar, awaiting approval, or cancelled. */
export async function listPickable(userId: string, tz: string): Promise<Pickable[]> {
  const rows = await db.select({ draft: drafts, post: sp }).from(drafts).leftJoin(sp, eq(sp.draftId, drafts.id))
    .where(and(eq(drafts.userId, userId), or(isNull(sp.id), inArray(sp.status, ["draft", "cancelled"]))))
    .orderBy(desc(drafts.createdAt)).limit(100);
  const imgs = await imageCounts(rows.map((r) => r.draft.id));
  return rows.map(({ draft, post }): Pickable => ({
    draftId: draft.id, text: postText(draft), postId: post?.id ?? null, images: imgs.get(draft.id) ?? 0,
    status: !post ? "draft" : post.status === "cancelled" ? "cancelled" : "awaiting_approval",
    created: utcToLocal(draft.createdAt, tz).replace("T", " "),
  })).filter((p) => p.text.trim());
}

export async function getDetail(userId: string, tz: string, id: string) {
  const rows = await base().where(and(eq(sp.id, id), eq(sp.userId, userId))).limit(1);
  if (!rows[0]) throw new CalendarError("Not found.", 404);
  const [entry] = await toEntries(rows, tz);
  const events = await db.select().from(publishEvents).where(and(eq(publishEvents.scheduledPostId, id), eq(publishEvents.userId, userId)))
    .orderBy(desc(publishEvents.createdAt)).limit(50);
  return {
    entry,
    events: events.map((e) => ({ event: e.event, attempt: e.attempt, message: e.message, when: utcToLocal(e.createdAt, tz).replace("T", " ") })),
  };
}

/** Checks a wall-clock time in tz, and for automatic publishing that LinkedIn is connected until then. */
async function checkWhen(userId: string, tz: string, local: string, mode: PublishMode) {
  const at = localToUtc(local, tz);
  if (!at) throw new CalendarError("Pick a valid date and time.");
  if (at.getTime() < Date.now() + 60e3) throw new CalendarError("Pick a time at least a minute from now.");
  if (at.getTime() > Date.now() + 365 * 86400e3) throw new CalendarError("Pick a time within the next year.");
  if (mode === "auto") {
    const li = await linkedinStatus(userId);
    if (!li.connected) throw new CalendarError("Connect LinkedIn first, or choose manual publishing.", 409, { reconnect: true });
    if (li.expired || (li.expiresAt && li.expiresAt <= at))
      throw new CalendarError("Your LinkedIn connection expires before then. Reconnect LinkedIn, or choose manual publishing.", 409, { reconnect: true });
  }
  return at;
}

const affected = (r: unknown) => ((r as [{ affectedRows?: number }])[0]?.affectedRows ?? 0);
class Gone extends Error {}

/**
 * The "Confirm schedule" click: approves this exact draft and puts it on the calendar. The only path that sets approval here.
 * A draft has at most one calendar row (unique draft_id), so a double click can't schedule it twice.
 */
export async function schedule(userId: string, tz: string, draftId: string, mode: PublishMode, local: string, reviewedText?: string) {
  const d = (await db.select().from(drafts).where(and(eq(drafts.id, draftId), eq(drafts.userId, userId))).limit(1))[0];
  if (!d || !postText(d).trim()) throw new CalendarError("Draft not found.", 404);
  const at = await checkWhen(userId, tz, local, mode);
  const existing = (await db.select().from(sp).where(eq(sp.draftId, draftId)).limit(1))[0];
  if (existing && !["draft", "cancelled"].includes(existing.status))
    throw new CalendarError("This draft is already on the calendar.", 409, { id: existing.id });
  const id = existing?.id ?? randomUUID();
  try {
    await db.transaction(async (tx) => {
      if (existing) {
        const r = await tx.update(sp).set({
          status: "pending", mode, scheduledAt: at, attempts: 0, nextAttemptAt: null, lastError: null, claimToken: null, cancelledAt: null,
        }).where(and(eq(sp.id, existing.id), eq(sp.userId, userId), inArray(sp.status, ["draft", "cancelled"])));
        if (!affected(r)) throw new Gone();
      } else {
        await tx.insert(sp).values({ id, draftId, userId, channel: "linkedin", mode, scheduledAt: at });
      }
      if (reviewedText !== undefined) {
        const [current] = await tx.select().from(drafts).where(and(eq(drafts.id, draftId), eq(drafts.userId, userId))).for("update");
        if (!current || postText(current).trim() !== reviewedText) throw new Gone();
      }
      await tx.update(drafts).set({ status: "scheduled", approvedAt: new Date() }).where(and(eq(drafts.id, draftId), eq(drafts.userId, userId)));
    });
  } catch (e) {
    if (e instanceof Gone) throw new CalendarError("This draft changed while you were scheduling it. Reload and try again.", 409);
    if ((e as { code?: string })?.code === "ER_DUP_ENTRY") throw new CalendarError("This draft is already on the calendar.", 409);
    throw e;
  }
  await logEvent({ id, userId }, "scheduled", null, `${mode === "manual" ? "Manual publishing" : "LinkedIn (automatic)"} for ${local.replace("T", " ")} ${tz}`);
  return { id, scheduledAt: at.toISOString() };
}

async function own(userId: string, id: string) {
  const row = (await db.select().from(sp).where(and(eq(sp.id, id), eq(sp.userId, userId))).limit(1))[0];
  if (!row) throw new CalendarError("Not found.", 404);
  return row;
}
const busy = (status: string) => new CalendarError(
  status === "processing" ? "This post is being published right now." : status === "posted" ? "Already published." : status === "cancelled" ? "This post was cancelled." : "This post can't be changed now.", 409);

/** New time for a scheduled or failed post. Content is unchanged, so its approval stands; a failed post goes back in the queue. */
export async function reschedule(userId: string, tz: string, id: string, local: string) {
  const row = await own(userId, id);
  if (!actionsFor(row).reschedule) throw busy(row.status);
  const mode: PublishMode = row.mode === "manual" ? "manual" : "auto";
  const at = await checkWhen(userId, tz, local, mode);
  const d = (await db.select().from(drafts).where(eq(drafts.id, row.draftId)).limit(1))[0];
  if (!d?.approvedAt) throw new CalendarError("This post needs your approval again. Use Review & schedule.", 409);
  try {
    await db.transaction(async (tx) => {
      // Only rows still pending/failed are touched, so a row the worker just claimed is never changed.
      if (!affected(await tx.update(sp).set({ status: "pending", scheduledAt: at, attempts: 0, nextAttemptAt: null, lastError: null })
        .where(and(eq(sp.id, id), eq(sp.userId, userId), inArray(sp.status, ["pending", "failed"]))))) throw new Gone();
      await tx.update(drafts).set({ status: "scheduled" }).where(and(eq(drafts.id, row.draftId), eq(drafts.userId, userId)));
    });
  } catch (e) { if (e instanceof Gone) throw busy("processing"); throw e; }
  await logEvent(row, "rescheduled", null, `Moved to ${local.replace("T", " ")} ${tz}`);
  return { scheduledAt: at.toISOString() };
}

/** Cancel: the row stays on the calendar as Cancelled; the draft goes back to unapproved and its image files are deleted. */
export async function cancel(userId: string, id: string) {
  const row = await own(userId, id);
  if (!actionsFor(row).cancel) throw busy(row.status);
  const res = await db.update(sp).set({ status: "cancelled", cancelledAt: new Date(), claimToken: null, nextAttemptAt: null })
    .where(and(eq(sp.id, id), eq(sp.userId, userId), inArray(sp.status, ["draft", "pending", "failed"])));
  if (!affected(res)) throw busy("processing");
  await db.update(drafts).set({ status: "draft", approvedAt: null }).where(and(eq(drafts.id, row.draftId), eq(drafts.userId, userId)));
  await deleteImages(row.draftId, userId);
  await logEvent(row, "cancelled");
}

/** Records a post the user published themselves (manual publishing, or a failed post that went out anyway). */
export async function markPublished(userId: string, id: string, rawUrl: string | undefined) {
  const row = await own(userId, id);
  if (!actionsFor(row).markPublished) throw busy(row.status);
  const url = rawUrl?.trim() ? cleanPostUrl(rawUrl) : null;
  if (rawUrl?.trim() && !url) throw new CalendarError("That link doesn't look right. Paste the full https:// link to the post.");
  const now = new Date();
  const res = await db.update(sp).set({ status: "posted", postedAt: now, postUrl: url, lastError: null, claimToken: null, nextAttemptAt: null })
    .where(and(eq(sp.id, id), eq(sp.userId, userId), inArray(sp.status, ["pending", "failed"])));
  if (!affected(res)) throw busy("processing");
  await db.update(drafts).set({ status: "posted", postedAt: now }).where(and(eq(drafts.id, row.draftId), eq(drafts.userId, userId)));
  await logEvent(row, "manual_posted", null, url ?? "Recorded as published (no link given)");
}
