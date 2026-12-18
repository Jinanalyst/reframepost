// Content Studio: the review queue. Approving goes through the calendar's schedule(), the only path that sets approval.
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { splitPlain } from "@/lib/ai/rewrite";
import { CalendarError, listPickable, listRange, listUpcoming, reschedule, schedule, type Entry } from "@/lib/calendar/server";
import { dayLabel, weekDays, type DisplayStatus, type PublishMode } from "@/lib/calendar/core";
import { nextFreeSlot, postText, utcToLocal } from "@/lib/publish";
import { linkedinStatus } from "@/lib/linkedin";
import { tracking, attachLinks, links as tl } from "@/lib/growth-db";
import { utm } from "@/lib/analytics/core";

const { scheduledPosts: sp, drafts, tweets, publishEvents, postImages } = schema;

export type StudioItem = {
  draftId: string; postId: string | null; status: DisplayStatus; text: string; source: string; format: string | null;
  local: string | null; when: string | null; mode: PublishMode; error: string | null; images: number; postUrl: string | null;
  links: { id: string; url: string; destination: string; campaign: string | null }[];
};
export type DayCell = { day: string; status: DisplayStatus | "empty"; count: number };
export type StudioData = {
  items: StudioItem[]; week: DayCell[]; today: string; nextSlotLocal: string | null;
  linkedin: { connected: boolean; expired: boolean; name: string | null }; generatedAt: string;
};

// Most urgent first: what the day cell shows when it has several posts.
const RANK: (DisplayStatus | "empty")[] = ["failed", "manual_due", "awaiting_approval", "publishing", "scheduled", "published", "cancelled", "draft", "empty"];
const ORDER: DisplayStatus[] = ["awaiting_approval", "failed", "manual_due", "draft", "scheduled", "publishing"];

export async function studioData(userId: string, tz: string, slots: Parameters<typeof nextFreeSlot>[1]): Promise<StudioData> {
  const today = utcToLocal(new Date(), tz).slice(0, 10);
  const days = weekDays(today);
  const [upcoming, pickable, week, next, li] = await Promise.all([
    listUpcoming(userId, tz), listPickable(userId, tz), listRange(userId, tz, days[0], days[6]), nextFreeSlot(userId, slots, tz), linkedinStatus(userId),
  ]);
  const fromCal: Entry[] = upcoming.filter((e) => e.status !== "cancelled");
  const loose = pickable.filter((p) => p.status !== "awaiting_approval"); // awaiting approval ones are already in `upcoming`
  const ids = [...new Set([...fromCal.map((e) => e.draftId), ...loose.map((p) => p.draftId)])];
  const [ds, links] = ids.length
    ? await Promise.all([
      db.select({ id: drafts.id, sourceText: drafts.sourceText, format: drafts.format, tweetId: drafts.tweetId }).from(drafts).where(and(eq(drafts.userId, userId), inArray(drafts.id, ids))),
      db.select().from(tl).where(and(eq(tl.userId, userId), inArray(tl.draftId, ids))),
    ])
    : [[], []];
  const tweetIds = ds.map((d) => d.tweetId).filter((x): x is string => !!x);
  const tw = tweetIds.length ? await db.select({ id: tweets.id, text: tweets.text }).from(tweets).where(and(eq(tweets.userId, userId), inArray(tweets.id, tweetIds))) : [];
  const dMap = new Map(ds.map((d) => [d.id, d])), tMap = new Map(tw.map((t) => [t.id, t.text]));
  const linksOf = (id: string) => links.filter((l) => l.draftId === id).map((l) => ({ id: l.id, url: tracking(l.id), destination: l.destination, campaign: utm(l.destination).campaign }));
  const src = (id: string) => { const d = dMap.get(id); return (d?.tweetId && tMap.get(d.tweetId)) || d?.sourceText || ""; };

  const items: StudioItem[] = [
    ...fromCal.map((e): StudioItem => ({
      draftId: e.draftId, postId: e.id, status: e.status, text: e.text, source: src(e.draftId), format: dMap.get(e.draftId)?.format ?? null,
      local: e.local, when: `${dayLabel(e.day, { weekday: true })} ${e.time}`, mode: e.mode, error: e.status === "failed" || e.status === "awaiting_approval" ? e.lastError : null,
      images: e.images, postUrl: e.postUrl, links: linksOf(e.draftId),
    })),
    ...loose.map((p): StudioItem => ({
      draftId: p.draftId, postId: p.postId, status: "draft", text: p.text, source: src(p.draftId), format: dMap.get(p.draftId)?.format ?? null,
      local: null, when: null, mode: "auto", error: null, images: p.images, postUrl: null, links: linksOf(p.draftId),
    })),
  ].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || (a.local ?? "9").localeCompare(b.local ?? "9"));

  const weekCells: DayCell[] = days.map((day) => {
    const list = week.filter((e) => e.day === day);
    const status = list.reduce<DisplayStatus | "empty">((best, e) => (RANK.indexOf(e.status) < RANK.indexOf(best) ? e.status : best), "empty");
    return { day, status, count: list.length };
  });

  return {
    items, week: weekCells, today, nextSlotLocal: next ? utcToLocal(next, tz) : null,
    linkedin: { connected: li.connected, expired: li.expired, name: li.name }, generatedAt: new Date().toISOString(),
  };
}

