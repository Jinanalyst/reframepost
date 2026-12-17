import { and, desc, eq, isNull, lt, or, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";
import { photosFromX } from "@/lib/image-check";
import { logCall } from "@/lib/calls";

const { xAccounts, tweets, apiUsage } = schema;
export const X_SCOPES = "tweet.read users.read offline.access";
/**
 * Admin only (X Autopilot): read scopes plus posting. The media upload scope is "media.write": X's authorize page
 * rejects unknown scopes such as "media" ("You weren't able to give access to the App"). X_MEDIA_SCOPE overrides it.
 */
export const xWriteScopes = () => `${X_SCOPES} tweet.write ${process.env.X_MEDIA_SCOPE?.trim() || "media.write"}`;
/** Does a granted scope string allow creating posts with images? */
export const canPost = (scopes: string | null | undefined) => {
  const s = new Set((scopes ?? "").split(/\s+/));
  return s.has("tweet.write") && (s.has("media") || s.has("media.write"));
};
export const X_COST_PER_READ = 0.005; // USD, pay-per-use estimate
export const MANUAL_SYNCS_PER_DAY = 3;
const API = "https://api.x.com/2";

export class XError extends Error {
  constructor(msg: string, public disconnected = false, public rateLimited = false) { super(msg); }
}
export const xRedirectUri = () => `${process.env.NEXT_PUBLIC_SITE_URL}/api/x/callback`;

/** Token endpoint call. Confidential clients (X "Web App") authenticate with Basic auth. */
export async function xToken(params: Record<string, string>) {
  const id = process.env.X_CLIENT_ID!, secret = process.env.X_CLIENT_SECRET;
  const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded" };
  if (secret) headers.Authorization = `Basic ${Buffer.from(`${encodeURIComponent(id)}:${encodeURIComponent(secret)}`).toString("base64")}`;
  const res = await fetch(`${API}/oauth2/token`, { method: "POST", headers, body: new URLSearchParams({ ...params, client_id: id }) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new XError(`X token error ${res.status}: ${j.error_description || j.error || "unknown"}`, res.status === 400 || res.status === 401);
  return j as XTokens;
}

type XTokens = { access_token: string; refresh_token?: string; expires_in?: number; scope?: string };
export function tokenRow(t: XTokens) {
  return {
    ...(t.scope ? { scopes: t.scope.slice(0, 255) } : {}),
    accessTokenEnc: encrypt(t.access_token),
    ...(t.refresh_token ? { refreshTokenEnc: encrypt(t.refresh_token) } : {}),
    expiresAt: new Date(Date.now() + (t.expires_in ?? 7200) * 1000),
  };
}

type Acct = typeof xAccounts.$inferSelect;
const getAcct = async (userId: string) => (await db.select().from(xAccounts).where(eq(xAccounts.userId, userId)).limit(1))[0];

/** Returns a valid access token, refreshing (and storing the rotated refresh token) when near expiry. */
async function accessToken(acct: Acct): Promise<string> {
  if (acct.expiresAt && acct.expiresAt.getTime() > Date.now() + 60_000) return decrypt(acct.accessTokenEnc);
  if (!acct.refreshTokenEnc) throw new XError("X session expired. Reconnect X.", true);
  try {
    const t = await xToken({ grant_type: "refresh_token", refresh_token: decrypt(acct.refreshTokenEnc) });
    await db.update(xAccounts).set({ ...tokenRow(t), lastError: null }).where(eq(xAccounts.userId, acct.userId));
    return t.access_token;
  } catch (e) {
    // Another request may have rotated the refresh token first: use its fresh token if so.
    const again = await getAcct(acct.userId);
    if (again?.expiresAt && again.expiresAt.getTime() > Date.now() + 60_000) return decrypt(again.accessTokenEnc);
    if (e instanceof XError && e.disconnected) throw new XError("X session expired. Reconnect X.", true);
    throw e;
  }
}

/** A valid token for posting (Autopilot). Throws XError with a user-facing reason when there is none. */
export async function postingToken(userId: string) {
  const acct = await getAcct(userId);
  if (!acct) throw new XError("X isn't connected. Connect X to allow posting.", true);
  if (!canPost(acct.scopes)) throw new XError("Reconnect X to allow posting.", true);
  return { token: await accessToken(acct), username: acct.username, xUserId: acct.xUserId };
}

export async function xMe(token: string) {
  const r = await fetch(`${API}/users/me`, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.data?.id) throw new XError(`X /users/me error ${r.status}`);
  return j.data as { id: string; username: string; name: string };
}

// ---------- scoring ----------

type Metrics = { likeCount: number; retweetCount: number; replyCount: number; quoteCount: number; bookmarkCount: number; impressionCount: number };
export const engagement = (t: Metrics) => t.likeCount + 2 * t.retweetCount + 2 * t.replyCount + 2 * t.quoteCount + t.bookmarkCount;
const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export type Baseline = { engagement: number; rate: number | null };
export function baseline(all: Metrics[]): Baseline {
  const rated = all.filter((t) => t.impressionCount > 0);
  return {
    engagement: median(all.map(engagement)),
    rate: rated.length >= 3 ? median(rated.map((t) => engagement(t) / t.impressionCount)) : null,
  };
}
/** Relative engagement vs. the user's median (so small and big accounts both work), blended with engagement rate when we have impressions. */
export function scoreOf(t: Metrics, b: Baseline) {
  const rel = engagement(t) / Math.max(b.engagement, 1);
  if (t.impressionCount > 0 && b.rate && b.rate > 0) {
    const rateRel = engagement(t) / t.impressionCount / b.rate;
    return { score: 0.6 * rel + 0.4 * rateRel, rel, rateRel };
  }
  return { score: rel, rel, rateRel: null as number | null };
}
/**
 * Badge per picked tweet. A rank label ("#1 engagement this month", "Most views", …) goes only to the tweet that really holds
 * that top spot in the list. "N× your usual engagement" is used only when the median is big enough (≥ 5) for the ratio to mean something.
 */
export function reasons(list: Metrics[], b: Baseline): string[] {
  const out: (string | null)[] = list.map(() => null);
  const ranks: [string, (t: Metrics) => number][] = [
    ["#1 engagement this month", engagement], ["Most views", (t) => t.impressionCount],
    ["Most replies", (t) => t.replyCount], ["Most bookmarks", (t) => t.bookmarkCount],
  ];
  for (const [label, key] of ranks) {
    let best = 0, bi = -1;
    list.forEach((t, i) => { if (key(t) > best) { best = key(t); bi = i; } });
    if (bi >= 0 && out[bi] === null) out[bi] = label;
  }
  return out.map((r, i) => {
    if (r) return r;
    const rel = engagement(list[i]) / Math.max(b.engagement, 1);
    if (b.engagement >= 5 && rel >= 1.2) return `${rel.toFixed(1)}× your usual engagement`;
    return i < 5 ? "Top 5 this month" : "Top 10 this month";
  });
}

const URL_RE = /https?:\/\/\S+/g;
/** Removes links (X wraps every one as t.co) and the gaps they leave. Used for display and for the text sent to the AI. */
export const stripLinks = (text: string) =>
  text.replace(URL_RE, "").replace(/[ \t]+$/gm, "").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
/** Skip short tweets and link-only tweets. */
export const eligible = (text: string) => text.trim().length >= 80 && stripLinks(text).length > 0;

export async function rescore(userId: string) {
  const all = await db.select().from(tweets).where(eq(tweets.userId, userId));
  const b = baseline(all);
  await Promise.all(all.map((t) => {
    const s = eligible(t.text) ? scoreOf(t, b).score : 0;
    return Math.abs(s - t.score) > 1e-9 ? db.update(tweets).set({ score: s }).where(eq(tweets.id, t.id)) : null;
  }));
}

export async function topTweets(userId: string, limit = 10) {
  const all = await db.select().from(tweets).where(eq(tweets.userId, userId)).orderBy(desc(tweets.score));
  const b = baseline(all);
  const picked = all.filter((t) => !t.used && t.score > 0 && eligible(t.text))
    .map((t) => ({ ...t, text: stripLinks(t.text) })).filter((t) => t.text).slice(0, limit);
  const why = reasons(picked, b);
  return picked.map((t, i) => ({ ...t, why: why[i] }));
}

/** Newest first, same filters as top tweets (no short, link-only or already-reframed posts) but no engagement bar, so fresh posts show up. */
export async function recentTweets(userId: string, limit = 10) {
  const all = await db.select().from(tweets).where(eq(tweets.userId, userId)).orderBy(desc(tweets.createdAt));
  const b = baseline(all);
  return all.filter((t) => !t.used && eligible(t.text))
    .map((t) => ({ ...t, text: stripLinks(t.text) })).filter((t) => t.text).slice(0, limit)
    .map((t) => {
      const rel = engagement(t) / Math.max(b.engagement, 1);
      return { ...t, why: b.engagement >= 5 && rel >= 1.2 ? `${rel.toFixed(1)}× your usual engagement` : "" };
    });
}

// ---------- sync ----------

const month = () => new Date().toISOString().slice(0, 7);
async function countReads(userId: string, n: number) {
  if (n <= 0) return;
  await db.insert(apiUsage).values({ userId, month: month(), xTweetsRead: n })
    .onDuplicateKeyUpdate({ set: { xTweetsRead: sql`${apiUsage.xTweetsRead} + ${n}` } });
}

type ApiTweet = {
  id: string; text: string; created_at: string; note_tweet?: { text: string }; public_metrics?: Record<string, number>;
  attachments?: { media_keys?: string[] };
};
type ApiMedia = { media_key: string; type: string; url?: string; alt_text?: string };

/** First import (no since_id yet): up to this many of the user's posts, in pages of 100. */
export const FIRST_IMPORT_MAX = 200;

/**
 * Fetches the user's own posts (no retweets/replies). The first import reads up to FIRST_IMPORT_MAX posts; every later
 * sync reads only posts newer than the last one (since_id), one page of max 100 (cost cap). The posts are stored in
 * `tweets` and reused by top tweets and Voice DNA, so nothing is fetched twice.
 */
export async function syncX(userId: string) {
  const acct = await getAcct(userId);
  if (!acct) throw new XError("X not connected", true);
  try {
    const token = await accessToken(acct);
    const first = !acct.newestTweetId;
    const data: ApiTweet[] = [];
    const mediaByKey = new Map<string, ApiMedia>();
    let newest: string | undefined, next: string | undefined, requests = 0;
    do {
      const qs = new URLSearchParams({
        max_results: "100", exclude: "retweets,replies", "tweet.fields": "public_metrics,created_at,note_tweet,attachments",
        expansions: "attachments.media_keys", "media.fields": "type,url,alt_text",
      });
      if (acct.newestTweetId) qs.set("since_id", acct.newestTweetId);
      if (next) qs.set("pagination_token", next);
      const res = await fetch(`${API}/users/${acct.xUserId}/tweets?${qs}`, { headers: { Authorization: `Bearer ${token}` } });
      requests++;
      const j = await res.json().catch(() => ({}));
      if (res.status === 401) throw new XError("X rejected the token. Reconnect X.", true);
      if (res.status === 429) {
        const reset = Number(res.headers.get("x-rate-limit-reset"));
        const mins = reset ? Math.max(1, Math.ceil((reset * 1000 - Date.now()) / 60000)) : 15;
        throw new XError(`X is limiting requests right now. Try again in about ${mins} minute${mins === 1 ? "" : "s"}.`, false, true);
      }
      if (!res.ok) throw new XError(`X API error ${res.status}${j.title ? `: ${j.title}` : ""}`);
      data.push(...((j.data ?? []) as ApiTweet[]));
      for (const m of (j.includes?.media ?? []) as ApiMedia[]) mediaByKey.set(m.media_key, m);
      newest ??= j.meta?.newest_id as string | undefined; // the first page holds the newest post
      next = j.meta?.next_token as string | undefined;
    } while (first && next && data.length < FIRST_IMPORT_MAX);
    await countReads(userId, data.length);
    await logCall(userId, "x_read", requests, data.length);

    const now = new Date();
    for (const t of data) {
      const m = t.public_metrics ?? {};
      const row = {
        text: t.note_tweet?.text || t.text,
        likeCount: m.like_count ?? 0, retweetCount: m.retweet_count ?? 0, replyCount: m.reply_count ?? 0,
        quoteCount: m.quote_count ?? 0, bookmarkCount: m.bookmark_count ?? 0, impressionCount: m.impression_count ?? 0,
        media: photosFromX(t, mediaByKey), // photos only; video and GIFs are skipped
        fetchedAt: now,
      };
      await db.insert(tweets).values({ id: t.id, userId, createdAt: new Date(t.created_at), ...row }).onDuplicateKeyUpdate({ set: row });
    }
    await db.update(xAccounts).set({ lastSyncedAt: now, lastError: null, ...(newest ? { newestTweetId: newest } : {}) }).where(eq(xAccounts.userId, userId));
    if (data.length) await rescore(userId);
    return { fetched: data.length };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "X sync failed";
    // Stamp last_synced_at on failure too, so the daily auto-sync doesn't hammer a broken account every minute.
    await db.update(xAccounts).set({ lastError: msg.slice(0, 250), lastSyncedAt: new Date() }).where(eq(xAccounts.userId, userId));
    throw e;
  }
}

/**
 * New posts when the user opens the app, at most once a day. The day is claimed with one conditional UPDATE so
 * parallel page loads never both call X. Returns null when it isn't due.
 */
export async function syncOnVisit(userId: string) {
  const cutoff = new Date(Date.now() - 24 * 3600e3);
  const r = await db.update(xAccounts).set({ lastSyncedAt: new Date() })
    .where(and(eq(xAccounts.userId, userId), or(isNull(xAccounts.lastSyncedAt), lt(xAccounts.lastSyncedAt, cutoff))));
  if (((r as unknown as [{ affectedRows?: number }])[0]?.affectedRows ?? 0) !== 1) return null;
  return syncX(userId);
}

/** Daily auto-sync from cron, for every account (off by default: see X_CRON_SYNC). A few accounts per tick, oldest sync first. */
export async function autoSyncDue(max = 3) {
  const cutoff = new Date(Date.now() - 24 * 3600e3);
  const due = await db.select({ userId: xAccounts.userId }).from(xAccounts)
    .where(sql`${xAccounts.lastSyncedAt} IS NULL OR ${xAccounts.lastSyncedAt} < ${cutoff.toISOString().slice(0, 19).replace("T", " ")}`)
    .orderBy(xAccounts.lastSyncedAt).limit(max);
  let ok = 0, failed = 0;
  for (const d of due) {
    try { await syncX(d.userId); ok++; } catch { failed++; }
  }
  return { ok, failed };
}

export async function markUsed(userId: string, tweetId: string) {
  await db.update(tweets).set({ used: true }).where(and(eq(tweets.id, tweetId), eq(tweets.userId, userId)));
}
export async function getTweet(userId: string, tweetId: string) {
  return (await db.select().from(tweets).where(and(eq(tweets.id, tweetId), eq(tweets.userId, userId))).limit(1))[0];
}
