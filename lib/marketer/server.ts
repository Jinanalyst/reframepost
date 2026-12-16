// AI Marketer: database and AI calls. Every query is scoped to the signed-in user's id.
import { fixedTask } from "./onboarding";
import { recentResults } from "@/lib/growth";
import { tracking } from "@/lib/growth-db";
import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { generateWithUsage } from "@/lib/ai/provider";
import { splitPlain } from "@/lib/ai/rewrite";
import { linkedinStatus } from "@/lib/linkedin";
import { localToUtc, nextFreeSlot, utcToLocal } from "@/lib/publish";
import { engagement } from "@/lib/x";
import { CHAT_HISTORY, MAX_TASKS_PER_DAY, TASKS_PER_DAY, marketerLimits } from "./config";
import {
  costUsd, estimateTokens, limitMessage, parseChat, parseDraft, parseStrategy, parseTasks, dedupeKey, uniqueTasks, contentIssues,
  type ChatAction, type ContentKind, type Profile, type Strategy, type TaskInput, EMPTY_PROFILE, profileReady,
} from "./core";
import { CHAT_SYSTEM, DRAFT_SYSTEM, STRATEGY_SYSTEM, TASKS_SYSTEM } from "./prompts";

const { marketerProfiles: P, marketerPlans: PL, marketerTasks: T, marketerDays: D, marketerMessages: M, marketerContent: C, marketerUsage: U } = schema;
export type TaskRow = typeof T.$inferSelect;
export type ContentRow = typeof C.$inferSelect;

/** A refusal the user should see as is (limit reached, profile missing, bad state). */
export class MarketerError extends Error {
  constructor(msg: string, public status = 400) { super(msg); }
}
const affected = (r: unknown) => ((r as [{ affectedRows?: number }])[0]?.affectedRows ?? 0);
export const localDay = (tz: string, d = new Date()) => utcToLocal(d, tz).slice(0, 10);
const utcDay = () => new Date().toISOString().slice(0, 10);

// ---------- profile and strategy ----------

export async function getProfile(userId: string): Promise<Profile | null> {
  const r = (await db.select().from(P).where(eq(P.userId, userId)).limit(1))[0];
  if (!r) return null;
  const { userId: _u, updatedAt: _t, onboardingStart: _start, legacyCompleted: _history, ...p } = r;
  return { ...EMPTY_PROFILE, ...p, channels: p.channels ?? [] };
}
export async function saveProfile(userId: string, p: Profile) {
  const set = { ...p, updatedAt: new Date() };
  await db.insert(P).values({ userId, onboardingStart: new Date(), ...set }).onDuplicateKeyUpdate({ set });
}
export async function latestStrategy(userId: string) {
  const r = (await db.select().from(PL).where(eq(PL.userId, userId)).orderBy(desc(PL.createdAt)).limit(1))[0];
  return r ? { id: r.id, createdAt: r.createdAt, strategy: r.strategy as Strategy } : null;
}

