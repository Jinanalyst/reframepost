import type { Format } from "../ai/formats"; // relative: drizzle-kit also loads this file
import { mysqlTable, varchar, text, json, timestamp, datetime, int, double, boolean, date, char, primaryKey, index, uniqueIndex, customType } from "drizzle-orm/mysql-core";

// New tables use DATETIME holding UTC (Drizzle writes/reads them as UTC strings), so no
// session time-zone or MariaDB TIMESTAMP auto-update surprises.
const utc = (name: string) => datetime(name, { mode: "date" });
/** Up to 16 MB of raw bytes. */
const mediumblob = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "mediumblob" });

/** A photo attached to one of the user's X posts (type "photo" only). The URL is always https://pbs.twimg.com/... */
export type TweetPhoto = { key: string; url: string; alt?: string };

export const users = mysqlTable("users", {
  id: varchar("id", { length: 36 }).primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  role: varchar("role", { length: 10 }).notNull().default("user"), // user|admin (kept in sync with ADMIN_EMAILS)
  plan: varchar("plan", { length: 20 }),
  paidAt: timestamp("paid_at"),
  polarOrderId: varchar("polar_order_id", { length: 64 }),
  voiceSamples: json("voice_samples").$type<import("../voice").SavedVoice>(),
  slots: json("slots").$type<{ days: number[]; time: string }>(),
  timezone: varchar("timezone", { length: 64 }).default("UTC"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * One LinkedIn post. It can be published only while approved_at is set: only the user's own "Approve & schedule"
 * (or "Approve & post now") click sets it, and any change to the content clears it. Legacy rows (before hook/body) only have final_text.
 */
export const drafts = mysqlTable("drafts", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 }).notNull(),
  tweetId: varchar("tweet_id", { length: 32 }),
  format: varchar("format", { length: 10 }), // story|insight|list|contrarian|short ("contrarian" is exactly 10)
  hook: text("hook"),
  body: text("body"),
  status: varchar("status", { length: 20 }).notNull().default("draft"), // draft|scheduled|posted|failed
  approvedAt: utc("approved_at"), // null = draft: never approved, or changed since it was approved
  sourceText: text("source_text").notNull(),
  // Legacy columns, still read for rows created before scheduled_posts existed.
  sourceUrl: varchar("source_url", { length: 500 }),
  outputs: json("outputs").$type<Partial<Record<Format, string>>>(), // drafts made before List/Contrarian have 3 keys
  finalText: text("final_text"),
  scheduledAt: timestamp("scheduled_at"),
  postedAt: timestamp("posted_at"),
  attempts: int("attempts").notNull().default(0),
  error: varchar("error", { length: 255 }),
  linkedinPostUrn: varchar("linkedin_post_urn", { length: 128 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [index("drafts_user_idx").on(t.userId), index("drafts_due_idx").on(t.status, t.scheduledAt)]);

export const scheduledPosts = mysqlTable("scheduled_posts", {
  id: varchar("id", { length: 36 }).primaryKey(),
  draftId: varchar("draft_id", { length: 36 }).notNull(),
  userId: varchar("user_id", { length: 36 }).notNull(),
  channel: varchar("channel", { length: 20 }).notNull().default("linkedin"), // the platform; only linkedin today
  scheduledAt: utc("scheduled_at").notNull(),
  // draft|pending|processing|posted|failed|cancelled. Only pending auto rows are claimed; draft = waiting for approval
  status: varchar("status", { length: 20 }).notNull().default("pending"),
  mode: varchar("mode", { length: 10 }).notNull().default("auto"), // auto = API publishes it; manual = the user posts it and records the result
  attempts: int("attempts").notNull().default(0),
  nextAttemptAt: utc("next_attempt_at"), // set by retry backoff; due = COALESCE(next_attempt_at, scheduled_at)
  claimToken: varchar("claim_token", { length: 36 }),
  lockedAt: utc("locked_at"),
  linkedinPostUrn: varchar("linkedin_post_urn", { length: 128 }),
  postUrl: varchar("post_url", { length: 500 }), // link to the published post, when known
  lastError: varchar("last_error", { length: 500 }),
  postedAt: utc("posted_at"),
  cancelledAt: utc("cancelled_at"),
  createdAt: utc("created_at").notNull().$defaultFn(() => new Date()),
}, (t) => [
  uniqueIndex("scheduled_posts_draft_uq").on(t.draftId),
  index("scheduled_posts_due_idx").on(t.status, t.scheduledAt),
  index("scheduled_posts_user_idx").on(t.userId),
  index("scheduled_posts_claim_idx").on(t.claimToken),
]);

/** Publishing log: scheduled, rescheduled, cancelled, every publish attempt and its outcome, manual results. */
export const publishEvents = mysqlTable("publish_events", {
  id: varchar("id", { length: 36 }).primaryKey(),
  scheduledPostId: varchar("scheduled_post_id", { length: 36 }).notNull(),
  userId: varchar("user_id", { length: 36 }).notNull(),
  event: varchar("event", { length: 20 }).notNull(), // scheduled|rescheduled|cancelled|posted|retry|failed|interrupted|unapproved|manual_posted
  attempt: int("attempt"),
  message: varchar("message", { length: 500 }),
  createdAt: utc("created_at").notNull().$defaultFn(() => new Date()),
}, (t) => [index("publish_events_post_idx").on(t.scheduledPostId, t.createdAt)]);

/**
 * Image files for a draft, kept in MySQL so they survive redeploys until publish time (they go to LinkedIn only then).
 * Deleted 7 days after the post goes out, or when the scheduled post is cancelled/removed.
 */
export const postImages = mysqlTable("post_images", {
  id: varchar("id", { length: 36 }).primaryKey(),
  draftId: varchar("draft_id", { length: 36 }).notNull(),
  userId: varchar("user_id", { length: 36 }).notNull(),
  position: int("position").notNull(), // 0-3, order in the post
  mime: varchar("mime", { length: 20 }).notNull(), // image/jpeg | image/png, sniffed from the bytes
  altText: varchar("alt_text", { length: 1000 }).notNull().default(""),
  bytes: int("bytes").notNull(),
  data: mediumblob("data").notNull(),
  createdAt: utc("created_at").notNull().$defaultFn(() => new Date()),
}, (t) => [index("post_images_draft_idx").on(t.draftId, t.position), index("post_images_created_idx").on(t.createdAt)]);

export const linkedinAccounts = mysqlTable("linkedin_accounts", {
  userId: varchar("user_id", { length: 36 }).primaryKey(),
  memberUrn: varchar("person_urn", { length: 128 }).notNull(), // urn:li:person:<sub>
  accessTokenEnc: text("access_token_enc").notNull(),
  expiresAt: timestamp("expires_at"),
  name: varchar("name", { length: 255 }),
  connectedAt: timestamp("connected_at").defaultNow().notNull(),
});

export const xAccounts = mysqlTable("x_accounts", {
  userId: varchar("user_id", { length: 36 }).primaryKey(),
  xUserId: varchar("x_user_id", { length: 32 }).notNull(),
  username: varchar("username", { length: 64 }).notNull(),
  accessTokenEnc: text("access_token_enc").notNull(),
  refreshTokenEnc: text("refresh_token_enc"),
  expiresAt: utc("expires_at"),
  lastSyncedAt: utc("last_synced_at"),
  newestTweetId: varchar("newest_tweet_id", { length: 32 }),
  scopes: varchar("scopes", { length: 255 }), // granted OAuth scopes (space-separated); null = connected before this was stored
  lastError: varchar("last_error", { length: 255 }),
  connectedAt: utc("connected_at").notNull().$defaultFn(() => new Date()),
}, (t) => [index("x_accounts_sync_idx").on(t.lastSyncedAt)]);

export const tweets = mysqlTable("tweets", {
  id: varchar("id", { length: 32 }).primaryKey(), // X tweet id
  userId: varchar("user_id", { length: 36 }).notNull(),
  text: text("text").notNull(),
  createdAt: utc("created_at").notNull(),
  likeCount: int("like_count").notNull().default(0),
  retweetCount: int("retweet_count").notNull().default(0),
  replyCount: int("reply_count").notNull().default(0),
  quoteCount: int("quote_count").notNull().default(0),
  bookmarkCount: int("bookmark_count").notNull().default(0),
  impressionCount: int("impression_count").notNull().default(0),
  score: double("score").notNull().default(0),
  used: boolean("used").notNull().default(false),
  media: json("media").$type<TweetPhoto[]>(), // photos only; null for tweets synced before image support
  fetchedAt: utc("fetched_at").notNull().$defaultFn(() => new Date()),
}, (t) => [index("tweets_user_score_idx").on(t.userId, t.score)]);

export const apiUsage = mysqlTable("api_usage", {
  userId: varchar("user_id", { length: 36 }).notNull(),
  month: char("month", { length: 7 }).notNull(), // YYYY-MM (UTC)
  xTweetsRead: int("x_tweets_read").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.userId, t.month] })]);

