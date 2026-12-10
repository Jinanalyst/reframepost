import { generate } from "./provider";

import { FORMATS, LINKEDIN_MAX, type Format } from "./formats";
export { FORMATS, FORMAT_LABELS, LINKEDIN_MAX, type Format } from "./formats";
/** One LinkedIn version: `hook` is what shows above "…see more"; the full post is hook + "\n\n" + body. */
export type Version = { format: Format; hook: string; body: string };
/** Full post text per format (hook + "\n\n" + body). Kept for the editor, onboarding and the queue. */
export type Outputs = Record<Format, string>;

const SYSTEM = `You turn a high-performing tweet into five LinkedIn posts, one per format. Return ONLY JSON in exactly this shape:
{"versions": [
  {"format": "story", "hook": string, "body": string},
  {"format": "insight", "hook": string, "body": string},
  {"format": "list", "hook": string, "body": string},
  {"format": "contrarian", "hook": string, "body": string},
  {"format": "short", "hook": string, "body": string}
]}

Formats:
- story: first-person narrative, short lines separated by blank lines, ends with one question.
  - The story may contain ONLY events the tweet states. Never add scenes, actions, results, people, competitors, customers, traffic, timelines (days, weeks, months) or counts the tweet doesn't give.
  - If the tweet is an opinion with no events, the "story" is the author's change of mind: what they used to believe, what they believe now, and why, in general terms.
  - If the tweet has events, retell only those, in order, then reflect on them.
  - Example (shape only; never reuse its wording). Tweet: "Meetings without an agenda are just expensive chats."
    Bad story (invented): "Last quarter our team held 60 meetings. I tracked them for 4 weeks and cut half."
    Good story: "I used to accept every meeting invite.\\n\\nNo agenda? I went anyway.\\n\\nNow I see those were just expensive chats.\\n\\nAn agenda is the price of my time.\\n\\nDo you still go to meetings with no agenda?"
- insight: a bold claim, then exactly 3 bullets starting with "• ", then one takeaway line.
- list: numbered lessons or takeaways.
  - hook: ONE line with a number and the time span or experience behind it, ending with a colon, e.g. "7 years of building products taught me 5 things:". The count of items is always a fair number to use; use a time span or experience ONLY if the tweet states it, otherwise build the hook from what the tweet does say (e.g. "Shipping fast taught me 4 things:").
  - body: 3 to 7 items, numbered "1. ", "2. ", "3. " (digit, period, space). Never emoji numbers (1️⃣) or bullets (•). Each item is one short key sentence, optionally followed by one short explanation line. Leave one blank line between items. No markdown: never use ** or __ (LinkedIn shows them literally).
  - The number in the hook MUST equal the number of items in the body. Write the items first, count them, then write the hook.
  - If the tweet gives too little to support many items, use fewer items (minimum 3). Every item must follow from the tweet.
  - Explanation lines start at the left edge: no leading spaces or indentation.
  - Last line: a one-sentence summary or one short question to the reader, e.g. "Which one would you add?"
  - Whole post 600–1,300 characters. Reach the length by giving every item its explanation line, never by adding facts.
- contrarian: challenge a common belief.
  - hook: state a belief many people hold, then refute it right away, e.g. "Everyone says you need more followers.\\nYou don't."
  - body structure: why the belief is wrong, 2–3 reasons, what to do instead, one closing line, then one question that invites comments, e.g. "Agree or disagree?"
  - If the tweet is not itself contrarian, find the common misconception that the tweet's main point contradicts and flip THAT. Never reverse the tweet's meaning.
  - Assertive, but never hostile: no attacks on specific people or companies, no mockery, no profanity.
  - Short sentences; a line break after every 1–2 sentences.
  - Whole post 500–1,200 characters. Reach the length by explaining each reason in 2 short lines, never by adding facts.
- short: 3-5 lines in total, punchy.

Hook and body:
- "hook" is the opening of the post that appears before LinkedIn's "…see more" cut.
- The hook must be 1–2 short lines, max ~140 characters total, using "\\n" for the line break.
- The hook must make the reader want to click "see more": a surprising number, a tension, or a bold claim. Do not open with "I'm excited to share" or similar.
- "body" is the rest of the post. It must not repeat the hook.
- The full post is hook + "\\n\\n" + body, and must stay under 3,000 characters.

Rules for every format:
- Output only the post text itself. No preamble or commentary such as "Here's your post:" or "Sure!".
- Write in the same language as the tweet. A Korean tweet gets Korean posts, a Spanish tweet Spanish posts, and so on.
- Never invent numbers, statistics, studies, quotes, job history, years of experience or company names that are not in the tweet. That includes made-up quantities and timelines ("hundreds of DMs", "every day", "in a week") and made-up events the author did not mention. General reasoning is fine; new facts about the author are not.
- Hashtags: 0–3, only at the very end of the body (prefer none). No emoji spam. No tweet slang (lol, ngl, thread 🧵). No markdown. Keep the author's voice. Plain text only inside the strings.`;

/** Below the provider's 0.7 default: keeps the posts closer to what the tweet actually says. */
const REWRITE_TEMPERATURE = 0.5;

const clean = (s: string) => s.replace(/\r\n?/g, "\n").trim();

/** Fallback for plain text: hook = text before the first blank line (max 2 lines), body = the rest. */
export function splitPlain(text: string): { hook: string; body: string } {
  const t = clean(text);
  const m = /\n[ \t]*\n/.exec(t);
  const head = m ? t.slice(0, m.index) : t;
  const tail = m ? t.slice(m.index + m[0].length) : "";
  const lines = head.split("\n");
  const hook = lines.slice(0, 2).join("\n").trim();
  const overflow = lines.slice(2).join("\n").trim();
  return { hook, body: [overflow, tail.trim()].filter(Boolean).join("\n\n") };
}

