// MySQL implementation of the publisher's Store. Every state change is a conditional UPDATE, so overlapping
// cron runs can't both act on one post.
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { sqlUtc } from "@/lib/publish";
import { freeSlots, minuteKey } from "./core.ts";
import type { Claimed, Finish, Store } from "./publisher.ts";
import { fmtWhen } from "./time.ts";

const { autopilotPosts: P, autopilotProjects: PR, autopilotSettings: S } = schema;
const affected = (r: unknown) => ((Array.isArray(r) ? r[0] : r) as { affectedRows?: number }).affectedRows ?? 0;
const rowsOf = <T,>(r: unknown) => ((Array.isArray(r) ? r[0] : r) as T[]) ?? [];

/** Minute keys of slots the user already uses (any project), so two posts never share a minute. */
export async function takenSlots(userId: string, exceptId?: string) {
  const rows = rowsOf<{ id: string; at: string | Date }>(await db.execute(sql`SELECT id, scheduled_at AS at FROM autopilot_posts
    WHERE user_id = ${userId} AND scheduled_at IS NOT NULL AND status IN ('draft', 'approved', 'publishing', 'posted', 'needs_check')
      AND scheduled_at > UTC_TIMESTAMP() - INTERVAL 1 DAY`));
  return new Set(rows.filter((r) => r.id !== exceptId).map((r) => minuteKey(asUtc(r.at))));
}
/** mysql2 returns DATETIME as a local-time Date or a string depending on config: read it as UTC either way. */
export const asUtc = (v: string | Date) =>
  v instanceof Date ? new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), v.getHours(), v.getMinutes(), v.getSeconds())) : new Date(`${String(v).replace(" ", "T")}Z`);

export async function upsertSettings(userId: string, set: Partial<typeof S.$inferInsert>) {
  await db.insert(S).values({ userId, ...set }).onDuplicateKeyUpdate({ set });
}