export const usage = mysqlTable("usage", {
  key: varchar("key", { length: 128 }).notNull(), // user:<id>, ip:<ip>, xsync:<id>
  day: date("day", { mode: "string" }).notNull(),
  count: int("count").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.key, t.day] })]);

export const webhookEvents = mysqlTable("webhook_events", {
  id: varchar("id", { length: 128 }).primaryKey(),
  receivedAt: timestamp("received_at").defaultNow().notNull(),
});

// ---------- X Autopilot (admin only) ----------

/** One brand the admin posts for on X. Times are wall-clock "HH:MM" in `timezone`; post_times holds posts_per_day of them. */
export const autopilotProjects = mysqlTable("autopilot_projects", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 }).notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  website: varchar("website", { length: 255 }).notNull().default(""),
  brief: text("brief").notNull(),
  audience: text("audience").notNull(),
  tone: text("tone").notNull(),
  neverSay: json("never_say").$type<string[]>().notNull(),
  statusNote: text("status_note").notNull(),
  timezone: varchar("timezone", { length: 64 }).notNull().default("Asia/Seoul"),
  postTimes: json("post_times").$type<string[]>().notNull(),
  postsPerDay: int("posts_per_day").notNull().default(2),
  active: boolean("active").notNull().default(true),
  createdAt: utc("created_at").notNull().$defaultFn(() => new Date()),
}, (t) => [index("autopilot_projects_user_idx").on(t.userId)]);

