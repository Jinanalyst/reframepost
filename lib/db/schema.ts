import { mysqlTable, varchar, text, json, timestamp, int, date, primaryKey, index } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: varchar("id", { length: 36 }).primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  plan: varchar("plan", { length: 20 }),
  paidAt: timestamp("paid_at"),
  polarOrderId: varchar("polar_order_id", { length: 64 }),
  voiceSamples: json("voice_samples").$type<string[]>(),
  slots: json("slots").$type<{ days: number[]; time: string }>(),
  timezone: varchar("timezone", { length: 64 }).default("UTC"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const drafts = mysqlTable("drafts", {
  id: varchar("id", { length: 36 }).primaryKey(),
  userId: varchar("user_id", { length: 36 }).notNull(),
  sourceText: text("source_text").notNull(),
  sourceUrl: varchar("source_url", { length: 500 }),
  outputs: json("outputs").$type<{ story: string; insight: string; short: string }>(),
  finalText: text("final_text"),
  status: varchar("status", { length: 20 }).notNull().default("draft"), // draft|scheduled|posting|posted|failed
  scheduledAt: timestamp("scheduled_at"),
  postedAt: timestamp("posted_at"),
  attempts: int("attempts").notNull().default(0),
  error: varchar("error", { length: 255 }),
  linkedinPostUrn: varchar("linkedin_post_urn", { length: 128 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [index("drafts_user_idx").on(t.userId), index("drafts_due_idx").on(t.status, t.scheduledAt)]);

export const linkedinAccounts = mysqlTable("linkedin_accounts", {
  userId: varchar("user_id", { length: 36 }).primaryKey(),
  personUrn: varchar("person_urn", { length: 128 }).notNull(),
  accessTokenEnc: text("access_token_enc").notNull(),
  expiresAt: timestamp("expires_at"),
  connectedAt: timestamp("connected_at").defaultNow().notNull(),
});

export const usage = mysqlTable("usage", {
  key: varchar("key", { length: 128 }).notNull(), // user:<id> or ip:<ip>
  day: date("day", { mode: "string" }).notNull(),
  count: int("count").notNull().default(0),
}, (t) => [primaryKey({ columns: [t.key, t.day] })]);

export const webhookEvents = mysqlTable("webhook_events", {
  id: varchar("id", { length: 128 }).primaryKey(),
  receivedAt: timestamp("received_at").defaultNow().notNull(),
});
