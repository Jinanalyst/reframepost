// X Autopilot: everything the page and API do on the server. Callers check canUseAutopilot() first.
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { canPost, postingToken, XError } from "@/lib/x";
import { checkImageBytes } from "@/lib/image-check";
import { isDryRun, monthlyCap, AUTOPILOT_PRICES, DEFAULT_TIMEZONE, MAX_POSTS_PER_DAY, RESULTS_LIMIT } from "./config.ts";
import {
  dailyTimes, estimateCost, findDuplicate, freeSlots, isTime, localToUtcDate, monthOf, postIssues, validTimezone, type Kind,
} from "./core.ts";
import { runTick, type Poster } from "./publisher.ts";
import { mysqlStore, takenSlots, upsertSettings } from "./store.ts";
import { publishToX, fetchMetrics } from "./xclient.ts";
import { toLocalInput } from "./time.ts";

const { autopilotPosts: P, autopilotProjects: PR, autopilotImages: IM, autopilotSettings: S, autopilotSpend: SP } = schema;
export class ApError extends Error {}

// ---------- projects ----------

export const SEED_PROJECT = {
  name: "minimum to start",
  website: "www.minimumtostart.com",
  brief: "A site where anyone launches a Solana coin with a name, a ticker and a picture. Launching costs about 0.05 SOL in total. No upfront liquidity: buyers fund it on a price curve, and at 85 SOL it moves to a Raydium pool with locked liquidity. Creators earn a share of trades until then. Built in public by one solo developer in Korea using Claude Code.",
  statusNote: "Mainnet launching is NOT open yet. Devnet practice works. No users yet.",
  audience: "solo builders, meme and gaming communities, AI-tool makers on X",
  tone: "plain, short, honest, a little funny. English only.",
  neverSay: ["price predictions", "easy money", "promised earnings", "fake users or numbers", "buy calls on any coin", "claims that mainnet is live"],
  timezone: DEFAULT_TIMEZONE,
  postTimes: ["22:00", "02:00"],
  postsPerDay: 2,
};
export type ProjectInput = typeof SEED_PROJECT & { active: boolean };

/** The admin's projects; the seed project is created on the first visit. */
export async function projectsFor(userId: string) {
  let list = await db.select().from(PR).where(eq(PR.userId, userId)).orderBy(asc(PR.createdAt));
  if (!list.length) {
    await db.insert(PR).values({ id: randomUUID(), userId, ...SEED_PROJECT, active: true });
    list = await db.select().from(PR).where(eq(PR.userId, userId));
  }
  return list;
}
async function project(userId: string, id: string) {
  const p = (await db.select().from(PR).where(and(eq(PR.id, id), eq(PR.userId, userId))).limit(1))[0];
  if (!p) throw new ApError("Project not found.");
  return p;
}
export async function saveProject(userId: string, id: string | null, p: ProjectInput) {
  if (!validTimezone(p.timezone)) throw new ApError("Unknown timezone.");
  const perDay = Math.min(Math.max(1, Math.round(p.postsPerDay)), MAX_POSTS_PER_DAY);
  const times = dailyTimes(p.postTimes.filter(isTime), MAX_POSTS_PER_DAY);
  if (times.length < perDay) throw new ApError(`Add ${perDay} posting times for ${perDay} posts per day.`);
  const row = { ...p, postsPerDay: perDay, postTimes: times.slice(0, perDay), neverSay: p.neverSay.map((s) => s.trim()).filter(Boolean) };
  if (id) { await project(userId, id); await db.update(PR).set(row).where(and(eq(PR.id, id), eq(PR.userId, userId))); return id; }
  const nid = randomUUID();
  await db.insert(PR).values({ id: nid, userId, ...row });
  return nid;
}

// ---------- duplicates ----------