export const mysqlStore: Store = {
  async recoverStuck(now, olderThanMs) {
    return affected(await db.execute(sql`UPDATE autopilot_posts SET status = 'needs_check', claim_token = NULL,
      error = 'Interrupted while publishing. It may be live: check X before doing anything.'
      WHERE status = 'publishing' AND locked_at < ${sqlUtc(new Date(now.getTime() - olderThanMs))}`));
  },

  async rescheduleMissed(now, graceMs) {
    const late = rowsOf<{ id: string; projectId: string; userId: string; at: string | Date }>(await db.execute(sql`
      SELECT p.id, p.project_id AS projectId, p.user_id AS userId, p.scheduled_at AS at FROM autopilot_posts p
      LEFT JOIN autopilot_settings s ON s.user_id = p.user_id
      WHERE p.status = 'approved' AND p.scheduled_at <= ${sqlUtc(new Date(now.getTime() - graceMs))} AND COALESCE(s.paused, 0) = 0
      ORDER BY p.scheduled_at LIMIT 50`));
    let moved = 0;
    for (const r of late) {
      const pr = (await db.select().from(PR).where(eq(PR.id, r.projectId)).limit(1))[0];
      if (!pr) continue;
      const [slot] = freeSlots(pr.postTimes, pr.postsPerDay, pr.timezone, new Date(now.getTime() + 60e3), 1, await takenSlots(r.userId));
      if (!slot) continue;
      const note = `Missed its slot by over 2 hours, so it moved to ${fmtWhen(slot, pr.timezone)} instead of posting late.`;
      moved += affected(await db.execute(sql`UPDATE autopilot_posts SET scheduled_at = ${sqlUtc(slot)}, error = ${note}
        WHERE id = ${r.id} AND status = 'approved' AND scheduled_at = ${sqlUtc(asUtc(r.at))}`));
    }
    return moved;
  },

  async claimDue(now, graceMs, limit) {
    const n = sqlUtc(now);
    const cands = rowsOf<{ id: string }>(await db.execute(sql`SELECT p.id FROM autopilot_posts p
      JOIN autopilot_projects pr ON pr.id = p.project_id
      LEFT JOIN autopilot_settings s ON s.user_id = p.user_id
      WHERE p.status = 'approved' AND p.approved_at IS NOT NULL AND p.scheduled_at <= ${n}
        AND p.scheduled_at > ${sqlUtc(new Date(now.getTime() - graceMs))} AND pr.active = 1
        AND COALESCE(s.paused, 0) = 0 AND (s.rate_limited_until IS NULL OR s.rate_limited_until <= ${n})
      ORDER BY p.scheduled_at LIMIT ${sql.raw(String(Math.max(1, Math.floor(limit))))}`));
    const token = randomUUID();
    for (const c of cands) {
      // The claim itself: only one UPDATE can flip approved → publishing for a given row.
      await db.execute(sql`UPDATE autopilot_posts SET status = 'publishing', claim_token = ${token}, locked_at = ${n}
        WHERE id = ${c.id} AND status = 'approved' AND approved_at IS NOT NULL`);
    }
    if (!cands.length) return [];
    const rows = await db.select({ p: P, alt: schema.autopilotImages.altText, img: schema.autopilotImages.postId }).from(P)
      .leftJoin(schema.autopilotImages, eq(schema.autopilotImages.postId, P.id)).where(eq(P.claimToken, token));
    return rows.map(({ p, alt, img }): Claimed => ({
      id: p.id, userId: p.userId, text: p.text, claimToken: token, approvedAt: p.approvedAt, image: img ? { alt: alt ?? "" } : null,
    }));
  },

  async reserveSpend(userId, month, usd, cap, test) {
    const col = sql.raw(test ? "test_usd" : "usd");
    await db.execute(sql`INSERT IGNORE INTO autopilot_spend (user_id, month, usd, test_usd) VALUES (${userId}, ${month}, 0, 0)`);
    return affected(await db.execute(sql`UPDATE autopilot_spend SET ${col} = ${col} + ${usd}
      WHERE user_id = ${userId} AND month = ${month} AND ${col} + ${usd} <= ${cap + 1e-9}`)) === 1;
  },
  async refundSpend(userId, month, usd, test) {
    const col = sql.raw(test ? "test_usd" : "usd");
    await db.execute(sql`UPDATE autopilot_spend SET ${col} = GREATEST(0, ${col} - ${usd}) WHERE user_id = ${userId} AND month = ${month}`);
  },

  async finish(id, token, f: Finish) {
    const set = f.status === "posted"
      ? { status: "posted", xPostId: f.xPostId, xUrl: f.xUrl, dryRun: f.dryRun, costUsd: f.costUsd, postedAt: new Date(), error: null, claimToken: null }
      : { status: f.status, error: f.error.slice(0, 500), costUsd: f.costUsd, claimToken: null };
    await db.update(P).set(set).where(sql`${P.id} = ${id} AND ${P.claimToken} = ${token}`);
  },
  async release(id, token, note) {
    await db.update(P).set({ status: "approved", claimToken: null, lockedAt: null, ...(note ? { error: note.slice(0, 500) } : {}) })
      .where(sql`${P.id} = ${id} AND ${P.claimToken} = ${token} AND ${P.status} = 'publishing'`);
  },
  async pause(userId, reason) { await upsertSettings(userId, { paused: true, pauseReason: reason.slice(0, 500) }); },
  async setRateLimit(userId, until, reason) { await upsertSettings(userId, { rateLimitedUntil: until, rateLimitReason: reason.slice(0, 500) }); },
  async setNotice(userId, notice) { await upsertSettings(userId, { notice }); },
  async neverSay(postId) {
    const r = await db.select({ n: PR.neverSay }).from(P).innerJoin(PR, eq(PR.id, P.projectId)).where(eq(P.id, postId)).limit(1);
    return r[0]?.n ?? [];
  },
};