// ---------- context ----------

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Everything the model needs to know, read fresh on every call, so the user never has to explain the business again. */
export async function buildContext(userId: string, tz: string): Promise<string> {
  const profile = await getProfile(userId);
  if (!profileReady(profile)) throw new MarketerError("Fill in your business profile first, so the Marketer knows what you sell and to whom.", 409);
  const since14 = localDay(tz, new Date(Date.now() - 14 * 864e5));
  const since30 = new Date(Date.now() - 30 * 864e5);
  const sp = schema.scheduledPosts;
  const now = Date.now();
  const [plan, tweets, liPosts, tasks, studio, growth] = await Promise.all([
    latestStrategy(userId),
    db.select().from(schema.tweets).where(eq(schema.tweets.userId, userId)).orderBy(desc(schema.tweets.createdAt)).limit(200),
    db.select({ status: sp.status, at: sp.scheduledAt, postedAt: sp.postedAt, hook: schema.drafts.hook, text: schema.drafts.finalText })
      .from(sp).innerJoin(schema.drafts, eq(schema.drafts.id, sp.draftId))
      .where(and(eq(sp.userId, userId), gte(sp.scheduledAt, since30))).orderBy(desc(sp.scheduledAt)).limit(30),
    db.select({ day: T.day, title: T.title, category: T.category, status: T.status, channel: T.channel }).from(T)
      .where(and(eq(T.userId, userId), gte(T.day, since14))).orderBy(desc(T.day)).limit(80),
    db.select({ status: C.status, n: sql<number>`count(*)` }).from(C).where(eq(C.userId, userId)).groupBy(C.status),
    db.select().from(schema.growthEvents).where(and(eq(schema.growthEvents.userId, userId),
      gte(schema.growthEvents.at, new Date(now - 60 * 864e5)))),
  ]);

  const lines: string[] = ["BUSINESS CONTEXT", "", "Business profile:"];
  const p = profile;
  lines.push(
    `- Name: ${p.businessName || "(not given)"}${p.website ? ` (${p.website})` : ""}`,
    `- What it is: ${p.description}`,
    `- Target audience: ${p.audience}`,
    `- Goals: ${p.goals}`,
    `- Industry: ${p.industry}; pain points: ${p.painPoints}; competitors: ${p.competitors}`,
    `- Call to action: ${p.callToAction}; weekly posting frequency: ${p.weeklyFrequency}`,
    `- Available channels: ${p.channels.length ? p.channels.join(", ") : "(not given: suggest X and LinkedIn, the channels this app supports)"}`,
    `- Differentiation: ${p.differentiation || "(not given)"}`,
    `- Tone: ${p.tone || "(not given)"}`,
    `- Past marketing activity, in the user's words: ${p.pastActivity || "(none given)"}`,
  );
  if (plan) {
    const s = plan.strategy;
    const weekIdx = Math.min(s.weeks.length - 1, Math.floor((Date.now() - plan.createdAt.getTime()) / (7 * 864e5)));
    lines.push("", `Current strategy (made ${plan.createdAt.toISOString().slice(0, 10)}):`, `- ${s.summary}`, `- Positioning: ${s.positioning}`,
      `- Channels: ${s.channels.map((c) => `${c.channel} (${c.priority}, ${c.cadence})`).join("; ")}`,
      `- Content pillars: ${s.pillars.map((x) => x.name).join("; ")}`,
      ...(s.weeks[weekIdx] ? [`- This is ${s.weeks[weekIdx].week}: ${s.weeks[weekIdx].focus}`] : []));
  } else lines.push("", "Current strategy: none yet.");

  lines.push("", "RECENT RESULTS", recentResults(growth, now));
  if (tweets.length) {
    const recent = tweets.filter((t) => t.createdAt >= since30);
    const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);
    const best = [...tweets].sort((a, b) => engagement(b) - engagement(a)).slice(0, 3);
    lines.push(`- X: ${tweets.length} posts synced, ${recent.length} in the last 30 days. Average per post (last 30 days): ${avg(recent.map((t) => t.likeCount))} likes, ${avg(recent.map((t) => t.replyCount))} replies, ${avg(recent.map((t) => t.impressionCount))} impressions.`);
    for (const t of best) lines.push(`  - Best: "${clip(t.text.replace(/\s+/g, " "), 140)}" (${t.likeCount} likes, ${t.replyCount} replies, ${t.retweetCount} reposts, ${t.impressionCount} impressions)`);
  } else lines.push("- X: not connected or no posts synced. No X metrics.");
  if (liPosts.length) {
    const by = (s: string) => liPosts.filter((r) => r.status === s).length;
    lines.push(`- LinkedIn (last 30 days, via this app): ${by("posted")} posted, ${by("pending")} scheduled, ${by("failed")} failed, ${by("draft")} waiting for approval. LinkedIn engagement numbers are not available to this app.`);
    for (const r of liPosts.filter((x) => x.status === "posted").slice(0, 3)) lines.push(`  - Posted: "${clip((r.hook || r.text || "").replace(/\s+/g, " "), 120)}"`);
  } else lines.push("- LinkedIn: nothing posted through this app in the last 30 days.");
  if (tasks.length) {
    const done = tasks.filter((t) => t.status === "done").length;
    lines.push(`- Marketing tasks (last 14 days): ${done} of ${tasks.length} done.`);
  }
  const counts = Object.fromEntries(studio.map((s) => [s.status, Number(s.n)]));
  if (studio.length) lines.push(`- Content Studio: ${counts.draft ?? 0} drafts, ${counts.approved ?? 0} approved, ${counts.scheduled ?? 0} sent to the calendar.`);
  lines.push("", "RECENT TASKS (do not repeat):", ...(tasks.length ? tasks.slice(0, 20).map((t) => `- ${t.day} [${t.status}] ${t.channel}: ${t.title}`) : ["- none"]));
  lines.push("", `Today is ${localDay(tz)} (${tz}).`);
  return lines.join("\n");
}