/** Everything a new post must not repeat: earlier and queued Autopilot posts (not test-mode ones) and the user's synced X posts. */
async function compareSet(userId: string) {
  const [mine, synced] = await Promise.all([
    db.select({ id: P.id, text: P.text, status: P.status, dryRun: P.dryRun }).from(P).where(eq(P.userId, userId)),
    db.select({ id: schema.tweets.id, text: schema.tweets.text }).from(schema.tweets).where(eq(schema.tweets.userId, userId)),
  ]);
  const queuedOrPast = mine.filter((m) => m.status !== "draft" && m.status !== "failed" && !(m.status === "posted" && m.dryRun));
  const tw = synced.map((s) => ({ id: `tweet:${s.id}`, text: s.text }));
  const pick = (m: { id: string; text: string }) => ({ id: m.id, text: m.text });
  return { all: [...mine.map(pick), ...tw], queuedOrPast: [...queuedOrPast.map(pick), ...tw] };
}

// ---------- import / preview ----------

export type Candidate = { text: string; kind?: Kind; date?: string; time?: string; image?: string; error?: string };
/** Checks for the preview: rules, duplicates (against saved posts and earlier rows of the same batch), cost, time. */
export async function previewCandidates(userId: string, projectId: string, items: Candidate[]) {
  const pr = await project(userId, projectId);
  const { all } = await compareSet(userId);
  const seen: { id: string; text: string }[] = [];
  return items.slice(0, 200).map((c, i) => {
    const text = c.text.trim();
    const issues = postIssues(text, pr.neverSay);
    const dup = findDuplicate(text, [...all, ...seen]);
    seen.push({ id: `batch:${i}`, text });
    let at: string | null = null, error = c.error ?? null;
    if (!error && c.date && c.time) {
      const d = localToUtcDate(c.date, c.time, pr.timezone);
      if (d.getTime() < Date.now()) error = "That date and time is in the past.";
      else at = d.toISOString();
    }
    return {
      text, kind: c.kind ?? "import", image: c.image ?? null, at, error, issues,
      duplicate: dup ? { why: dup.why, text: dup.text.slice(0, 140), inBatch: dup.id.startsWith("batch:") } : null,
      cost: estimateCost(text),
    };
  });
}

export type SaveItem = { text: string; kind: Kind; at: string | null; file: number | null; alt: string };
/** Saves previewed posts as drafts (never approved here). Duplicates are refused again on the server. */
export async function savePosts(userId: string, projectId: string, items: SaveItem[], files: File[]) {
  await project(userId, projectId);
  const { all } = await compareSet(userId);
  const saved: string[] = [], skipped: string[] = [];
  const batch: { id: string; text: string }[] = [];
  for (const it of items.slice(0, 200)) {
    const text = it.text.trim();
    if (!text) continue;
    if (findDuplicate(text, [...all, ...batch])) { skipped.push(text.slice(0, 60)); continue; }
    let img: { data: Buffer; mime: string; name: string } | null = null;
    if (it.file !== null && files[it.file]) {
      const f = files[it.file], data = Buffer.from(await f.arrayBuffer());
      img = { data, mime: checkImageBytes(data, `Image "${f.name}"`), name: f.name.slice(0, 255) };
    }
    const at = it.at ? new Date(it.at) : null;
    const id = randomUUID();
    await db.insert(P).values({ id, projectId, userId, kind: it.kind, text, status: "draft", scheduledAt: at && at.getTime() > Date.now() ? at : null });
    if (img) await db.insert(IM).values({ postId: id, userId, name: img.name, mime: img.mime, altText: it.alt.slice(0, 1000), bytes: img.data.length, data: img.data });
    batch.push({ id, text }); saved.push(id);
  }
  return { saved: saved.length, skipped };
}

// ---------- review ----------

async function ownPost(userId: string, id: string) {
  const p = (await db.select().from(P).where(and(eq(P.id, id), eq(P.userId, userId))).limit(1))[0];
  if (!p) throw new ApError("Post not found.");
  return p;
}
const LOCKED = ["publishing", "posted", "needs_check"];