// "Here's your LinkedIn post:" / "Sure! …:" style lead-ins the model sometimes adds despite the prompt.
const PREAMBLE = /^(?:sure[!,.]?\s*)?(?:here(?:'|’)?s|here is|below is)\b[^\n]{0,60}:\s*\n+/i;
/** Post-only text: no lead-in, no markdown bold/italics markers (LinkedIn shows them literally). */
const tidy = (s: string) => clean(clean(s).replace(PREAMBLE, "").replace(/\*\*|__/g, "").replace(/^[ \t]+/gm, ""));

/** Cuts a post to LinkedIn's limit at the last paragraph, line or sentence break that fits. */
export function clipPost(text: string, max = LINKEDIN_MAX) {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  for (const sep of ["\n\n", "\n", ". "]) {
    const i = head.lastIndexOf(sep);
    if (i > max * 0.6) return head.slice(0, sep === ". " ? i + 1 : i).trimEnd();
  }
  return head.trimEnd();
}

function toVersion(format: Format, v: unknown): Version | null {
  if (typeof v === "string") return v.trim() ? { format, ...splitPlain(tidy(v)) } : null;
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  let hook = typeof o.hook === "string" ? tidy(o.hook) : "";
  let body = typeof o.body === "string" ? tidy(o.body) : "";
  if (!hook && !body) {
    const text = [o.text, o.post, o.content].find((x) => typeof x === "string") as string | undefined;
    return text?.trim() ? { format, ...splitPlain(tidy(text)) } : null;
  }
  // Hook too long (blank line or >2 lines) or missing: re-split the whole post.
  if (!hook || /\n\s*\n/.test(hook) || hook.split("\n").length > 2) ({ hook, body } = splitPlain([hook, body].filter(Boolean).join("\n\n")));
  // Body must not repeat the hook.
  if (body.startsWith(hook)) body = body.slice(hook.length).trim();
  return hook ? { format, hook, body } : null;
}

/** Accepts {"versions":[...]}, a bare array, or {"story": string | {hook, body}, ...}. Returns null if any format is missing. */
export function parseVersions(raw: string): Version[] | null {
  let data: unknown;
  try { data = JSON.parse(raw); } catch {
    // Some models wrap JSON in prose or code fences.
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { data = JSON.parse(m[0]); } catch { return null; }
  }
  const byFormat: Partial<Record<Format, unknown>> = {};
  const list = Array.isArray(data) ? data : (data as { versions?: unknown })?.versions;
  if (Array.isArray(list)) {
    list.forEach((item, i) => {
      const f = (item as { format?: unknown })?.format;
      const format = FORMATS.includes(f as Format) ? (f as Format) : FORMATS[i];
      if (format && !(format in byFormat)) byFormat[format] = item;
    });
  } else if (data && typeof data === "object") {
    for (const f of FORMATS) byFormat[f] = (data as Record<string, unknown>)[f];
  }
  const out = FORMATS.map((f) => toVersion(f, byFormat[f]));
  return out.every(Boolean) ? (out as Version[]) : null;
}

export const fullText = (v: Pick<Version, "hook" | "body">) => (v.body ? `${v.hook}\n\n${v.body}` : v.hook);

// "one" is left out on purpose: it's a pronoun far more often than a count.
const NUM_WORDS: Record<string, string> = { two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10", eleven: "11", twelve: "12", twenty: "20", thirty: "30", fifty: "50", hundred: "100" };
const VAGUE = /\b(dozens|hundreds|thousands|millions)\b/gi;
function numbersIn(s: string) {
  const out = new Set<string>(s.match(/\d+(?:[.,]\d+)?/g) ?? []);
  for (const w of s.toLowerCase().match(/\b[a-z]+\b/g) ?? []) if (NUM_WORDS[w]) out.add(NUM_WORDS[w]);
  for (const w of s.match(VAGUE) ?? []) out.add(w.toLowerCase());
  return out;
}
/** Numbers (or "dozens", "hundreds"…) in the post that the tweet never gave: the clearest sign of an invented story. */
export function inventedNumbers(post: string, tweet: string) {
  const given = numbersIn(tweet);
  return [...numbersIn(post)].filter((n) => !given.has(n));
}

export async function rewrite(tweet: string, voiceSamples: string[] = [], variation = 0): Promise<{ versions: Version[]; outputs: Outputs }> {
  const voice = voiceSamples.length ? `\n\nAuthor's voice samples:\n${voiceSamples.slice(0, 3).join("\n---\n")}` : "";
  const user = `Tweet:\n${tweet}${voice}${variation ? `\n\nGive a noticeably different take (variation ${variation}).` : ""}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    let versions = parseVersions(await generate(SYSTEM, user, { temperature: REWRITE_TEMPERATURE }).catch((e) => { if (attempt === 1) throw e; return ""; }));
    if (!versions) continue;
    // Story is the format most prone to making up events; numbers the tweet never gave are the tell. Ask again once.
    const story = versions.find((v) => v.format === "story");
    if (attempt === 0 && story && inventedNumbers(fullText(story), tweet).length) continue;
    // Over LinkedIn's 3,000 characters: ask again once; on the last try, cut at a clean break instead.
    if (versions.some((v) => fullText(v).length > LINKEDIN_MAX)) {
      if (attempt === 0) continue;
      versions = versions.map((v) => ({ format: v.format, ...splitPlain(clipPost(fullText(v))) }));
    }
    return { versions, outputs: Object.fromEntries(versions.map((v) => [v.format, fullText(v)])) as Outputs };
  }
  throw new Error("Model returned no usable versions");
}