const affected = (r: unknown) => ((r as [{ affectedRows?: number }])[0]?.affectedRows ?? 0);

/**
 * "Save to Content Studio": new text for a draft. Any change clears approval, and a queued post goes back to awaiting approval,
 * so nothing goes out that the user didn't approve in this exact wording.
 */
export async function saveText(userId: string, draftId: string, text: string) {
  const t = text.replace(/\r\n?/g, "\n").trim();
  if (!t || t.length > 3000) throw new CalendarError("Posts need 1–3,000 characters.");
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(sp).where(and(eq(sp.userId, userId), eq(sp.draftId, draftId))).limit(1).for("update");
    const [d] = await tx.select().from(drafts).where(and(eq(drafts.userId, userId), eq(drafts.id, draftId))).limit(1).for("update");
    if (!d) throw new CalendarError("Draft not found.", 404);
    if (row && ["processing", "posted"].includes(row.status)) throw new CalendarError("This post is publishing or already published.", 409);
    const changed = t !== postText(d).trim();
    // Flip the queue row first so the worker can't claim it halfway through the edit.
    if (changed && row && ["pending", "failed"].includes(row.status)) {
      if (!affected(await tx.update(sp).set({ status: "draft", nextAttemptAt: null }).where(and(eq(sp.id, row.id), inArray(sp.status, ["pending", "failed"])))))
        throw new CalendarError("This post is being published right now.", 409);
    }
    await tx.update(tl).set({ draftId: null }).where(and(eq(tl.userId, userId), eq(tl.draftId, draftId)));
    await attachLinks(tx, userId, draftId, t);
    if (!changed) return { changed };
    await tx.update(drafts).set({ ...splitPlain(t), finalText: t, approvedAt: null, status: "draft" }).where(and(eq(drafts.id, draftId), eq(drafts.userId, userId)));
    return { changed };
  });
}

/**
 * Deletes a draft for good: its queue row, publishing log and image files go with it. Tracking links stay but
 * are unlinked. A post that is publishing or already published can't be deleted. The X post it came from
 * shows up again in Create and Today unless another draft still uses it.
 */
export async function removeDraft(userId: string, draftId: string) {
  return db.transaction(async (tx) => {
    const [d] = await tx.select().from(drafts).where(and(eq(drafts.userId, userId), eq(drafts.id, draftId))).limit(1).for("update");
    if (!d) throw new CalendarError("Draft not found.", 404);
    const [row] = await tx.select().from(sp).where(and(eq(sp.userId, userId), eq(sp.draftId, draftId))).limit(1).for("update");
    if (row && ["processing", "posted"].includes(row.status)) throw new CalendarError("This post is publishing or already published.", 409);
    if (row) {
      await tx.delete(publishEvents).where(and(eq(publishEvents.scheduledPostId, row.id), eq(publishEvents.userId, userId)));
      await tx.delete(sp).where(and(eq(sp.id, row.id), eq(sp.userId, userId)));
    }
    await tx.delete(postImages).where(and(eq(postImages.draftId, draftId), eq(postImages.userId, userId)));
    await tx.update(tl).set({ draftId: null }).where(and(eq(tl.userId, userId), eq(tl.draftId, draftId)));
    await tx.delete(drafts).where(and(eq(drafts.id, draftId), eq(drafts.userId, userId)));
    if (d.tweetId) {
      const [other] = await tx.select({ id: drafts.id }).from(drafts).where(and(eq(drafts.userId, userId), eq(drafts.tweetId, d.tweetId))).limit(1);
      if (!other) await tx.update(tweets).set({ used: false }).where(and(eq(tweets.userId, userId), eq(tweets.id, d.tweetId)));
    }
    return { deleted: true };
  });
}

/** "Approve & schedule": saves this exact text, then approves and schedules it (automatic or manual) at `local`. */
export async function approve(userId: string, tz: string, draftId: string, text: string, local: string, mode: PublishMode) {
  const { changed } = await saveText(userId, draftId, text);
  const row = (await db.select().from(sp).where(and(eq(sp.draftId, draftId), eq(sp.userId, userId))).limit(1))[0];
  // Same words, already approved and queued: only the time moves.
  if (!changed && row && ["pending", "failed"].includes(row.status)) return { id: row.id, ...(await reschedule(userId, tz, row.id, local)) };
  return schedule(userId, tz, draftId, mode, local, text.replace(/\r\n?/g, "\n").trim());
}
