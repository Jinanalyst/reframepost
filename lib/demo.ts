import { guard, rules, readVoice, type SavedVoice } from "./voice";
import { promises as fs } from "fs";
import path from "path";
import { sql } from "drizzle-orm";
import { db, hasDb } from "./db";
import { generate, type Tier } from "./ai/provider";
import { splitPlain } from "./ai/rewrite";
import { WRITING_GUIDE, scrubSlop, slopPrompt } from "./slop";

export const DEMO_LIMIT = 5;
export const DEMO_MAX_INPUT = 500;
export const DEMO_COOKIE = "rf_demo";
// Cheapest capable Groq model. llama-3.1-8b-instant was retired (404), which sent every free draft to NVIDIA.
const DEMO_MODEL = process.env.GROQ_DEMO_MODEL || "openai/gpt-oss-20b";
const DEMO_MAX_TOKENS = 400;

const today = () => new Date().toISOString().slice(0, 10);

// ---- Counter store: the app's MySQL `usage` table; a JSON file when DATABASE_URL is unset (local dev). ----
const FILE = path.join(process.cwd(), ".data", "demo-usage.json");
let fileLock: Promise<unknown> = Promise.resolve();
async function withFile<T>(fn: (data: Record<string, number>) => T): Promise<T> {
  const run = fileLock.then(async () => {
    let data: Record<string, number> = {};
    try { data = JSON.parse(await fs.readFile(FILE, "utf8")); } catch {}
    const d = today();
    for (const k of Object.keys(data)) if (k.slice(-10) < d) delete data[k]; // drop old days
    const out = fn(data);
    await fs.mkdir(path.dirname(FILE), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(data));
    return out;
  });
  fileLock = run.catch(() => {});
  return run;
}

export async function getCount(key: string, day = today()): Promise<number> {
  if (!hasDb()) return withFile((d) => d[`${key}|${day}`] ?? 0);
  const [rows] = (await db.execute(sql`SELECT \`count\` FROM \`usage\` WHERE \`key\` = ${key} AND \`day\` = ${day} LIMIT 1`)) as unknown as [{ count: number }[]];
  return Number(rows[0]?.count ?? 0);
}
/** Adds `by` (±1) and returns the new count. */
export async function bump(key: string, by: 1 | -1, day = today()): Promise<number> {
  if (!hasDb()) return withFile((d) => { const k = `${key}|${day}`; d[k] = Math.max(0, (d[k] ?? 0) + by); return d[k]; });
  if (by > 0) await db.execute(sql`INSERT INTO \`usage\` (\`key\`, \`day\`, \`count\`) VALUES (${key}, ${day}, 1) ON DUPLICATE KEY UPDATE \`count\` = \`count\` + 1`);
  else await db.execute(sql`UPDATE \`usage\` SET \`count\` = GREATEST(\`count\` - 1, 0) WHERE \`key\` = ${key} AND \`day\` = ${day}`);
  return getCount(key, day);
}

// Signed-in free users get an individual allowance. Guests share the IP and browser limits.
function keys(ip:string, cid:string|null, userId?:string) {
  if (userId) return ["full-demo-user:"+userId];
  return ["full-demo-ip:"+ip, ...(cid ? ["full-demo-visitor:"+cid] : [])];
}

export async function demoRemaining(ip:string,cid:string|null,userId?:string,day=today()) {
  const counts=await Promise.all(keys(ip,cid,userId).map(k=>getCount(k,day)));
  return Math.max(0, DEMO_LIMIT-Math.max(...counts));
}

// Hold the request's UTC date through generation so a failure after midnight
// releases yesterday's reservation, never a draft from the new day.
export async function demoReserve(ip:string,cid:string,userId?:string,day=today()) {
  if (await demoRemaining(ip,cid,userId,day) <= 0) return null;
  const counts=await Promise.all(keys(ip,cid,userId).map(k=>bump(k,1,day)));
  const remaining=DEMO_LIMIT-Math.max(...counts);
  if(remaining<0) {
    await demoRelease(ip,cid,userId,day);
    return null;
  }
  return {day,remaining};
}

export async function demoRelease(ip:string,cid:string,userId?:string,day=today()) {
  await Promise.all(keys(ip,cid,userId).map(k=>bump(k,-1,day)));
}

const SYSTEM = "Use business data for relevance only. Avoid unsolicited promotion and invented claims, testimonials or results. Rewrite the source as one complete LinkedIn post in the author's voice. Return only JSON with string fields hook and body. Keep it concise with a clear opening, then short paragraphs. " + rules + "\n\n" + WRITING_GUIDE + "\n\n" + slopPrompt();

function parse(raw: string): { hook: string; body: string } | null {
  let o: unknown;
  try { o = JSON.parse(raw); } catch { const m = raw.match(/\{[\s\S]*\}/); if (!m) return null; try { o = JSON.parse(m[0]); } catch { return null; } }
  const r = o as { hook?: unknown; body?: unknown };
  const hook = typeof r?.hook === "string" ? r.hook.trim() : "";
  const body = typeof r?.body === "string" ? r.body.trim() : "";
  if (!hook && !body) return null;
  if (!hook || hook.split("\n").length > 2) return splitPlain([hook, body].filter(Boolean).join("\n\n"));
  return { hook, body: body.startsWith(hook) ? body.slice(hook.length).trim() : body };
}

export async function demoRewrite(tweet: string, tier: Tier, saved?: SavedVoice,business?:unknown) {
  const voice = tier === "paid" && saved ? readVoice(saved) : undefined;
  const user = JSON.stringify({source:tweet,voice,business});
  const usable = (raw:string) => {
    const post = parse(raw);
    const text = post ? [post.hook,post.body].filter(Boolean).join("\n\n") : "";
    if (!text || text.length>3000 || !guard(tweet,text,voice?.profile)) return null;
    // No edit pass here (free tier, tight timeout): fix leftover stock phrases mechanically if that stays safe.
    const scrubbed = scrubSlop(text,tweet);
    return scrubbed && guard(tweet,scrubbed,voice?.profile) ? scrubbed : text;
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await generate(SYSTEM, user, {
      tier, model: tier === "free" ? DEMO_MODEL : undefined, maxTokens: DEMO_MAX_TOKENS,
      accept: text=>!!usable(text),
    }).catch(e=>{ if (attempt===1) throw e; return ""; });
    const text=usable(raw);
    if (text) return {text,source:tweet};
  }
  throw new Error("Model returned no usable post");
}