/**
 * One X post. States: draft | approved | publishing | posted | failed | needs_check.
 * Only approved rows (approved_at set) are ever claimed; any edit sends the row back to draft.
 */
export const autopilotPosts = mysqlTable("autopilot_posts", {
  id: varchar("id", { length: 36 }).primaryKey(),
  projectId: varchar("project_id", { length: 36 }).notNull(),
  userId: varchar("user_id", { length: 36 }).notNull(),
  kind: varchar("kind", { length: 12 }).notNull().default("import"), // build|explain|question|product|import
  text: text("text").notNull(),
  status: varchar("status", { length: 12 }).notNull().default("draft"),
  scheduledAt: utc("scheduled_at"),
  approvedAt: utc("approved_at"),
  claimToken: varchar("claim_token", { length: 36 }),
  lockedAt: utc("locked_at"),
  xPostId: varchar("x_post_id", { length: 40 }),
  xUrl: varchar("x_url", { length: 255 }),
  dryRun: boolean("dry_run").notNull().default(false), // "posted" in test mode: nothing went to X
  costUsd: double("cost_usd").notNull().default(0),
  error: varchar("error", { length: 500 }),
  postedAt: utc("posted_at"),
  likeCount: int("like_count"),
  replyCount: int("reply_count"),
  repostCount: int("repost_count"),
  viewCount: int("view_count"),
  metricsAt: utc("metrics_at"),
  createdAt: utc("created_at").notNull().$defaultFn(() => new Date()),
}, (t) => [
  index("autopilot_posts_due_idx").on(t.status, t.scheduledAt),
  index("autopilot_posts_project_idx").on(t.projectId, t.status),
  index("autopilot_posts_claim_idx").on(t.claimToken),
]);