/** Any edit sends the post back to draft (it has to be approved again). */
export async function editPost(userId: string, id: string, text: string) {
  const p = await ownPost(userId, id);
  if (LOCKED.includes(p.status)) throw new ApError("This post already went out (or may have). It can't be edited.");
  await db.update(P).set({ text: text.trim(), status: "draft", approvedAt: null, error: null })
    .where(and(eq(P.id, id), eq(P.userId, userId), inArray(P.status, ["draft", "approved", "failed"])));
}

/** Approve: only drafts with no blockers and no duplicate. Returns why each refused post was refused. */
export async function approve(userId: string, ids: string[]) {
  const rows = await db.select({ p: P, never: PR.neverSay }).from(P).innerJoin(PR, eq(PR.id, P.projectId))
    .where(and(eq(P.userId, userId), inArray(P.id, ids.slice(0, 200))));
  const { queuedOrPast } = await compareSet(userId);
  const refused: { id: string; why: string }[] = [];
  let ok = 0;
  for (const { p, never } of rows) {
    if (p.status !== "draft") { refused.push({ id: p.id, why: `It is ${p.status.replace("_", " ")}, not a draft.` }); continue; }
    const { blockers } = postIssues(p.text, never);
    if (blockers.length) { refused.push({ id: p.id, why: blockers.join(" ") }); continue; }
    const dup = findDuplicate(p.text, queuedOrPast, p.id);
    if (dup) { refused.push({ id: p.id, why: `Too close to an earlier or queued post (${dup.why}): "${dup.text.slice(0, 80)}"` }); continue; }
    const [res] = await db.update(P).set({ status: "approved", approvedAt: new Date(), error: null })
      .where(and(eq(P.id, p.id), eq(P.status, "draft"), eq(P.text, p.text)));
    if (res.affectedRows > 0) { ok++; queuedOrPast.push({ id: p.id, text: p.text }); }
  }
  return { approved: ok, refused };
}
export async function unapprove(userId: string, id: string) {
  await db.update(P).set({ status: "draft", approvedAt: null }).where(and(eq(P.id, id), eq(P.userId, userId), eq(P.status, "approved")));
}
export async function deletePost(userId: string, id: string) {
  const p = await ownPost(userId, id);
  if (LOCKED.includes(p.status)) throw new ApError("Posts that went out (or may have) are kept as a record.");
  await db.delete(P).where(and(eq(P.id, id), eq(P.userId, userId), inArray(P.status, ["draft", "approved", "failed"])));
  await db.delete(IM).where(and(eq(IM.postId, id), eq(IM.userId, userId)));
}
/** failed → draft (fix it, then approve again). */
export async function backToDraft(userId: string, id: string) {
  await db.update(P).set({ status: "draft", approvedAt: null }).where(and(eq(P.id, id), eq(P.userId, userId), eq(P.status, "failed")));
}
/** needs_check: the admin looked on X. Live → posted (with its link if given). Not live → draft, to approve again. */
export async function resolveCheck(userId: string, id: string, live: boolean, url: string) {
  const m = /^https:\/\/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d{5,25})/.exec(url.trim());
  if (live && url.trim() && !m) throw new ApError("Paste the post's link, like https://x.com/you/status/123…");
  await db.update(P).set(live
    ? { status: "posted", postedAt: new Date(), error: null, ...(m ? { xPostId: m[2], xUrl: m[0] } : {}) }
    : { status: "draft", approvedAt: null, error: "Checked: it wasn't on X. Approve again to post it." })
    .where(and(eq(P.id, id), eq(P.userId, userId), eq(P.status, "needs_check")));
}

// ---------- image ----------