// ---------- AI calls with usage limits ----------

export async function usageSummary(userId: string) {
  const month = `${utcDay().slice(0, 7)}-01`;
  const rows = await db.select().from(U).where(and(eq(U.userId, userId), gte(U.day, month)));
  const today = rows.find((r) => r.day === utcDay());
  return {
    callsToday: today?.calls ?? 0,
    usdMonth: rows.reduce((a, r) => a + r.usd, 0),
    tokensMonth: rows.reduce((a, r) => a + r.inputTokens + r.outputTokens, 0),
    limits: marketerLimits(),
  };
}

/** One model call: refused past the daily call limit or the monthly budget; tokens and estimated cost are recorded after. */
async function ai(userId: string, system: string, user: string, temperature = 0.6): Promise<string> {
  const limits = marketerLimits();
  const used = await usageSummary(userId);
  const stop = limitMessage(used, limits);
  if (stop) throw new MarketerError(stop, 429);
  // Count the call first, atomically, so parallel requests can't slip past the daily limit.
  const day = utcDay();
  await db.insert(U).values({ userId, day, calls: 1 }).onDuplicateKeyUpdate({ set: { calls: sql`${U.calls} + 1` } });
  const now = (await db.select({ calls: U.calls }).from(U).where(and(eq(U.userId, userId), eq(U.day, day))).limit(1))[0];
  if ((now?.calls ?? 0) > limits.dailyCalls) throw new MarketerError(limitMessage({ ...used, callsToday: limits.dailyCalls }, limits)!, 429);

  let r;
  try { r = await generateWithUsage(system, user, { temperature }); }
  catch (e) {
    console.error("marketer AI call failed", e instanceof Error ? e.message : e);
    throw new MarketerError("The AI didn't answer. Try again in a moment.", 502);
  }
  const usage = r.usage ?? { input: estimateTokens(system + user), output: estimateTokens(r.text) };
  const usd = costUsd(r.provider, usage);
  await db.update(U).set({
    inputTokens: sql`${U.inputTokens} + ${usage.input}`, outputTokens: sql`${U.outputTokens} + ${usage.output}`, usd: sql`${U.usd} + ${usd}`,
  }).where(and(eq(U.userId, userId), eq(U.day, day)));
  return r.text;
}

/** Calls the model, and once more if the answer doesn't parse. */
async function aiParsed<T>(userId: string, system: string, user: string, parse: (raw: string) => T | null, temperature?: number): Promise<T> {
  for (let i = 0; i < 2; i++) {
    const out = parse(await ai(userId, system, user, temperature));
    if (out) return out;
  }
  throw new MarketerError("The AI's answer was unusable. Try again.", 502);
}

// ---------- strategy ----------

export async function generateStrategy(userId: string, tz: string) {
  const ctx = await buildContext(userId, tz);
  const strategy = await aiParsed(userId, STRATEGY_SYSTEM, `${ctx}\n\nWrite the strategy.`, parseStrategy, 0.5);
  const id = randomUUID(), createdAt = new Date();
  await db.insert(PL).values({ id, userId, strategy, createdAt });
  return { id, createdAt, strategy };
}

// ---------- daily tasks ----------

export const tasksFor = (userId: string, day: string) =>
  db.select().from(T).where(and(eq(T.userId, userId), eq(T.day, day))).orderBy(T.createdAt);

