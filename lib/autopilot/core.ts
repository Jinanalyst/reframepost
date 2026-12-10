// X Autopilot: pure rules (no DB, no network), shared by the server, the UI and the tests.
// Relative imports with .ts extensions so `node --test` can load this file directly.
import { isAdminEmail } from "../admin.ts";
import { zonedToUtc } from "../slots.ts";
import { AUTOPILOT_ACCESS, AUTOPILOT_PRICES, MAX_POST_LEN, MAX_POSTS_PER_DAY } from "./config.ts";

// ---------- access ----------

/** The only gate for Autopilot pages and APIs. Everyone it refuses gets a 404. */
export function canUseAutopilot(u: { email: string | null } | null | undefined) {
  if (!u) return false;
  if (isAdminEmail(u.email)) return true;
  // Later: with AUTOPILOT_ACCESS = "own_keys", let customers in here once they have saved their own X API keys.
  if (AUTOPILOT_ACCESS === "own_keys") return false;
  return false;
}

// ---------- states ----------

export const POST_STATES = ["draft", "approved", "publishing", "posted", "failed", "needs_check"] as const;
export type PostState = (typeof POST_STATES)[number];
export const KINDS = ["build", "explain", "question", "product", "import"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_LABELS: Record<Kind, string> = {
  build: "Build in public", explain: "Useful explanation", question: "Question", product: "Product", import: "Imported",
};

// ---------- text rules ----------

const URL_RE = /\bhttps?:\/\/[^\s]+|\bwww\.[^\s]+|\b[a-z0-9-]+\.(?:com|io|xyz|net|org|app|dev|ai|co|site|fun|gg|me|so|sh|tv|xyz)\b(?:\/[^\s]*)?/gi;
const FILL_RE = /\[\s*fill\s*in[^\]]*\]/i;
const HASHTAG_RE = /(^|\s)#[\p{L}\p{N}_]+/gu;
const EMOJI_RE = /\p{Extended_Pictographic}/gu;

/**
 * Length the way X counts it: most Latin text weighs 1, CJK and emoji weigh 2, every URL counts as 23.
 * Close to twitter-text's v3 config; exact for the plain English posts Autopilot writes.
 */
export function xLength(text: string) {
  let n = 0;
  const withoutUrls = text.replace(/\bhttps?:\/\/[^\s]+/gi, () => { n += 23; return ""; });
  for (const ch of withoutUrls) {
    const c = ch.codePointAt(0)!;
    const light = (c <= 4351) || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247);
    n += light && !/\p{Extended_Pictographic}/u.test(ch) ? 1 : 2;
  }
  return n;
}
export const hasFillIn = (t: string) => FILL_RE.test(t);
export const links = (t: string) => t.match(URL_RE) ?? [];
export const hashtags = (t: string) => (t.match(HASHTAG_RE) ?? []).map((h) => h.trim());
export const emojiCount = (t: string) => (t.match(EMOJI_RE) ?? []).length;

/** Phrases from the project's "never say" list that appear in the text (case-insensitive). Short list items only. */
export function neverSayHits(text: string, never: string[]) {
  const t = text.toLowerCase();
  const hits = never.map((s) => s.trim().replace(/^"|"$/g, "")).filter((s) => s && s.split(/\s+/).length <= 4 && t.includes(s.toLowerCase()));
  // The status note says mainnet is not open: catch the common ways of saying it is.
  if (/\bmainnet\b[^.!?\n]{0,30}\b(is|now)\s+(live|open|launched)\b|\blive on mainnet\b|\bmainnet (?:is )?live\b/i.test(text)) hits.push("claims mainnet is live");
  if (/\b(\d+x|to the moon|guaranteed|easy money|price (?:will|target)|buy (?:now|this coin))\b/i.test(text)) hits.push("price / earnings talk");
  return [...new Set(hits)];
}

export type Issues = { blockers: string[]; warnings: string[] };
/** Blockers stop "Approve". Warnings are shown but the admin decides. */
export function postIssues(text: string, never: string[] = []): Issues {
  const blockers: string[] = [], warnings: string[] = [];
  const t = text.trim();
  if (!t) blockers.push("Empty post.");
  if (hasFillIn(t)) blockers.push("Has a [FILL IN] blank. Fill it in first.");
  const len = xLength(t);
  if (len > MAX_POST_LEN) blockers.push(`${len}/${MAX_POST_LEN} characters. Shorten it.`);
  if (links(t).length) warnings.push(`Has a link: X charges $${AUTOPILOT_PRICES.postWithLink.toFixed(2)} for this post instead of $${AUTOPILOT_PRICES.post}.`);
  if (hashtags(t).length) warnings.push("Has hashtags.");
  if (emojiCount(t) > 2) warnings.push("More than 2 emoji.");
  const hits = neverSayHits(t, never);
  if (hits.length) warnings.push(`Check "never say": ${hits.join(", ")}.`);
  return { blockers, warnings };
}