/** Optional image for a post (JPG/PNG ≤ 5 MB), uploaded to X only at publish time. */
export const autopilotImages = mysqlTable("autopilot_images", {
  postId: varchar("post_id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 }).notNull(),
  name: varchar("name", { length: 255 }).notNull().default(""),
  mime: varchar("mime", { length: 20 }).notNull(),
  altText: varchar("alt_text", { length: 1000 }).notNull().default(""),
  bytes: int("bytes").notNull(),
  data: mediumblob("data").notNull(),
  createdAt: utc("created_at").notNull().$defaultFn(() => new Date()),
});

/** Per admin: the "Pause everything" switch, why it is paused, rate limit and the spending-cap notice. */
export const autopilotSettings = mysqlTable("autopilot_settings", {
  userId: varchar("user_id", { length: 36 }).primaryKey(),
  paused: boolean("paused").notNull().default(false),
  pauseReason: varchar("pause_reason", { length: 500 }),
  rateLimitedUntil: utc("rate_limited_until"),
  rateLimitReason: varchar("rate_limit_reason", { length: 500 }),
  notice: varchar("notice", { length: 500 }),
});

/** Estimated X spend per month (UTC), reserved before each post. Test mode spend is kept apart. */
export const autopilotSpend = mysqlTable("autopilot_spend", {
  userId: varchar("user_id", { length: 36 }).notNull(),
  month: char("month", { length: 7 }).notNull(),
  usd: double("usd").notNull().default(0),
  testUsd: double("test_usd").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.userId, t.month] })]);

export const growthProfiles=mysqlTable("growth_profiles",{
 userId:varchar("user_id",{length:36}).primaryKey(),
 profile:json("profile").$type<import("../growth").Profile>().notNull(),
 started:utc("started").notNull(),completed:json("completed").$type<number[]>().notNull()
});
export const growthLinks=mysqlTable("growth_links",{
 id:varchar("id",{length:36}).primaryKey(),userId:varchar("user_id",{length:36}).notNull(),
 draftId:varchar("draft_id",{length:36}),title:varchar("title",{length:200}).notNull(),
 destination:text("destination").notNull(),created:utc("created").notNull()
},t=>[index("growth_owner").on(t.userId,t.created)]);
export const growthEvents=mysqlTable("growth_events",{
 id:varchar("id",{length:64}).primaryKey(),userId:varchar("user_id",{length:36}).notNull(),
 linkId:varchar("link_id",{length:36}).notNull(),kind:varchar("kind",{length:32}).notNull(),
 amount:int("amount").notNull(),visitor:varchar("visitor",{length:64}),at:utc("at_time").notNull()
},t=>[index("growth_period").on(t.userId,t.at)]);
export const growthReports=mysqlTable("growth_reports",{
 key:varchar("cache_key",{length:120}).primaryKey(),content:json("content").$type<string[]>().notNull()
});

// ---------- AI Marketer (every paid user) ----------

/** What the AI Marketer knows about the user's business. Filled once, read on every AI call. */
export const marketerProfiles = mysqlTable("marketer_profiles", {
  userId: varchar("user_id", { length: 36 }).primaryKey(),
  businessName: varchar("business_name", { length: 500 }).notNull().default(""),
  website: varchar("website", { length: 500 }).notNull().default(""),
  onboardingStart: utc("onboarding_start"),
  legacyCompleted: json("legacy_completed").$type<number[]>(),
  industry: varchar("industry", { length: 500 }).notNull().default(""),
  painPoints: varchar("pain_points", { length: 500 }).notNull().default(""),
  competitors: varchar("competitors", { length: 500 }).notNull().default(""),
  callToAction: varchar("call_to_action", { length: 500 }).notNull().default(""),
  weeklyFrequency: varchar("weekly_frequency", { length: 1 }).notNull().default(""),
  description: text("description").notNull(), // what it is and what it does
  audience: text("audience").notNull(),
  goals: text("goals").notNull(),
  channels: json("channels").$type<string[]>().notNull(),
  differentiation: text("differentiation").notNull(),
  tone: varchar("tone", { length: 255 }).notNull().default(""),
  pastActivity: text("past_activity").notNull(), // what they've tried and how it went, in their words
  updatedAt: utc("updated_at").notNull().$defaultFn(() => new Date()),
});

/** One generated marketing strategy. The newest row is the current one; older rows are history. */
export const marketerPlans = mysqlTable("marketer_plans", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 }).notNull(),
  strategy: json("strategy").notNull(), // lib/marketer/core.ts Strategy
  createdAt: utc("created_at").notNull().$defaultFn(() => new Date()),
}, (t) => [index("marketer_plans_user_idx").on(t.userId, t.createdAt)]);