export async function setImage(userId: string, id: string, file: File | null, alt: string, remove: boolean) {
  const p = await ownPost(userId, id);
  if (LOCKED.includes(p.status)) throw new ApError("This post already went out.");
  if (remove) await db.delete(IM).where(and(eq(IM.postId, id), eq(IM.userId, userId)));
  else if (file) {
    const data = Buffer.from(await file.arrayBuffer());
    const mime = checkImageBytes(data, "The image");
    const row = { userId, name: file.name.slice(0, 255), mime, altText: alt.slice(0, 1000), bytes: data.length, data };
    await db.insert(IM).values({ postId: id, ...row }).onDuplicateKeyUpdate({ set: row });
  } else await db.update(IM).set({ altText: alt.slice(0, 1000) }).where(and(eq(IM.postId, id), eq(IM.userId, userId)));
  // The image is part of what was approved.
  await db.update(P).set({ status: "draft", approvedAt: null }).where(and(eq(P.id, id), eq(P.status, "approved")));
}
export async function imageBytes(userId: string, id: string) {
  return (await db.select({ data: IM.data, mime: IM.mime }).from(IM).where(and(eq(IM.postId, id), eq(IM.userId, userId))).limit(1))[0] ?? null;
}

// ---------- calendar ----------

/** Approved posts without a future slot go into the next free slots, oldest first. */
export async function fillCalendar(userId: string, projectId: string) {
  const pr = await project(userId, projectId);
  const now = new Date();
  const waiting = await db.select({ id: P.id, at: P.scheduledAt }).from(P)
    .where(and(eq(P.projectId, projectId), eq(P.userId, userId), eq(P.status, "approved"))).orderBy(asc(P.createdAt));
  const todo = waiting.filter((w) => !w.at || w.at.getTime() <= now.getTime() + 60e3);
  const slots = freeSlots(pr.postTimes, pr.postsPerDay, pr.timezone, new Date(now.getTime() + 5 * 60e3), todo.length, await takenSlots(userId));
  for (const [i, w] of todo.entries()) {
    if (!slots[i]) break;
    await db.update(P).set({ scheduledAt: slots[i], error: null }).where(and(eq(P.id, w.id), eq(P.status, "approved")));
  }
  return { filled: Math.min(todo.length, slots.length) };
}
/** New time from the calendar (drag or edit). If another of the user's posts holds that minute, they swap. */
export async function moveTo(userId: string, id: string, local: string | null) {
  const p = await ownPost(userId, id);
  if (!["draft", "approved"].includes(p.status)) throw new ApError("Only drafts and approved posts can be moved.");
  const pr = await project(userId, p.projectId);
  if (local === null) { await db.update(P).set({ scheduledAt: null }).where(eq(P.id, id)); return; }
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(local);
  if (!m) throw new ApError("Pick a valid date and time.");
  const at = localToUtcDate(m[1], m[2], pr.timezone);
  if (at.getTime() < Date.now() + 60e3) throw new ApError("Pick a time in the future.");
  const other = (await db.select({ id: P.id, status: P.status }).from(P)
    .where(and(eq(P.userId, userId), sql`${P.id} <> ${id}`, sql`${P.scheduledAt} = ${at.toISOString().slice(0, 19).replace("T", " ")}`))).find(Boolean);
  if (other && !["draft", "approved"].includes(other.status)) throw new ApError("That slot already has a post that went out.");
  if (other) await db.update(P).set({ scheduledAt: p.scheduledAt }).where(eq(P.id, other.id));
  await db.update(P).set({ scheduledAt: at, error: null }).where(eq(P.id, id));
}

// ---------- pause, test posts ----------

export async function setPaused(userId: string, paused: boolean) {
  await upsertSettings(userId, paused ? { paused: true, pauseReason: "Paused by you." } : { paused: false, pauseReason: null, rateLimitedUntil: null, rateLimitReason: null });
}
export const clearNotice = (userId: string) => upsertSettings(userId, { notice: null });
/** Posts "published" in test mode go back to approved without a slot, so they can go out for real. */
export async function resetTestPosts(userId: string, projectId: string) {
  const [r] = await db.execute(sql`UPDATE autopilot_posts SET status = 'approved', dry_run = 0, x_post_id = NULL, posted_at = NULL,
    scheduled_at = NULL, cost_usd = 0, error = NULL WHERE user_id = ${userId} AND project_id = ${projectId} AND status = 'posted' AND dry_run = 1`);
  return (r as unknown as { affectedRows: number }).affectedRows;
}

