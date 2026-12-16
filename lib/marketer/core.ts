// AI Marketer: pure rules (no DB, no network), shared by the server, the UI and the tests.
// Relative imports with .ts extensions so `node --test` can load this file directly.
import { pricesFor } from "./config.ts";

// ---------- types ----------

export type Profile = {
  industry?: string; painPoints?: string; competitors?: string; callToAction?: string; weeklyFrequency?: string;
  businessName: string; website: string; description: string; audience: string; goals: string;
  channels: string[]; differentiation: string; tone: string; pastActivity: string;
};
export const EMPTY_PROFILE: Profile = { industry: "", painPoints: "", competitors: "", callToAction: "", weeklyFrequency: "", businessName: "", website: "", description: "", audience: "", goals: "", channels: [], differentiation: "", tone: "", pastActivity: "" };
/** The Marketer needs at least these to say anything specific. */
export const profileReady = (p: Profile | null | undefined): p is Profile =>
  !!p && p.description.trim().length >= 20 && p.audience.trim().length >= 5 && p.goals.trim().length >= 5;

export const PRIORITIES = ["high", "medium", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const CATEGORIES = ["opportunities", "educate", "engage", "promote", "review", "custom"] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABELS: Record<Category, string> = {
  opportunities: "Find customers", educate: "Educate", engage: "Join conversations", promote: "Promote", review: "Review results", custom: "Custom",
};
/** What the task's button does: write a post, write a reply, open searches, or look at results. */
export const ACTION_KINDS = ["draft_post", "draft_reply", "research", "review"] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];
export const CONTENT_KINDS = ["post", "reply", "thread", "email", "other"] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

export type Strategy = {
  summary: string;
  positioning: string;
  audiences: { segment: string; pains: string[]; whereTheyAre: string }[];
  channels: { channel: string; role: string; cadence: string; priority: Priority }[];
  pillars: { name: string; why: string; examples: string[] }[];
  weeks: { week: string; focus: string; actions: string[] }[];
  kpis: { metric: string; target: string }[];
  learnings: string[]; // what past results say, only when there is data
};

export type TaskInput = {
  category: Category; title: string; description: string; objective: string; priority: Priority;
  channel: string; action: string; actionKind: ActionKind; queries: string[];
};

export type DraftAction = { type: "draft"; kind: ContentKind; channel: string; title: string; text: string };
export type TaskAction = { type: "task"; task: TaskInput };
export type ChatAction = DraftAction | TaskAction;
export type ChatAnswer = { reply: string; actions: ChatAction[] };

// ---------- parsing helpers ----------

