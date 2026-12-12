import { guard, rules } from "./voice";
import { promises as fs } from "fs";
import path from "path";
import { sql } from "drizzle-orm";
import { db, hasDb } from "./db";
import { generate } from "./ai/provider";
import { splitPlain } from "./ai/rewrite";

/** One complete post per free trial. */
export const DEMO_LIMIT = 1; // per visitor (browser cookie, for good) AND per IP per day (so clearing cookies doesn't reset it)
export const DEMO_MAX_INPUT = 500;
export const DEMO_COOKIE = "rf_demo";
const DEMO_MODEL = "llama-3.1-8b-instant"; // cheapest Groq model; pinned on purpose
const DEMO_MAX_TOKENS = 400;

const today = () => new Date().toISOString().slice(0, 10);
/** Day value for counters that never reset. */
const EVER = "1970-01-01";

// ---- Counter store: the app's MySQL `usage` table; a JSON file when DATABASE_URL is unset (local dev). ----
const FILE = path.join(process.cwd(), ".data", "demo-usage.json");
let fileLock: Promise<unknown> = Promise.resolve();
async function withFile<T>(fn: (data: Record<string, number>) => T): Promise<T> {
  const run = fileLock.then(async () => {
    let data: Record<string, number> = {};
    try { data = JSON.parse(await fs.readFile(FILE, "utf8")); } catch {}
    const d = today();
    for (const k of Object.keys(data)) if (!k.endsWith(`|${d}`) && !k.endsWith(`|${EVER}`)) delete data[k]; // drop old days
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

/** [key, day]: the IP counter resets daily, the visitor (cookie) counter never does. */
const keys = (ip: string, cid: string): [string, string][] => [[`full-demo-ip:${ip}`, today()], [`full-demo-visitor:${cid}`, EVER]];

/** Free tries left: the lower of the IP and the visitor counters. */
export async function demoRemaining(ip: string, cid: string | null) {
  const counts = await Promise.all(keys(ip, cid ?? "-").map(([k, day], i) => (i === 1 && !cid ? 0 : getCount(k, day))));
  return Math.max(0, DEMO_LIMIT - Math.max(...counts));
}
/** Reserves one preview on both counters; false (and nothing reserved) if either is over the limit. */
export async function demoReserve(ip: string, cid: string) {
  const ks = keys(ip, cid);
  if ((await demoRemaining(ip, cid)) <= 0) return false;
  const after = await Promise.all(ks.map(([k, day]) => bump(k, 1, day)));
  if (after.some((c) => c > DEMO_LIMIT)) { await demoRelease(ip, cid); return false; } // lost a race
  return true;
}
/** Gives the preview back (AI call failed: don't charge the visitor for our error). */
export async function demoRelease(ip: string, cid: string) {
  await Promise.all(keys(ip, cid).map(([k, day]) => bump(k, -1, day)));
}

const SYSTEM = "Rewrite the source as one complete LinkedIn post in the author's voice. Return only JSON with string fields hook and body. Keep it concise with a clear opening, then short paragraphs. " + rules;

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

export async function demoRewrite(tweet: string) {
  const user = `Tweet:\n${tweet}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await generate(SYSTEM, user, { model: DEMO_MODEL, maxTokens: DEMO_MAX_TOKENS }).catch((e) => { if (attempt === 1) throw e; return ""; });
    const post = parse(raw);
    if (post) {
      const text=[post.hook,post.body].filter(Boolean).join("\n\n");
      if (text.length<=3000 && guard(tweet,text)) return {text,source:tweet};
    }
  }
  throw new Error("Model returned no usable post");
}