// ---------- cron ----------

const xPoster: Poster = {
  async token(userId) {
    try {
      const t = await postingToken(userId);
      return { ok: true, token: t.token, username: t.username };
    } catch (e) {
      return { ok: false, reason: e instanceof XError ? e.message : "Couldn't get an X token. Reconnect X." };
    }
  },
  async publish(token, postId, text) {
    const img = (await db.select().from(IM).where(eq(IM.postId, postId)).limit(1))[0];
    return publishToX(token, text, img ? { data: img.data, mime: img.mime, alt: img.altText } : null);
  },
};
/** Called by the existing every-minute cron (/api/cron/publish). */
export const autopilotTick = () => runTick(mysqlStore, xPoster, { dryRun: isDryRun(), cap: monthlyCap() });

// ---------- results ----------

const eng = (p: { likeCount: number | null; replyCount: number | null; repostCount: number | null }) =>
  (p.likeCount ?? 0) + 2 * (p.replyCount ?? 0) + 2 * (p.repostCount ?? 0);

/** One click = one paid read of up to 30 posts. Checked against the monthly cap like posts are. */
export async function refreshResults(userId: string) {
  if (isDryRun()) throw new ApError("Test mode is on: posts in test mode aren't on X, so there is nothing to read. Turn test mode off first.");
  const posts = await db.select({ id: P.id, xPostId: P.xPostId }).from(P)
    .where(and(eq(P.userId, userId), eq(P.status, "posted"), eq(P.dryRun, false), isNotNull(P.xPostId)))
    .orderBy(desc(P.postedAt)).limit(RESULTS_LIMIT);
  if (!posts.length) throw new ApError("No posts on X yet.");
  const cost = posts.length * AUTOPILOT_PRICES.read, month = monthOf(new Date());
  if (!(await mysqlStore.reserveSpend(userId, month, cost, monthlyCap(), false))) throw new ApError("This would go over the monthly spending cap.");
  try {
    const t = await postingToken(userId);
    const m = await fetchMetrics(t.token, posts.map((p) => p.xPostId!));
    const now = new Date();
    for (const p of posts) {
      const v = m.get(p.xPostId!);
      if (v) await db.update(P).set({ likeCount: v.likes, replyCount: v.replies, repostCount: v.reposts, viewCount: v.views, metricsAt: now }).where(eq(P.id, p.id));
    }
    // X bills per post returned: refund the ones that didn't come back (deleted posts).
    if (m.size < posts.length) await mysqlStore.refundSpend(userId, month, (posts.length - m.size) * AUTOPILOT_PRICES.read, false);
    return { updated: m.size, cost: m.size * AUTOPILOT_PRICES.read };
  } catch (e) {
    await mysqlStore.refundSpend(userId, month, cost, false);
    throw new ApError(e instanceof Error ? e.message : "Couldn't read results from X.");
  }
}

// ---------- page data ----------