/** Idempotent under concurrent page loads. A separate source protects these rows on regeneration. */
export async function ensureFixedTask(userId: string, tz: string, day: string, paid: boolean) {
  const [profile] = await db.select({ start: P.onboardingStart, completed: P.legacyCompleted })
    .from(P).where(eq(P.userId, userId));
  if (!profile) return;
  const step = fixedTask(profile.start ? localDay(tz, profile.start) : day, day, paid, profile.completed ?? []);
  if (!step) return;
  const existing = await tasksFor(userId, day);
  if (existing.some(t => t.source === "fixed") || existing.filter(t => t.source === "daily").length >= TASKS_PER_DAY) return;
  let done = step.done;
  if (!done && step.number === 2) {
    const d = schema.drafts;
    done = !!(await db.select({ id: d.id }).from(d).where(and(eq(d.userId, userId), eq(d.status, "posted"))).limit(1))[0];
  }
  if (!done && step.number === 3) {
    const l = schema.growthLinks;
    done = !!(await db.select({ id: l.id }).from(l).where(eq(l.userId, userId)).limit(1))[0];
  }
  await db.insert(T).values({
    id: randomUUID(), userId, day, dedupeKey: "fixed-" + step.number, source: "fixed",
    title: step.title, action: step.action, actionKind: "open", queries: [step.target],
    description: step.number <= 7 ? "First week · Day " + step.number : "Daily practice",
    priority: "high", channel: "LinkedIn", category: "custom", objective: step.title,
    status: done ? "done" : "todo", completedAt: done ? new Date() : null
  }).onDuplicateKeyUpdate({ set: { id: sql`${T.id}` } });
}

async function insertTasks(userId: string, day: string, list: TaskInput[], source: "daily" | "chat" | "manual") {
  for (const t of list) {
    // The unique (user, day, dedupe_key) index is the last guard: a duplicate is skipped, never added twice.
    await db.insert(T).values({ id: randomUUID(), userId, day, dedupeKey: dedupeKey(t.title, t.channel), source, ...t, queries: t.queries.length ? t.queries : null })
      .onDuplicateKeyUpdate({ set: { id: sql`${T.id}` } });
  }
}

/**
 * Today's tasks, generated once per day. The day is claimed with an INSERT first (primary key user+day),
 * so two tabs or a double click can't generate it twice. If generation fails, the claim is released.
 */
export async function ensureToday(userId: string, tz: string) {
  const day = localDay(tz);
  await ensureFixedTask(userId, tz, day, true);
  const existing = await tasksFor(userId, day);
  if (existing.some((t) => t.source === "daily")) return { day, tasks: existing, generated: false };
  const claimed = affected(await db.execute(sql`INSERT IGNORE INTO marketer_days (user_id, day, created_at) VALUES (${userId}, ${day}, UTC_TIMESTAMP())`));
  if (!claimed) return { day, tasks: existing, generated: false, busy: true };
  try {
    const ctx = await buildContext(userId, tz);
    const slots = TASKS_PER_DAY - existing.filter(t => t.source === "fixed").length;
    const tasks = await aiParsed(userId, TASKS_SYSTEM, `${ctx}\n\nPlan today's ${TASKS_PER_DAY} tasks.`, (raw) => {
      const t = uniqueTasks(parseTasks(raw, TASKS_PER_DAY), existing);
      return t.length >= slots ? t.slice(0, slots) : null;
    });
    await insertTasks(userId, day, tasks, "daily");
  } catch (e) {
    await db.delete(D).where(and(eq(D.userId, userId), eq(D.day, day)));
    throw e;
  }
  return { day, tasks: await tasksFor(userId, day), generated: true };
}

/**
 * "Regenerate plan": replaces today's unfinished daily missions with new ones. Done and skipped missions, and ones added
 * from chat, stay. The day row is re-claimed with a conditional UPDATE, so two regenerations can't run at once.
 */
export async function regenerateToday(userId: string, tz: string) {
  const day = localDay(tz);
  const lock = await db.execute(sql`UPDATE marketer_days SET created_at = UTC_TIMESTAMP()
    WHERE user_id = ${userId} AND day = ${day} AND created_at < UTC_TIMESTAMP() - INTERVAL 30 SECOND`);
  if (!affected(lock)) {
    const has = (await db.select({ d: D.day }).from(D).where(and(eq(D.userId, userId), eq(D.day, day))).limit(1))[0];
    if (!has) return ensureToday(userId, tz); // no plan yet today: this is the first one
    throw new MarketerError("A new plan is already being made. Wait a few seconds.", 409);
  }
  const existing = await tasksFor(userId, day);
  const replaced = existing.filter((t) => t.source === "daily" && t.status === "todo");
  const kept = existing.filter((t) => !replaced.includes(t));
  if (!replaced.length) throw new MarketerError("Every mission today is finished or added by you. Nothing to replace.", 409);
  const ctx = await buildContext(userId, tz);
  const avoid = existing.map((t) => `- ${t.channel}: ${t.title}`).join("\n");
  const fresh = await aiParsed(userId, TASKS_SYSTEM,
    `${ctx}\n\nThe user asked for a different plan for today. Plan ${replaced.length} new tasks (keep the category order, skip categories already done). Do not repeat these:\n${avoid}`,
    (raw) => {
      const t = uniqueTasks(parseTasks(raw, TASKS_PER_DAY), existing).slice(0, replaced.length);
      return t.length === replaced.length ? t : null;
    });
  // Generated first, swapped after: a failed AI call leaves today's plan as it was.
  await db.delete(T).where(and(eq(T.userId, userId), eq(T.day, day), eq(T.source, "daily"), eq(T.status, "todo")));
  await insertTasks(userId, day, uniqueTasks(fresh, kept), "daily");
  return { day, tasks: await tasksFor(userId, day), generated: true };
}