/** One daily marketing task. `day` is the user's local date; (user, day, dedupe_key) is unique, so a task is never added twice. */
export const marketerTasks = mysqlTable("marketer_tasks", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 }).notNull(),
  day: date("day", { mode: "string" }).notNull(),
  dedupeKey: varchar("dedupe_key", { length: 191 }).notNull(),
  category: varchar("category", { length: 20 }).notNull(), // opportunities|educate|engage|promote|review|custom
  title: varchar("title", { length: 200 }).notNull(),
  description: text("description").notNull(),
  objective: varchar("objective", { length: 255 }).notNull(),
  priority: varchar("priority", { length: 8 }).notNull(), // high|medium|low
  channel: varchar("channel", { length: 40 }).notNull(),
  action: text("action").notNull(), // suggested action, one or two sentences
  actionKind: varchar("action_kind", { length: 20 }).notNull(), // draft_post|draft_reply|research|review
  queries: json("queries").$type<string[]>(), // search terms for research tasks
  status: varchar("status", { length: 8 }).notNull().default("todo"), // todo|done|skipped
  completedAt: utc("completed_at"),
  source: varchar("source", { length: 8 }).notNull().default("daily"), // daily|chat|manual
  createdAt: utc("created_at").notNull().$defaultFn(() => new Date()),
}, (t) => [uniqueIndex("marketer_tasks_day_uq").on(t.userId, t.day, t.dedupeKey), index("marketer_tasks_user_idx").on(t.userId, t.day)]);

/** Claimed before the daily tasks are generated, so two tabs never generate the same day twice. */
export const marketerDays = mysqlTable("marketer_days", {
  userId: varchar("user_id", { length: 36 }).notNull(),
  day: date("day", { mode: "string" }).notNull(),
  createdAt: utc("created_at").notNull().$defaultFn(() => new Date()),
}, (t) => [primaryKey({ columns: [t.userId, t.day] })]);

/** AI Marketer chat history (role user|assistant). Assistant rows keep the actions it offered. */
export const marketerMessages = mysqlTable("marketer_messages", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 }).notNull(),
  role: varchar("role", { length: 10 }).notNull(),
  content: text("content").notNull(),
  actions: json("actions"),
  createdAt: utc("created_at").notNull().$defaultFn(() => new Date()),
}, (t) => [index("marketer_messages_user_idx").on(t.userId, t.createdAt)]);

/**
 * Content Studio: saved drafts. States: draft | approved | scheduled.
 * Only the user's Approve click sets approved_at; any edit clears it. "Add to calendar" needs an approved LinkedIn post.
 */
export const marketerContent = mysqlTable("marketer_content", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 }).notNull(),
  taskId: varchar("task_id", { length: 36 }),
  source: varchar("source", { length: 10 }).notNull().default("studio"), // task|chat|studio: where the draft was written
  sourceNote: text("source_note"), // the brief, or the post being replied to (shown above the draft)
  kind: varchar("kind", { length: 10 }).notNull(), // post|reply|thread|email|other
  channel: varchar("channel", { length: 40 }).notNull(),
  title: varchar("title", { length: 200 }).notNull().default(""),
  text: text("text").notNull(),
  status: varchar("status", { length: 10 }).notNull().default("draft"),
  approvedAt: utc("approved_at"),
  scheduledPostId: varchar("scheduled_post_id", { length: 36 }), // the LinkedIn queue row it created
  createdAt: utc("created_at").notNull().$defaultFn(() => new Date()),
  updatedAt: utc("updated_at").notNull().$defaultFn(() => new Date()),
}, (t) => [index("marketer_content_user_idx").on(t.userId, t.updatedAt)]);

/** AI Marketer usage per user per UTC day: calls, tokens and estimated cost. The limits read this table. */
export const marketerUsage = mysqlTable("marketer_usage", {
  userId: varchar("user_id", { length: 36 }).notNull(),
  day: date("day", { mode: "string" }).notNull(),
  calls: int("calls").notNull().default(0),
  inputTokens: int("input_tokens").notNull().default(0),
  outputTokens: int("output_tokens").notNull().default(0),
  usd: double("usd").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.userId, t.day] })]);