export function estimateCost(text: string, image?: { alt: string } | null) {
  const p = AUTOPILOT_PRICES;
  return (links(text).length ? p.postWithLink : p.post) + (image ? p.mediaUpload + (image.alt.trim() ? p.altText : 0) : 0);
}
export const usd = (n: number) => `$${n.toFixed(n > 0 && n < 0.1 ? 3 : 2)}`;

// ---------- duplicates ----------

const STOP = new Set("a an the and or but to of in on for with is are was were be been it its this that i you we my our your at as by from so just".split(" "));
export const normalize = (t: string) => t.toLowerCase().replace(/https?:\/\/\S+/g, " ").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const words = (t: string) => normalize(t).split(" ").filter(Boolean);
export const openingLine = (t: string) => normalize(t.trim().split(/\n|(?<=[.!?])\s/)[0] ?? "");
function jaccard(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}
const bigrams = (w: string[]) => new Set(w.slice(1).map((x, i) => `${w[i]} ${x}`));
const content = (w: string[]) => new Set(w.filter((x) => !STOP.has(x) && x.length > 2));

/** Why two posts count as the same, or null. Exact, same opening line, or mostly the same words. */
export function sameness(a: string, b: string): string | null {
  const na = normalize(a), nb = normalize(b);
  if (!na || !nb) return null;
  if (na === nb) return "duplicate";
  const oa = openingLine(a), ob = openingLine(b);
  if (oa && oa === ob && oa.split(" ").length >= 4) return "same opening line";
  const wa = words(a), wb = words(b);
  if (jaccard(bigrams(wa), bigrams(wb)) >= 0.5 || jaccard(content(wa), content(wb)) >= 0.7) return "near-duplicate";
  return null;
}
/** First earlier or queued post this text repeats. */
export function findDuplicate(text: string, others: { id: string; text: string }[], selfId?: string) {
  for (const o of others) {
    if (o.id === selfId) continue;
    const why = sameness(text, o.text);
    if (why) return { id: o.id, why, text: o.text };
  }
  return null;
}

// ---------- import ----------

/** Posts separated by a line with only "---". */
export const parsePasted = (raw: string) =>
  raw.replace(/\r\n?/g, "\n").split(/^[ \t]*---[ \t]*$/m).map((s) => s.trim()).filter(Boolean);

/** RFC 4180-ish CSV: quoted fields, "" escapes, commas and newlines inside quotes. */
export function parseCsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], f = "", q = false;
  const s = raw.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') { f += '"'; i++; } else if (c === '"') q = false; else f += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(f); f = ""; rows.push(row); row = [];
    } else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

export type CsvPost = { text: string; date?: string; time?: string; image?: string; error?: string };
/** Columns: text, date (YYYY-MM-DD), time (HH:MM), image filename. A header row is optional. */
export function parseCsv(raw: string): CsvPost[] {
  const rows = parseCsvRows(raw);
  if (!rows.length) return [];
  let cols = { text: 0, date: 1, time: 2, image: 3 };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  if (head.includes("text")) {
    const at = (names: string[]) => head.findIndex((h) => names.includes(h));
    cols = { text: at(["text"]), date: at(["date"]), time: at(["time"]), image: at(["image", "image filename", "image_filename", "filename", "file"]) };
    rows.shift();
  }
  return rows.map((r) => {
    const get = (i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
    const p: CsvPost = { text: get(cols.text) };
    const date = get(cols.date), time = get(cols.time), image = get(cols.image);
    if (date) p.date = date;
    if (time) p.time = time.length === 4 ? `0${time}` : time;
    if (image) p.image = image;
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) p.error = `Date "${date}" isn't YYYY-MM-DD.`;
    else if (p.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time)) p.error = `Time "${time}" isn't HH:MM.`;
    else if (p.time && !date) p.error = "Time without a date.";
    return p;
  }).filter((p) => p.text || p.error);
}

// ---------- generation mix ----------

export const MIX: [Exclude<Kind, "import">, number][] = [["build", 0.4], ["explain", 0.25], ["question", 0.2], ["product", 0.15]];
/** Counts per kind that add up to n (largest remainder). 30 → 12 / 8 / 6 / 4. */
export function generationMix(n: number) {
  const raw = MIX.map(([k, p]) => ({ k, exact: n * p, n: Math.floor(n * p) }));
  let left = n - raw.reduce((s, r) => s + r.n, 0);
  for (const r of [...raw].sort((a, b) => (b.exact - b.n) - (a.exact - a.n))) { if (left-- <= 0) break; r.n++; }
  return Object.fromEntries(raw.map((r) => [r.k, r.n])) as Record<Exclude<Kind, "import">, number>;
}

// ---------- time ----------

