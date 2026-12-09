import { z } from "zod";
import { generate } from "./ai/provider";
import { bump, getCount } from "./demo";

/** Free Tweet Hook Checker (lead magnet). No login; limited per IP per day. */
export const HOOK_LIMIT = 10;
export const HOOK_MAX_INPUT = 280;
const HOOK_MAX_TOKENS = 2000; // the default model reasons before answering

const key = (ip: string) => `hook-ip:${ip}`;

export async function hookRemaining(ip: string) {
  return Math.max(0, HOOK_LIMIT - (await getCount(key(ip))));
}
/** Reserves one check; false (nothing reserved) when the IP is at the limit. */
export async function hookReserve(ip: string) {
  if ((await hookRemaining(ip)) <= 0) return false;
  if ((await bump(key(ip), 1)) > HOOK_LIMIT) { await bump(key(ip), -1); return false; } // lost a race
  return true;
}
/** Gives the check back when the AI failed: our error, not the visitor's. */
export const hookRelease = (ip: string) => bump(key(ip), -1);

const Num = z.coerce.number().transform((n) => Math.max(0, Math.min(100, Math.round(n))));
const Line = z.string().trim().min(1).max(300);
export const HookResult = z.object({
  score: Num,
  verdict: Line,
  tip: Line,
  subscores: z.object({ hook: Num, clarity: Num, length: Num, curiosity: Num }),
  notes: z.object({ hook: Line, clarity: Line, length: Line, curiosity: Line }),
  rewrites: z.array(z.string().trim().min(1).max(280)).length(3),
});
export type HookResult = z.infer<typeof HookResult>;

const SYSTEM = `You are an editor who rates the FIRST LINE (the hook) of a tweet draft. Rate the writing only. You cannot know reach or performance; never claim or imply that.
Return ONLY JSON in exactly this shape:
{"score": int 0-100, "verdict": string, "tip": string,
 "subscores": {"hook": int, "clarity": int, "length": int, "curiosity": int},
 "notes": {"hook": string, "clarity": string, "length": string, "curiosity": string},
 "rewrites": [string, string, string]}

- score: overall hook quality. Be honest and spread scores out: most drafts land 45-85; reserve 90+ for excellent hooks.
- subscores: hook = does line one stop the scroll; clarity = one idea, plain words; length = short lines, easy to scan; curiosity = does line one make people want the rest.
- verdict: one short line (max 70 chars) summing it up, e.g. "Solid idea. The first line doesn't pull yet."
- tip: one line (max 110 chars) naming the single best fix.
- notes: one short line each (max 70 chars), specific to this draft.
- rewrites: three different, stronger FIRST LINES for this draft (max 120 chars each). Keep the author's facts and voice; never invent numbers or facts not in the draft. No hashtags, no emoji.
Tone: short, punchy, plain. Never use the words "viral" or "virality". Plain text only inside strings.`;

const BANNED = /viral/i;

function parse(raw: string): HookResult | null {
  let o: unknown;
  try { o = JSON.parse(raw); } catch {
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { o = JSON.parse(m[0]); } catch { return null; }
  }
  const r = HookResult.safeParse(o);
  if (!r.success) return null;
  // Our copy promise: no reach/virality claims anywhere in the output.
  if (BANNED.test(JSON.stringify(r.data))) return null;
  return r.data;
}

/** Calls Groq; on unusable JSON it retries once, then throws. */
export async function checkHook(tweet: string): Promise<HookResult> {
  const user = `Tweet draft:\n${tweet}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await generate(SYSTEM, user, { maxTokens: HOOK_MAX_TOKENS }).catch((e) => { if (attempt === 1) throw e; return ""; });
    const out = parse(raw);
    if (out) return out;
  }
  throw new Error("Model returned no usable hook check");
}