/** Adds one task to today's plan (from chat or by hand). Refused when it duplicates one already there. */
export async function addTask(userId: string, tz: string, task: TaskInput, source: "chat" | "manual") {
  const day = localDay(tz);
  const existing = await tasksFor(userId, day);
  if (existing.length >= MAX_TASKS_PER_DAY) throw new MarketerError(`Today's plan already has ${MAX_TASKS_PER_DAY} tasks.`, 409);
  if (!uniqueTasks([task], existing).length) throw new MarketerError("That task is already on today's plan.", 409);
  await insertTasks(userId, day, [task], source);
  return tasksFor(userId, day);
}

export async function setTaskStatus(userId: string, id: string, status: "todo" | "done" | "skipped", fixedOnly = false) {
  const r = await db.update(T).set({ status, completedAt: status === "done" ? new Date() : null }).where(and(eq(T.id, id), eq(T.userId, userId),
    fixedOnly ? eq(T.source, "fixed") : undefined,
    status === "skipped" ? sql`${T.source} <> 'fixed'` : undefined));
  if (!affected(r)) throw new MarketerError("Task not found.", 404);
}

// ---------- chat ----------

export async function chatHistory(userId: string, limit = 40) {
  const rows = await db.select().from(M).where(eq(M.userId, userId)).orderBy(desc(M.createdAt)).limit(limit);
  return rows.reverse().map((r) => ({ id: r.id, role: r.role as "user" | "assistant", content: r.content, actions: (r.actions as ChatAction[] | null) ?? [], createdAt: r.createdAt }));
}

export async function chat(userId: string, tz: string, message: string) {
  const [ctx, history] = await Promise.all([buildContext(userId, tz), chatHistory(userId, CHAT_HISTORY)]);
  const convo = history.map((h) => `${h.role === "user" ? "User" : "You"}: ${clip(h.content, 1500)}`).join("\n\n");
  const user = `${ctx}\n\n${convo ? `CONVERSATION SO FAR:\n${convo}\n\n` : ""}User's new message:\n${message}`;
  const answer = await aiParsed(userId, CHAT_SYSTEM, user, parseChat);
  // Saved only after a good answer, so a failed call leaves no half-conversation behind.
  const t0 = Date.now();
  const userRow = { id: randomUUID(), userId, role: "user", content: message, actions: null, createdAt: new Date(t0) };
  const botRow = { id: randomUUID(), userId, role: "assistant", content: answer.reply, actions: answer.actions, createdAt: new Date(t0 + 1000) };
  await db.insert(M).values([userRow, botRow]);
  return { id: botRow.id, ...answer, createdAt: botRow.createdAt };
}

export async function clearChat(userId: string) {
  await db.delete(M).where(eq(M.userId, userId));
}

// ---------- content ----------

export async function draftContent(userId: string, tz: string, input: { kind: ContentKind; channel: string; brief: string; source?: string }) {
  const ctx = await buildContext(userId, tz);
  const user = `${ctx}\n\nWrite a ${input.kind} for ${input.channel}.\nBrief: ${input.brief}${input.source ? `\n\nThe post being replied to:\n"""\n${input.source}\n"""` : ""}`;
  let d = await aiParsed(userId, DRAFT_SYSTEM, user, parseDraft);
  // Over the channel's limit (e.g. a 400-character X post): ask once for a shorter version, keep whichever fits.
  const tooLong = contentIssues(d.text, input.channel, input.kind).find((i) => i.includes("allows"));
  if (tooLong) {
    const shorter = await aiParsed(userId, DRAFT_SYSTEM, `${user}\n\nYour previous draft was too long (${tooLong}) Rewrite it shorter, same angle:\n"""\n${d.text}\n"""`, parseDraft).catch(() => null);
    if (shorter && !contentIssues(shorter.text, input.channel, input.kind).some((i) => i.includes("allows"))) d = shorter;
  }
  return { ...d, issues: contentIssues(d.text, input.channel, input.kind) };
}