/** Parses JSON, or the first {...} in text (some models wrap it in prose or code fences). */
export function extractJson(raw: string): unknown {
  try { return JSON.parse(raw); } catch { /* fall through */ }
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
/** Trimmed string, no markdown bold markers, cut to max. */
export const str = (v: unknown, max = 500) =>
  (typeof v === "string" ? v : typeof v === "number" ? String(v) : "").replace(/\r\n?/g, "\n").replace(/\*\*|__/g, "").trim().slice(0, max);
const strs = (v: unknown, maxItems: number, maxLen = 300) =>
  (Array.isArray(v) ? v : []).map((x) => str(x, maxLen)).filter(Boolean).slice(0, maxItems);
const arr = (v: unknown, maxItems: number) => (Array.isArray(v) ? v : []).slice(0, maxItems).map(obj);
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => {
  const s = str(v, 40).toLowerCase();
  return (list as readonly string[]).includes(s) ? (s as T) : fallback;
};

const CHANNEL_NAMES: Record<string, string> = {
  x: "X", twitter: "X", "x (twitter)": "X", "twitter/x": "X", "x/twitter": "X", linkedin: "LinkedIn", reddit: "Reddit", email: "Email",
  newsletter: "Email", blog: "Blog", seo: "Blog", "product hunt": "Product Hunt", "hacker news": "Hacker News", youtube: "YouTube",
  instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook", discord: "Discord", slack: "Slack", threads: "Threads", bluesky: "Bluesky",
};
/** "twitter" → "X", "linkedin" → "LinkedIn"; anything else is kept, trimmed to 40 characters. */
export function channelName(c: unknown) {
  const s = str(c, 40);
  return CHANNEL_NAMES[s.toLowerCase()] ?? (s || "Any");
}

// ---------- strategy ----------

export function parseStrategy(raw: string): Strategy | null {
  const o = obj(extractJson(raw));
  const s: Strategy = {
    summary: str(o.summary, 1200),
    positioning: str(o.positioning, 800),
    audiences: arr(o.audiences, 4).map((a) => ({ segment: str(a.segment, 200), pains: strs(a.pains, 5, 200), whereTheyAre: str(a.whereTheyAre, 300) })).filter((a) => a.segment),
    channels: arr(o.channels, 6).map((c) => ({ channel: channelName(c.channel), role: str(c.role, 300), cadence: str(c.cadence, 120), priority: oneOf(c.priority, PRIORITIES, "medium") })).filter((c) => c.role),
    pillars: arr(o.pillars, 5).map((p) => ({ name: str(p.name, 120), why: str(p.why, 300), examples: strs(p.examples, 4, 200) })).filter((p) => p.name),
    weeks: arr(o.weeks, 6).map((w, i) => ({ week: str(w.week, 40) || `Week ${i + 1}`, focus: str(w.focus, 200), actions: strs(w.actions, 6, 250) })).filter((w) => w.focus || w.actions.length),
    kpis: arr(o.kpis, 6).map((k) => ({ metric: str(k.metric, 120), target: str(k.target, 120) })).filter((k) => k.metric),
    learnings: strs(o.learnings, 5, 300),
  };
  return s.summary && s.channels.length && s.weeks.length ? s : null;
}

// ---------- tasks ----------

export function toTask(v: unknown, fallbackCategory: Category = "custom"): TaskInput | null {
  const o = obj(v);
  const title = str(o.title, 200);
  if (title.length < 4) return null;
  const actionKind = oneOf(o.actionKind, ACTION_KINDS, "draft_post");
  return {
    category: oneOf(o.category, CATEGORIES, fallbackCategory),
    title,
    description: str(o.description, 1000),
    objective: str(o.objective, 255) || "Grow awareness",
    priority: oneOf(o.priority, PRIORITIES, "medium"),
    channel: channelName(o.channel),
    action: str(o.action, 600) || str(o.suggestedAction, 600),
    actionKind,
    queries: actionKind === "research" ? strs(o.queries, 5, 80) : [],
  };
}

export function parseTasks(raw: string, max: number): TaskInput[] {
  const o = obj(extractJson(raw));
  const list = Array.isArray(o.tasks) ? o.tasks : [];
  return uniqueTasks(list.map((t) => toTask(t, "custom")).filter((t): t is TaskInput => !!t)).slice(0, max);
}

const STOP = new Set("a an and the to of for in on with your you my our about at by from into this that it is be today new".split(" "));
const words = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w && !STOP.has(w));
/** Same words in any order → same key. Stored in a unique index, so the same task can't land twice on one day. */
export const dedupeKey = (title: string, channel: string) => [channel.toLowerCase(), ...[...new Set(words(title))].sort()].join(" ").slice(0, 191);
/** Near-duplicate titles: at least 70% of their words in common (Jaccard), on the same channel. */
export function similarTask(a: Pick<TaskInput, "title" | "channel">, b: Pick<TaskInput, "title" | "channel">) {
  if (a.channel.toLowerCase() !== b.channel.toLowerCase()) return false;
  const x = new Set(words(a.title)), y = new Set(words(b.title));
  if (!x.size || !y.size) return a.title.trim().toLowerCase() === b.title.trim().toLowerCase();
  let inter = 0;
  for (const w of x) if (y.has(w)) inter++;
  return inter / (x.size + y.size - inter) >= 0.7;
}
/** Drops duplicates inside the list, and against tasks that already exist. */
export function uniqueTasks<T extends Pick<TaskInput, "title" | "channel">>(list: T[], existing: Pick<TaskInput, "title" | "channel">[] = []) {
  const kept: T[] = [];
  for (const t of list) {
    if ([...existing, ...kept].some((e) => dedupeKey(e.title, e.channel) === dedupeKey(t.title, t.channel) || similarTask(e, t))) continue;
    kept.push(t);
  }
  return kept;
}

// ---------- chat ----------

export function parseChat(raw: string): ChatAnswer | null {
  const parsed = extractJson(raw);
  if (!parsed) {
    // A model that ignored JSON mode: keep its text as the reply, offer no actions.
    const text = str(raw, 6000);
    return text ? { reply: text, actions: [] } : null;
  }
  const o = obj(parsed);
  const reply = str(o.reply, 6000);
  const actions: ChatAction[] = [];
  for (const a of arr(o.actions, 6)) {
    if (a.type === "draft") {
      const text = str(a.text, 5000);
      if (text) actions.push({ type: "draft", kind: oneOf(a.kind, CONTENT_KINDS, "post"), channel: channelName(a.channel), title: str(a.title, 200), text });
    } else if (a.type === "task") {
      const task = toTask(a.task ?? a, "custom");
      if (task) actions.push({ type: "task", task });
    }
  }
  return reply || actions.length ? { reply: reply || "Here's what I put together.", actions } : null;
}

// ---------- content ----------

export function parseDraft(raw: string): { title: string; text: string; notes: string } | null {
  const o = obj(extractJson(raw));
  const text = str(o.text, 5000);
  return text ? { title: str(o.title, 200), text, notes: str(o.notes, 600) } : null;
}