export const isTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export function validTimezone(tz: string) {
  try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; }
}
/** The project's daily slots: the first `perDay` of its posting times, sorted. */
export const dailyTimes = (times: string[], perDay: number) =>
  [...new Set(times.filter(isTime))].sort().slice(0, Math.min(Math.max(1, perDay), MAX_POSTS_PER_DAY));

function ymdIn(date: Date, tz: string) {
  const p: Record<string, string> = {};
  for (const x of new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[x.type] = x.value;
  return { y: +p.year, m: +p.month, d: +p.day };
}
/** Wall-clock "YYYY-MM-DD" + "HH:MM" in tz → UTC. */
export function localToUtcDate(date: string, time: string, tz: string) {
  const [y, m, d] = date.split("-").map(Number), [h, mi] = time.split(":").map(Number);
  return zonedToUtc(y, m, d, h, mi, tz);
}
/** Next `count` slots strictly after `from` that aren't in `taken` (minute timestamps). */
export function freeSlots(times: string[], perDay: number, tz: string, from: Date, count: number, taken: Set<number> = new Set()) {
  const daily = dailyTimes(times, perDay), out: Date[] = [];
  if (!daily.length || count <= 0) return out;
  const start = ymdIn(from, tz);
  for (let i = -1; out.length < count && i < 800; i++) {
    const day = new Date(Date.UTC(start.y, start.m - 1, start.d + i, 12));
    for (const t of daily) {
      const [h, mi] = t.split(":").map(Number);
      const at = zonedToUtc(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), h, mi, tz);
      if (at > from && !taken.has(minuteKey(at))) out.push(at);
      if (out.length >= count) break;
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime()).slice(0, count);
}
export const minuteKey = (d: Date) => Math.floor(d.getTime() / 60e3);
export const monthOf = (d: Date) => d.toISOString().slice(0, 7);

// ---------- X responses ----------

export type XOutcome =
  | { kind: "posted"; id: string }
  | { kind: "failed"; error: string } // clear "no": nothing went live
  | { kind: "unknown"; error: string } // may be live: needs_check, never retried
  | { kind: "rate_limited"; until: Date; error: string }
  | { kind: "pause"; error: string }; // login expired, scopes missing, account restricted, credits used up

type Hdrs = { get(name: string): string | null };
/** Reset time from retry-after (seconds), else x-rate-limit-reset (epoch seconds), else 15 minutes. */
export function resetTime(h: Hdrs, now = new Date()) {
  const ra = Number(h.get("retry-after"));
  if (Number.isFinite(ra) && ra > 0) return new Date(now.getTime() + ra * 1000);
  const reset = Number(h.get("x-rate-limit-reset") || h.get("x-user-limit-24hour-reset"));
  if (Number.isFinite(reset) && reset * 1000 > now.getTime()) return new Date(reset * 1000);
  return new Date(now.getTime() + 15 * 60e3);
}
const detail = (body: unknown) => {
  const b = (body ?? {}) as { detail?: string; title?: string; type?: string; errors?: { message?: string }[] };
  return (b.detail || b.errors?.[0]?.message || b.title || "").toString().slice(0, 300);
};

/** What a non-2xx answer from POST /2/tweets or /2/media/upload means for the post. */
export function classifyXResponse(status: number, h: Hdrs, body: unknown, now = new Date()): XOutcome {
  const d = detail(body), type = String((body as { type?: string })?.type ?? "");
  const msg = (s: string) => `${s}${d ? `: ${d}` : ""} (X ${status})`;
  if (status === 429) {
    if (type.includes("usage-capped")) return { kind: "pause", error: msg("X API monthly usage cap reached") };
    return { kind: "rate_limited", until: resetTime(h, now), error: msg("Rate limited") };
  }
  if (status === 401) return { kind: "pause", error: "X login expired. Reconnect X." };
  if (status === 402) return { kind: "pause", error: msg("X API credits are used up. Add credits in the X developer console") };
  if (status === 403) {
    if (type.includes("missing-scopes")) return { kind: "pause", error: "Reconnect X to allow posting." };
    if (type.includes("client-forbidden") || type.includes("unsupported-authentication") || /suspend|locked|restrict|read-only|not permitted to perform this action/i.test(d))
      return { kind: "pause", error: msg("X account or app is restricted") };
    return { kind: "failed", error: msg("X refused the post") }; // e.g. duplicate content
  }
  if (status >= 500 || status === 408) return { kind: "unknown", error: msg("X gave no clear answer") };
  return { kind: "failed", error: msg("X rejected the post") };
}
/** A thrown fetch (timeout, connection reset): the post may or may not exist. */
export function classifyXError(e: unknown): XOutcome {
  const name = (e as { name?: string })?.name ?? "";
  const m = e instanceof Error ? e.message : String(e);
  return { kind: "unknown", error: `${name === "TimeoutError" || name === "AbortError" ? "Timed out waiting for X" : "Lost connection to X"} (${m.slice(0, 120)}). It may already be live: check X.` };
}