export async function listContent(userId: string) {
  const sp = schema.scheduledPosts;
  return db.select({ c: C, post: { status: sp.status, scheduledAt: sp.scheduledAt, urn: sp.linkedinPostUrn, error: sp.lastError }, taskTitle: T.title })
    .from(C).leftJoin(sp, and(eq(sp.id, C.scheduledPostId), eq(sp.userId, userId)))
    .leftJoin(T, and(eq(T.id, C.taskId), eq(T.userId, userId)))
    .where(eq(C.userId, userId)).orderBy(desc(C.updatedAt)).limit(100);
}

export async function saveContent(userId: string, v: {
  kind: ContentKind; channel: string; title: string; text: string; taskId?: string | null; source: "task" | "chat" | "studio"; sourceNote?: string | null;
}) {
  const id = randomUUID();
  await db.insert(C).values({
    id, userId, kind: v.kind, channel: v.channel, title: v.title, text: v.text, taskId: v.taskId ?? null, status: "draft",
    source: v.source, sourceNote: v.sourceNote?.slice(0, 4000) || null,
  });
  return id;
}

/** The facts the pre-publish checks compare numbers against: the profile as the user wrote it. */
export const profileFacts = (p: Profile | null) =>
  p ? [p.businessName, p.website, p.description, p.audience, p.goals, p.differentiation, p.pastActivity].join("\n") : "";

/** Content Studio's week strip: the next 7 local days, each with what the publishing queue holds for it. */
export async function weekStrip(userId: string, tz: string, slots: { days: number[]; time: string } | null) {
  const sp = schema.scheduledPosts;
  const from = new Date(Date.now() - 864e5), to = new Date(Date.now() + 8 * 864e5);
  const rows = await db.select({ status: sp.status, at: sp.scheduledAt }).from(sp)
    .where(and(eq(sp.userId, userId), gte(sp.scheduledAt, from), sql`${sp.scheduledAt} < ${to}`));
  const today = localDay(tz);
  const days = Array.from({ length: 7 }, (_, i) => localDay(tz, new Date(Date.now() + i * 864e5)));
  const dow = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
  return days.map((day) => ({
    day, today: day === today, slot: (slots ?? { days: [2, 3, 4] }).days.includes(dow(day)),
    posts: rows.filter((r) => localDay(tz, r.at) === day).map((r) => ({ status: r.status, at: r.at.toISOString() })),
  }));
}

/**
 * The approval panel's "Approve & schedule": the user ticked "I checked names, claims and context" and clicked.
 * The approval covers exactly `text` (refused if the stored text differs), then the post goes to the publishing queue.
 */
export async function approveAndSchedule(userId: string, tz: string, slots: Parameters<typeof nextFreeSlot>[1], id: string, text: string, when: { type: "next" } | { type: "at"; local: string }) {
  const r = await db.update(C).set({ status: "approved", approvedAt: new Date() })
    .where(and(eq(C.id, id), eq(C.userId, userId), eq(C.status, "draft"), eq(C.text, text)));
  if (!affected(r)) {
    const c = (await db.select({ status: C.status, text: C.text }).from(C).where(and(eq(C.id, id), eq(C.userId, userId))).limit(1))[0];
    if (!c) throw new MarketerError("Not found.", 404);
    if (c.text !== text) throw new MarketerError("Save your edits first, then approve.", 409);
    if (c.status !== "approved") throw new MarketerError("Refresh: this item changed.", 409);
  }
  return scheduleContent(userId, tz, slots, id, when);
}

const editable = (userId: string, id: string) => and(eq(C.id, id), eq(C.userId, userId), inArray(C.status, ["draft", "approved"]));

/** Any edit sends it back to draft: an approval covers exactly the text that was approved. */
export async function updateContent(userId: string, id: string, v: { title?: string; text?: string }) {
  const r = await db.update(C).set({ ...v, status: "draft", approvedAt: null, updatedAt: new Date() }).where(editable(userId, id));
  if (!affected(r)) throw new MarketerError("This item was already sent to the calendar and can't be edited here. Edit it in your Queue.", 409);
}