/** Problems that keep a draft from going out on its channel as is. */
export function contentIssues(text: string, channel: string, kind: ContentKind) {
  const out: string[] = [];
  const len = [...text].length;
  if (channel === "X" && kind !== "thread" && len > 280) out.push(`${len} characters: X allows 280.`);
  if (channel === "LinkedIn" && len > 3000) out.push(`${len} characters: LinkedIn allows 3,000.`);
  if (/\[[^\]]{2,40}\]/.test(text)) out.push("Has a [placeholder] to fill in.");
  return out;
}

// ---------- pre-publish checks ----------

const NUM_WORDS: Record<string, string> = { two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10", twenty: "20", fifty: "50", hundred: "100" };
function numbersIn(s: string) {
  const out = new Set<string>((s.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(/,/g, "")));
  for (const w of s.toLowerCase().match(/\b[a-z]+\b/g) ?? []) if (NUM_WORDS[w]) out.add(NUM_WORDS[w]);
  return out;
}
/** Numbers in the draft that the business facts never gave: the clearest sign of a made-up claim. */
export const unsupportedNumbers = (text: string, facts: string) => {
  const given = numbersIn(facts);
  return [...numbersIn(text)].filter((n) => !given.has(n));
};
/** Stock phrases that make posts read as generated. Lowercase, matched as substrings. */
export const CLICHES = [
  "i'm excited to share", "i am excited to share", "game-changer", "game changer", "in today's fast-paced", "delve", "unlock the power",
  "revolutionize", "let's dive in", "elevate your", "harness the power", "look no further", "take it to the next level", "seamless", "cutting-edge",
];
export type Check = { ok: boolean; text: string; blocking?: boolean };
/**
 * What the approval panel shows. Pattern checks only: they can't tell whether a claim is true.
 * `facts` = the business profile plus the source the draft was written from.
 */
export function draftChecks(text: string, channel: string, kind: ContentKind, facts: string): Check[] {
  const len = [...text].length;
  const max = channel === "X" && kind !== "thread" ? 280 : channel === "LinkedIn" ? 3000 : 0;
  // Tracking UUIDs are identifiers, not claims about the business.
  const nums = unsupportedNumbers(text.replace(/\/r\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, ""), facts);
  const lower = text.toLowerCase();
  const cliches = CLICHES.filter((c) => lower.includes(c));
  const tags = (text.match(/(^|\s)#[\p{L}\p{N}_]+/gu) ?? []).length;
  const holes = text.match(/\[[^\]]{2,60}\]/g) ?? [];
  return [
    max ? { ok: len <= max, text: len <= max ? `Fits ${channel}'s limit (${len} / ${max.toLocaleString("en-US")})` : `${len} characters: ${channel} allows ${max.toLocaleString("en-US")}`, blocking: len > max } : null,
    { ok: !holes.length, text: holes.length ? `Fill in ${holes.slice(0, 2).join(", ")}${holes.length > 2 ? "…" : ""}` : "No [placeholders] left", blocking: holes.length > 0 },
    { ok: !nums.length, text: nums.length ? `Numbers not in your business facts: ${nums.slice(0, 4).join(", ")}. Check they're true.` : "Every number matches your business facts" },
    { ok: !cliches.length, text: cliches.length ? `Stock phrases: “${cliches.slice(0, 2).join("”, “")}”` : "No listed stock phrases" },
    { ok: tags <= 3, text: tags <= 3 ? "Hashtags: 3 or fewer" : `${tags} hashtags: keep it to 3 or fewer` },
  ].filter((c): c is Check => !!c);
}

// ---------- usage and limits ----------

export const estimateTokens = (s: string) => Math.ceil(s.length / 4);
/** Estimated USD for one call. With no usage from the provider, tokens are estimated from the text (4 characters ≈ 1 token). */
export function costUsd(provider: string, usage: { input: number; output: number }, env: Record<string, string | undefined> = process.env) {
  const [inp, out] = pricesFor(provider, env);
  return (usage.input * inp + usage.output * out) / 1e6;
}
/** Null when another call is allowed, else the message to show. */
export function limitMessage(used: { callsToday: number; usdMonth: number }, limits: { dailyCalls: number; monthlyUsd: number }) {
  if (limits.dailyCalls <= 0 || limits.monthlyUsd <= 0) return "The AI Marketer is turned off on this server.";
  if (used.callsToday >= limits.dailyCalls) return `You've used all ${limits.dailyCalls} AI Marketer requests for today. They reset at midnight UTC.`;
  if (used.usdMonth >= limits.monthlyUsd) return "You've reached this month's AI Marketer budget. It resets on the 1st (UTC).";
  return null;
}