export async function pageData(userId: string, projectId?: string) {
  const projects = await projectsFor(userId);
  const pr = projects.find((p) => p.id === projectId) ?? projects[0];
  const tz = pr.timezone;
  const month = monthOf(new Date());
  const [posts, images, settings, spend, x, { queuedOrPast }] = await Promise.all([
    db.select().from(P).where(and(eq(P.userId, userId), eq(P.projectId, pr.id))).orderBy(asc(P.createdAt)),
    db.select({ postId: IM.postId, name: IM.name, alt: IM.altText, bytes: IM.bytes }).from(IM).where(eq(IM.userId, userId)),
    db.select().from(S).where(eq(S.userId, userId)).limit(1).then((r) => r[0]),
    db.select().from(SP).where(and(eq(SP.userId, userId), eq(SP.month, month))).limit(1).then((r) => r[0]),
    db.select({ username: schema.xAccounts.username, scopes: schema.xAccounts.scopes }).from(schema.xAccounts).where(eq(schema.xAccounts.userId, userId)).limit(1).then((r) => r[0]),
    compareSet(userId),
  ]);
  const imgBy = new Map(images.map((i) => [i.postId, i]));
  const items = posts.map((p) => {
    const img = imgBy.get(p.id);
    const issues = postIssues(p.text, pr.neverSay);
    const dup = p.status === "draft" ? findDuplicate(p.text, queuedOrPast, p.id) : null;
    return {
      id: p.id, kind: p.kind, text: p.text, status: p.status, error: p.error, xUrl: p.xUrl, dryRun: p.dryRun,
      at: p.scheduledAt?.toISOString() ?? null, local: p.scheduledAt ? toLocalInput(p.scheduledAt, tz) : null,
      postedAt: p.postedAt?.toISOString() ?? null,
      image: img ? { name: img.name, alt: img.alt, bytes: img.bytes } : null,
      cost: estimateCost(p.text, img ? { alt: img.alt } : null), issues,
      duplicate: dup ? `${dup.why}: "${dup.text.slice(0, 80)}"` : null,
      metrics: p.metricsAt ? { likes: p.likeCount ?? 0, replies: p.replyCount ?? 0, reposts: p.repostCount ?? 0, views: p.viewCount ?? 0, at: p.metricsAt.toISOString() } : null,
    };
  });
  // Results: top 5 by engagement; best time = posting slot (local HH:MM) with the highest average.
  const measured = posts.filter((p) => p.metricsAt && p.postedAt && !p.dryRun);
  const top = [...measured].sort((a, b) => eng(b) - eng(a) || (b.viewCount ?? 0) - (a.viewCount ?? 0)).slice(0, 5).map((p) => p.id);
  const bySlot = new Map<string, number[]>();
  for (const p of measured) {
    const k = toLocalInput(p.scheduledAt ?? p.postedAt!, tz).slice(11);
    bySlot.set(k, [...(bySlot.get(k) ?? []), eng(p)]);
  }
  const slotAvg = [...bySlot].map(([time, xs]) => ({ time, posts: xs.length, avg: xs.reduce((s, x) => s + x, 0) / xs.length })).sort((a, b) => b.avg - a.avg);
  const lastSync = measured.reduce<Date | null>((m, p) => (!m || p.metricsAt! > m ? p.metricsAt! : m), null);
  const readable = posts.filter((p) => p.status === "posted" && !p.dryRun && p.xPostId).length;
  return {
    dryRun: isDryRun(), cap: monthlyCap(), spent: spend?.usd ?? 0, testSpent: spend?.testUsd ?? 0, prices: AUTOPILOT_PRICES,
    settings: {
      paused: settings?.paused ?? false, pauseReason: settings?.pauseReason ?? null, notice: settings?.notice ?? null,
      rateLimitedUntil: settings?.rateLimitedUntil && settings.rateLimitedUntil > new Date() ? settings.rateLimitedUntil.toISOString() : null,
      rateLimitReason: settings?.rateLimitReason ?? null,
    },
    x: x ? { username: x.username, canPost: canPost(x.scopes) } : null,
    projects: projects.map((p) => ({ id: p.id, name: p.name, active: p.active })),
    project: { ...pr, createdAt: undefined },
    slotsAhead: freeSlots(pr.postTimes, pr.postsPerDay, tz, new Date(), pr.postsPerDay * 14).map((d) => ({ at: d.toISOString(), local: toLocalInput(d, tz) })),
    posts: items,
    results: { top, bestTimes: slotAvg, lastSync: lastSync?.toISOString() ?? null, readCost: Math.min(readable, RESULTS_LIMIT) * AUTOPILOT_PRICES.read, readable: Math.min(readable, RESULTS_LIMIT) },
  };
}
export type PageData = Awaited<ReturnType<typeof pageData>>;