/** Only the user's own Approve click calls this. */
export async function approveContent(userId: string, id: string, approve: boolean) {
  const r = await db.update(C).set(approve ? { status: "approved", approvedAt: new Date() } : { status: "draft", approvedAt: null })
    .where(and(eq(C.id, id), eq(C.userId, userId), eq(C.status, approve ? "draft" : "approved")));
  if (!affected(r)) throw new MarketerError("Refresh: this item changed.", 409);
}

export async function deleteContent(userId: string, id: string) {
  await db.delete(C).where(and(eq(C.id, id), eq(C.userId, userId)));
}

/**
 * Puts an approved LinkedIn post in the publishing calendar (the Queue), with the approval the user gave it in Content Studio.
 * This only schedules: the publish worker sends it at that time, and the Queue shows whether LinkedIn accepted it.
 */
export async function scheduleContent(userId: string, tz: string, slots: Parameters<typeof nextFreeSlot>[1], id: string, when: { type: "next" } | { type: "at"; local: string }) {
  const c = (await db.select().from(C).where(and(eq(C.id, id), eq(C.userId, userId))).limit(1))[0];
  if (!c) throw new MarketerError("Not found.", 404);
  if (c.status === "scheduled") throw new MarketerError("Already in your calendar.", 409);
  if (c.status !== "approved" || !c.approvedAt) throw new MarketerError("Approve this post first. Only approved content goes to the calendar.", 409);
  if (c.channel !== "LinkedIn" || c.kind !== "post") throw new MarketerError("Only LinkedIn posts can be scheduled here. Copy it to post on other channels yourself.", 400);
  const issues = contentIssues(c.text, c.channel, "post");
  if (issues.length) throw new MarketerError(`Fix this first: ${issues.join(" ")}`, 400);

  const at = when.type === "next" ? await nextFreeSlot(userId, slots, tz) : localToUtc(when.local, tz);
  if (!at) throw new MarketerError(when.type === "next" ? "No free slot found. Edit your slots in the Queue." : "Pick a valid date and time.");
  if (at.getTime() < Date.now() - 60e3) throw new MarketerError("Pick a time in the future.");
  if (at.getTime() > Date.now() + 365 * 864e5) throw new MarketerError("Pick a time within the next year.");
  const li = await linkedinStatus(userId);
  if (!li.connected) throw new MarketerError("Connect LinkedIn first.", 409);
  if (li.expired || (li.expiresAt && li.expiresAt <= at)) throw new MarketerError("Your LinkedIn connection expires before then. Reconnect LinkedIn first.", 409);

  const draftId = randomUUID(), postId = randomUUID();
  const { hook, body } = splitPlain(c.text);
  class Changed extends Error {}
  try {
    await db.transaction(async (tx) => {
      // Claim the studio item first: if it was edited (status draft) or scheduled meanwhile, nothing is queued.
      if (!affected(await tx.update(C).set({ status: "scheduled", scheduledPostId: postId, updatedAt: new Date() })
        .where(and(eq(C.id, id), eq(C.userId, userId), eq(C.status, "approved"), eq(C.text, c.text))))) throw new Changed();
      await tx.insert(schema.drafts).values({
        id: draftId, userId, format: null, hook, body, status: "scheduled", approvedAt: c.approvedAt,
        sourceText: `AI Marketer: ${c.title || "post"}`.slice(0, 4000), finalText: c.text,
      });
      const ids = [...c.text.matchAll(/\/r\/([0-9a-f-]{36})/gi)]
        .map(m => m[1]).filter(link => c.text.includes(tracking(link)));
      if (ids.length) {
        const l = schema.growthLinks;
        await tx.update(l).set({ draftId }).where(and(eq(l.userId, userId), inArray(l.id, ids), sql`${l.draftId} IS NULL`));
      }
      await tx.insert(schema.scheduledPosts).values({ id: postId, draftId, userId, scheduledAt: at });
    });
  } catch (e) {
    if (e instanceof Changed) throw new MarketerError("This post changed since you approved it. Approve it again.", 409);
    throw e;
  }
  return { scheduledAt: at, scheduledPostId: postId };
}
