import { z } from "zod";
import { generate, type Tier } from "./ai/provider";
import { bump, getCount } from "./demo";

/** Free Tweet Hook Checker (lead magnet). No login; limited per IP per day. */
export const HOOK_LIMIT = 10;
export const HOOK_MAX_INPUT = 280;
const HOOK_MAX_TOKENS = 2400; // the default model reasons before answering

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
  // Full rewritten tweet. Checked on its own (see tweetOk): a bad one hides its card, not the whole result.
  recommended_tweet: z.string().trim().optional().catch(undefined),
});
export type HookResult = z.infer<typeof HookResult>;

const SYSTEM = `You are an editor who rates the FIRST LINE (the hook) of a tweet draft. Rate the writing only. You cannot know reach or performance; never claim or imply that.
Return ONLY JSON in exactly this shape:
{"score": int 0-100, "verdict": string, "tip": string,
 "subscores": {"hook": int, "clarity": int, "length": int, "curiosity": int},
 "notes": {"hook": string, "clarity": string, "length": string, "curiosity": string},
 "rewrites": [string, string, string],
 "recommended_tweet": string}

- score: overall hook quality. Be honest and spread scores out: most drafts land 45-85; reserve 90+ for excellent hooks.
- subscores: hook = does line one stop the scroll; clarity = one idea, plain words; length = short lines, easy to scan; curiosity = does line one make people want the rest.
- verdict: one short line (max 70 chars) summing it up, e.g. "Solid idea. The first line doesn't pull yet."
- tip: one line (max 110 chars) naming the single best fix.
- notes: one short line each (max 70 chars), specific to this draft.
- rewrites: three different, stronger FIRST LINES for this draft (max 120 chars each). Keep the author's facts and voice; never invent numbers or facts not in the draft. No hashtags, no emoji.
- recommended_tweet: the author's WHOLE draft rewritten as one ready-to-post tweet, max 280 characters.
  Rewrite their draft only: keep their idea, their voice and their language (a Korean draft gets a Korean tweet).
  Never invent numbers, results, names or experiences that are not in the draft.
  Lead with the most specific fact in the draft. Keep full sentences. Break lines only between separate ideas, never to split one sentence into fragments. No hashtags and no emoji unless the draft has them. No AI cliches ("Here's the thing", "game-changer", "unlock", "dive in", "In today's world").
  If the draft is already strong, change as little as possible.
Tone: plain, like the author talking to a peer. Never use the words "viral" or "virality". Plain text only inside strings.`;

const BANNED = /viral/i;
const HASHTAG = /(^|\s)#[\p{L}\p{N}_]+/u;
const EMOJI = /\p{Extended_Pictographic}/u;
export const TWEET_MAX = 280;

/** recommended_tweet is usable: fits a tweet and adds no hashtags, emoji or "viral" the draft didn't have. */
function tweetOk(t: string | undefined, draft: string): t is string {
  if (!t || t.length > TWEET_MAX) return false;
  for (const re of [HASHTAG, EMOJI, BANNED]) if (re.test(t) && !re.test(draft)) return false;
  return true;
}

function parse(raw: string, draft: string): HookResult | null {
  let o: unknown;
  try { o = JSON.parse(raw); } catch {
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { o = JSON.parse(m[0]); } catch { return null; }
  }
  const r = HookResult.safeParse(o);
  if (!r.success) return null;
  // Our copy promise: no reach/virality claims anywhere in the output.
  // recommended_tweet keeps the author's own words, so it is checked against the draft in tweetOk instead.
  const { recommended_tweet, ...rest } = r.data;
  if (BANNED.test(JSON.stringify(rest))) return null;
  return { ...rest, recommended_tweet: tweetOk(recommended_tweet, draft) ? recommended_tweet : undefined };
}

/**
 * One AI call returns the score, the first lines and recommended_tweet. Unusable JSON: retry once, then throw.
 * Good JSON but an unusable recommended_tweet (over 280 characters, etc.): retry once too; after that the
 * score is returned without recommended_tweet and the page hides that card.
 */
export async function checkHook(tweet: string, tier: Tier): Promise<HookResult> {
  const user = `Tweet draft:\n${tweet}`;
  let fallback: HookResult | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await generate(SYSTEM, user, { tier, maxTokens: HOOK_MAX_TOKENS, accept: text=>!!parse(text,tweet) }).catch((e) => { if (attempt === 1 && !fallback) throw e; return ""; });
    const out = parse(raw, tweet);
    if (out?.recommended_tweet) return out;
    fallback ??= out;
  }
  if (fallback) return fallback;
  throw new Error("Model returned no usable hook check");
}
