// X Autopilot publisher: one cron tick. Storage and X are passed in, so the tests run it against memory.
import { estimateCost, monthOf, postIssues, type XOutcome } from "./core.ts";
import { MISSED_GRACE_MS, POSTS_PER_TICK, STUCK_MS } from "./config.ts";

export type Claimed = {
  id: string; userId: string; text: string; claimToken: string; approvedAt: Date | null;
  image: { alt: string } | null;
};
export type Finish =
  | { status: "posted"; xPostId: string; xUrl: string | null; dryRun: boolean; costUsd: number }
  | { status: "failed" | "needs_check"; error: string; costUsd: number };

export interface Store {
  /** publishing for too long → needs_check (it may be live). Returns how many. */
  recoverStuck(now: Date, olderThanMs: number): Promise<number>;
  /** Approved posts whose slot passed more than `graceMs` ago (and not paused) → next free slot. */
  rescheduleMissed(now: Date, graceMs: number): Promise<number>;
  /** Atomically flips due approved posts to publishing with a fresh claim token. Skips paused / rate-limited users and paused projects. */
  claimDue(now: Date, graceMs: number, limit: number): Promise<Claimed[]>;
  /** Adds `usd` to this month's spend only if it stays within `cap` (atomic). Test-mode spend is kept apart. */
  reserveSpend(userId: string, month: string, usd: number, cap: number, test: boolean): Promise<boolean>;
  refundSpend(userId: string, month: string, usd: number, test: boolean): Promise<void>;
  /** Ends a claim (only while it still holds `claimToken`). */
  finish(id: string, claimToken: string, f: Finish): Promise<void>;
  /** Gives a claimed post back: approved again, same slot. */
  release(id: string, claimToken: string, note: string | null): Promise<void>;
  pause(userId: string, reason: string): Promise<void>;
  setRateLimit(userId: string, until: Date, reason: string): Promise<void>;
  setNotice(userId: string, notice: string | null): Promise<void>;
  neverSay(postId: string): Promise<string[]>;
}
export interface Poster {
  /** A posting token for the user, or why there is none (pauses everything). */
  token(userId: string): Promise<{ ok: true; token: string; username: string } | { ok: false; reason: string }>;
  /** Uploads the image (if any) and creates the post. Never throws: every result is an XOutcome. */
  publish(token: string, postId: string, text: string): Promise<XOutcome>;
}
export type Log = (msg: string) => void;
export type TickOptions = { now?: Date; dryRun: boolean; cap: number; limit?: number; log?: Log };

export const CAP_NOTICE = (cap: number) => `Monthly spending cap of $${cap.toFixed(2)} reached. Nothing more posts this month. Raise AUTOPILOT_MONTHLY_CAP_USD to continue.`;

export async function runTick(store: Store, poster: Poster, o: TickOptions) {
  const now = o.now ?? new Date(), log = o.log ?? ((m) => console.log(m));
  const out = { stuck: 0, moved: 0, claimed: 0, posted: 0, dryRun: 0, failed: 0, needsCheck: 0, released: 0, capped: false };
  out.stuck = await store.recoverStuck(now, STUCK_MS);
  out.moved = await store.rescheduleMissed(now, MISSED_GRACE_MS);
  const rows = await store.claimDue(now, MISSED_GRACE_MS, o.limit ?? POSTS_PER_TICK);
  out.claimed = rows.length;
  const stopped = new Set<string>(); // users paused, rate limited or capped during this tick
  const month = monthOf(now);

  for (const row of rows) {
    if (stopped.has(row.userId) || out.capped) { await store.release(row.id, row.claimToken, null); out.released++; continue; }
    // Last checks before anything reaches X.
    if (!row.approvedAt) { await store.release(row.id, row.claimToken, "Not approved."); out.released++; continue; }
    const { blockers } = postIssues(row.text, await store.neverSay(row.id));
    if (blockers.length) {
      await store.finish(row.id, row.claimToken, { status: "failed", error: blockers.join(" "), costUsd: 0 });
      out.failed++; continue;
    }
    const cost = estimateCost(row.text, row.image);
    if (!(await store.reserveSpend(row.userId, month, cost, o.cap, o.dryRun))) {
      await store.release(row.id, row.claimToken, null); out.released++;
      await store.setNotice(row.userId, CAP_NOTICE(o.cap));
      out.capped = true; continue;
    }
    if (o.dryRun) {
      log(`[autopilot test mode] would post ${row.id}${row.image ? " with 1 image" : ""} (est. $${cost.toFixed(3)}): ${JSON.stringify(row.text.slice(0, 120))}`);
      await store.finish(row.id, row.claimToken, { status: "posted", xPostId: `test-${row.id.slice(0, 8)}`, xUrl: null, dryRun: true, costUsd: cost });
      out.dryRun++; continue;
    }
    const tok = await poster.token(row.userId);
    if (!tok.ok) {
      await store.refundSpend(row.userId, month, cost, false);
      await store.release(row.id, row.claimToken, tok.reason); out.released++;
      await store.pause(row.userId, tok.reason); stopped.add(row.userId); continue;
    }
    const res = await poster.publish(tok.token, row.id, row.text);
    switch (res.kind) {
      case "posted":
        await store.finish(row.id, row.claimToken, { status: "posted", xPostId: res.id, xUrl: `https://x.com/${tok.username}/status/${res.id}`, dryRun: false, costUsd: cost });
        out.posted++; break;
      case "failed":
        await store.refundSpend(row.userId, month, cost, false);
        await store.finish(row.id, row.claimToken, { status: "failed", error: res.error, costUsd: 0 });
        out.failed++; break;
      case "unknown": // may be live: keep the charge, never retry
        await store.finish(row.id, row.claimToken, { status: "needs_check", error: res.error, costUsd: cost });
        out.needsCheck++; break;
      case "rate_limited":
        await store.refundSpend(row.userId, month, cost, false);
        await store.release(row.id, row.claimToken, res.error); out.released++;
        await store.setRateLimit(row.userId, res.until, res.error); stopped.add(row.userId); break;
      case "pause":
        await store.refundSpend(row.userId, month, cost, false);
        await store.release(row.id, row.claimToken, res.error); out.released++;
        await store.pause(row.userId, res.error); stopped.add(row.userId); break;
    }
  }
  return out;
}
