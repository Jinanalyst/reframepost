// AI-slop detector: one list for every check (rewrite, Hook Lab, demo, Studio's Anti-Slop Guard, Settings).
// Pure: no server or "@/" imports, so client components and `node --test` can use it.
//
// "block" rules are phrases that read as AI-written in almost any post: a draft using one is regenerated or fixed.
// "warn" rules are patterns that are fine once but slop when they shape the whole post: they go to the edit pass.
// A pattern the source itself uses is the author's own words and never counts.

export type SlopLevel = "block" | "warn";
export type SlopRule = {
  /** Shown to the model, in Settings and in Studio. */
  label: string;
  /** Matches the phrase. Use the `i` flag; `g` is added by the checker. */
  re: RegExp;
  level: SlopLevel;
  /** Mechanical fix, used only as a last resort. Omit to leave the phrase for a regeneration or the edit pass. */
  fix?: string;
};
export type SlopHit = { label: string; level: SlopLevel };

const a = "['’]"; // straight or curly apostrophe
const r = (src: string) => new RegExp(src, "i");

export const SLOP_PHRASES: SlopRule[] = [
  // Openers and bridges
  { label: "Here's the thing", re: r(`\\bhere${a}?s the thing\\b[:.,!]?\\s*`), level: "block", fix: "" },
  { label: "Here's the kicker", re: r(`\\bhere${a}?s the kicker\\b[:.,!]?\\s*`), level: "block", fix: "" },
  { label: "Let's dive in", re: r(`\\blet${a}?s dive (?:in|into)\\b[.!:]?\\s*`), level: "block", fix: "" },
  { label: "deep dive", re: /\bdeep[- ]dive\b/i, level: "block", fix: "close look" },
  { label: "In today's fast-paced world", re: r(`\\bin today${a}?s (?:fast[- ]paced |digital |ever[- ]changing )?(?:world|environment|landscape|age)\\b,?\\s*`), level: "block", fix: "" },
  { label: "Let that sink in", re: /\blet that sink in\b[.!]?\s*/i, level: "block", fix: "" },
  { label: "Read that again", re: /\bread that again\b[.!]?\s*/i, level: "block", fix: "" },
  { label: "The truth is", re: /\bthe (?:truth|reality) is\b,?\s*/i, level: "block", fix: "" },
  { label: "Buckle up", re: /\bbuckle up\b[.!,]?\s*/i, level: "block", fix: "" },
  { label: "Imagine a world", re: /\bimagine a world\b/i, level: "block" },
  { label: "Plot twist", re: /\bplot twist\b[:.!]?\s*/i, level: "block", fix: "" },
  { label: "Spoiler:", re: /\bspoiler(?: alert)?:\s*/i, level: "block", fix: "" },
  // Announcement fluff
  { label: "Thrilled / excited to announce", re: /\b(?:i['’]?m |we['’]?re |so )?(?:thrilled|excited|delighted|humbled) to (?:share|announce)\b/i, level: "block" },
  { label: "The journey is just beginning", re: /\bthe journey (?:is just|has only just) begun?(?:ning)?\b/i, level: "block" },
  { label: "Leap of faith", re: /\bleap of faith\b/i, level: "block" },
  // Buzzwords
  { label: "game-changer", re: /\bgame[- ]?chang(?:er|ers|ing)\b/i, level: "block", fix: "big shift" },
  { label: "Unlock", re: /\bunlock(?:s|ed|ing)?\b/i, level: "block", fix: "open up" },
  { label: "Elevate", re: /\belevat(?:e|es|ed|ing)\b/i, level: "block", fix: "raise" },
  { label: "Delve", re: /\bdelv(?:e|es|ed|ing)\b/i, level: "block", fix: "dig" },
  { label: "Supercharge", re: /\bsupercharg(?:e|es|ed|ing)\b/i, level: "block", fix: "speed up" },
  { label: "Revolutionize", re: /\brevolutioni[sz](?:e|es|ed|ing)\b/i, level: "block", fix: "change" },
  { label: "Harness the power", re: /\bharness(?:ing)? the power of\b/i, level: "block", fix: "use" },
  { label: "Level up", re: /\blevel(?:ed|ing)? up\b/i, level: "block", fix: "improve" },
  { label: "Secret sauce", re: /\bsecret sauce\b/i, level: "block", fix: "edge" },
  { label: "A testament to", re: /\ba testament to\b/i, level: "block", fix: "proof of" },
  { label: "Ever-evolving", re: /\bever[- ](?:evolving|changing)\b/i, level: "block", fix: "changing" },
  { label: "Seamless", re: /\bseamless(?:ly)?\b/i, level: "block", fix: "smooth" },
  // The verb only: "we had no leverage" is fine.
  { label: "Leverage", re: /\bleverag(?:e|es|ed|ing) (?:the|our|your|their|this|that|these|its|my|it|AI|data)\b/i, level: "block" },
  { label: "Synergy", re: /\bsynerg(?:y|ies)\b/i, level: "block" },
  { label: "Thought leader", re: /\bthought leader(?:s|ship)?\b/i, level: "block" },
  { label: "Crushing it", re: /\bcrushing it\b/i, level: "block" },
  { label: "Cutting-edge", re: /\bcutting[- ]edge\b/i, level: "block", fix: "new" },
  { label: "Navigate the landscape", re: /\bnavigat(?:e|es|ed|ing) the (?:complexit(?:y|ies)|landscape|challenges|waters)\b/i, level: "block" },
  { label: "Tapestry / realm / embark", re: /\b(?:rich tapestry|tapestry of|in the realm of|embark(?:ed|ing)? on)\b/i, level: "block" },
  { label: "Pivotal / paramount / transformative", re: /\b(?:pivotal|paramount|transformative)\b/i, level: "block" },
  // "It's not just X, it's Y" and its two-sentence cousin
  { label: "It's not just X, it's Y", re: r(`\\bit${a}?s not (?:just|only|merely|about) [^.\\n]{1,80}?(?:[,;—–-]|\\.\\s+)\\s*it${a}?s\\b`), level: "block" },
  // Contrast-pair framing: "This isn't X. It's Y." / "X isn't about Y. It's about Z." / "Not X. Y."
  { label: "This isn't X. It's Y.", re: r(`\\b(?:this|that|it)(?: is|${a}s) not [^.\\n]{1,60}\\.\\s+(?:it|this|that)${a}?s\\b|\\b(?:this|that|it) isn${a}?t [^.\\n]{1,60}\\.\\s+(?:it|this|that)${a}?s\\b`), level: "block" },
  { label: "X isn't about Y. It's about Z.", re: r(`\\b(?:isn${a}?t|is not|wasn${a}?t|was not) (?:really |just |only )?about [^.\\n]{1,60}[.,;]\\s+(?:it|this|that)(?:${a}s| is| was) (?:really |all )?about\\b`), level: "block" },
  { label: "Not X. Y.", re: /(?:^|\n|[.!?]\s+)Not (?:a |an |the )?[^.\n]{1,30}\.\s+(?:A |An |The )?[^.\n]{1,30}\.(?=\s|$)/, level: "warn" },
  { label: "That's the real lesson", re: r(`\\b(?:that|this)${a}?s? (?:is )?the (?:real |whole |actual )?(?:lesson|secret|takeaway)\\b[.!]?`), level: "block" },
  // Assistant-register words
  { label: "Crucial", re: /\bcrucial(?:ly)?\b/i, level: "block", fix: "important" },
  { label: "Robust", re: /\brobust\b/i, level: "block", fix: "solid" },
  { label: "Streamline", re: /\bstreamlin(?:e|es|ed|ing)\b/i, level: "block", fix: "simplify" },
  { label: "Empower", re: /\bempower(?:s|ed|ing|ment)?\b/i, level: "block" },
  { label: "Foster", re: /\bfoster(?:s|ed|ing)?\b/i, level: "block", fix: "build" },
  // Engagement bait
  { label: "Agree? 👇", re: /(?:^|\n)[ \t]*(?:agree|agree or disagree)\s*\?\s*(?:👇|⬇️|👇🏻|👇🏼|👇🏽|👇🏾|👇🏿)?[ \t]*(?=\n|$)/i, level: "block", fix: "" },
  { label: "Thoughts?", re: /(?:^|\n)[ \t]*(?:your |any )?thoughts\s*\?\s*(?:👇|⬇️)?[ \t]*(?=\n|$)/i, level: "block", fix: "" },
  { label: "What do you think?", re: /\b(?:what do you think|what(?:['’]s| is) your take|how about you|who else)\b[^?\n]{0,40}\?/i, level: "block" },
  { label: "Comment below", re: /\b(?:drop (?:a|your) (?:comment|thoughts)|comment below|let me know in the comments|share your thoughts)\b[^.\n]{0,40}[.!]?/i, level: "block" },
  { label: "Follow / repost for more", re: /(?:♻️\s*)?\b(?:follow (?:me )?for more|repost (?:this )?if|tag someone who|let['’]s connect)\b[^.\n]{0,40}[.!]?/i, level: "block" },
  // Korean
  { label: "여러분의 생각은?", re: /여러분(?:의 생각|은 어떻게 생각)/, level: "block" },
  { label: "댓글로 알려주세요", re: /댓글로 (?:알려|남겨)/, level: "block" },
  { label: "놀라운 여정 / 새로운 여정의 시작", re: /놀라운 여정|새로운 여정의 시작|여정은 이제 시작/, level: "block" },
  { label: "기쁜 소식을 전합니다", re: /기쁜 소식을 전/, level: "block" },
  { label: "게임 체인저", re: /게임\s?체인저/, level: "block" },
  // Warn: fine once, slop as a habit
  { label: "Here's why / how / what", re: r(`(?:^|\\n|[.!]\\s)here${a}?s (?:why|how|what)\\b[^\\n.]{0,40}:`), level: "warn" },
  { label: "Self-answered question", re: /(?:^|\n|[.!]\s)(?:the (?:result|lesson|kicker|catch|best part|secret|twist|answer|takeaway)|why|how|what happened|the reason)\?(?=\s)/i, level: "warn" },
  { label: "No X. No Y. Just Z.", re: /\bno [^.\n]{1,40}\.\s+no [^.\n]{1,40}\.\s+just\b/i, level: "warn" },
  { label: "At the end of the day", re: /\bat the end of the day\b/i, level: "warn" },
  { label: "In conclusion / ultimately", re: /(?:^|\n|[.!]\s)(?:in conclusion|ultimately|in summary|the bottom line(?: is)?)[,:]/i, level: "warn" },
  { label: "Unpopular opinion / hot take", re: /\b(?:unpopular opinion|hot take)\s*:/i, level: "warn" },
  { label: "X, not Y", re: /\b\w+(?: \w+){0,3}, not (?:a |an |the )?\w+(?: \w+){0,3}[.!]/i, level: "warn" },
  { label: "The lesson / takeaway line", re: /(?:^|\n)[ \t]*(?:the )?(?:lesson|takeaway|moral)(?: here)?(?: is)?\s*[:?]/i, level: "warn" },
];

/** More em dashes than this in one post counts as overuse. */
export const MAX_EM_DASHES = 1;
/** A dash used as punctuation: em dash, or an en dash / hyphen with spaces around it (models swap these in to dodge the em-dash check). */
const DASH = /\s*—\s*|[ \t]+[–-][ \t]+/;
/** This many lines or more that start with an emoji counts as "an emoji bullet on every line". */
export const MAX_EMOJI_BULLETS = 2;

const EMOJI_START = /^[ \t]*(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{1F51F}\u{0023}-\u{0039}]\u{FE0F}?\u{20E3})/u;
const INTENSIFIERS = /\b(?:truly|really|incredibly|absolutely|literally|deeply|genuinely|extremely|insanely|massively|super)\b/gi;
const global = (re: RegExp) => new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
const count = (s: string, re: RegExp) => (s.match(global(re)) ?? []).length;

const paragraphs = (t: string) => t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const sentences = (t: string) => t.split(/(?<=[.!?。！？])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
const wordCount = (s: string) => (s.match(/[\p{L}\p{N}'’]+/gu) ?? []).length;

/**
 * Every sentence on a line of its own: the "broetry" rhythm. Six or more blocks of text, and at least 75% of them a
 * single short sentence. Lists are not counted (their items are meant to be short).
 */
export function staccato(text: string): boolean {
  const blocks = text.split("\n").map((l) => l.trim()).filter((l) => l && !/^(?:[-•*·]|\d+[.)])\s/.test(l));
  if (blocks.length < 6) return false;
  const short = blocks.filter((b) => sentences(b).length === 1 && wordCount(b) <= 10).length;
  return short / blocks.length >= 0.75;
}

/** Every slop pattern in `text`, block rules first. Patterns that also occur in `source` are skipped. */
export function findSlop(text: string, source = ""): SlopHit[] {
  const hits: SlopHit[] = [];
  for (const rule of SLOP_PHRASES) if (rule.re.test(text) && !rule.re.test(source)) hits.push({ label: rule.label, level: rule.level });
  const dashes = count(text, DASH);
  if (dashes > MAX_EM_DASHES && dashes > count(source, DASH)) hits.push({ label: "em dash (—) overuse", level: "block" });
  if (text.split("\n").filter((l) => EMOJI_START.test(l)).length >= MAX_EMOJI_BULLETS) hits.push({ label: "emoji bullets", level: "block" });
  if (staccato(text) && !staccato(source)) hits.push({ label: "one sentence per line throughout", level: "warn" });
  if (count(text, INTENSIFIERS) >= 3 && count(text, INTENSIFIERS) > count(source, INTENSIFIERS)) hits.push({ label: "stacked intensifiers (really, truly…)", level: "warn" });
  if (count(text, /!/) > Math.max(1, count(source, /!/))) hits.push({ label: "exclamation marks", level: "warn" });
  return hits.sort((x, y) => (x.level === y.level ? 0 : x.level === "block" ? -1 : 1));
}

/** The words matched by block phrase rules (not dashes or emoji bullets), as written in `text`: for "Stock phrase" flags. */
export function stockPhrases(text: string, source = ""): string[] {
  const out = new Set<string>();
  for (const rule of SLOP_PHRASES) {
    if (rule.level !== "block" || rule.re.test(source)) continue;
    const m = text.match(rule.re);
    if (m) out.add(m[0].replace(/[\s:.,!]+$/, "").trim());
  }
  return [...out].filter(Boolean);
}

export const blockHits =(text: string, source = "") => findSlop(text, source).filter((h) => h.level === "block").map((h) => h.label);

/** Mechanical last-resort fix for block rules that have one. Keeps the author's own phrases. */
export function scrubSlop(text: string, source = ""): string {
  let t = text;
  for (const rule of SLOP_PHRASES) {
    if (rule.fix === undefined || rule.re.test(source)) continue;
    t = t.replace(global(rule.re), (m) => {
      if (rule.fix) return /^[A-Z]/.test(m.trim()) ? rule.fix[0].toUpperCase() + rule.fix.slice(1) : rule.fix;
      return m.startsWith("\n") ? "\n" : "";
    });
  }
  if (count(t, DASH) > MAX_EM_DASHES && count(t, DASH) > count(source, DASH)) t = t.replace(global(DASH), ", ").replace(/\s*—\s*/g, ", ");
  if (t.split("\n").filter((l) => EMOJI_START.test(l)).length >= MAX_EMOJI_BULLETS)
    t = t.split("\n").map((l) => l.replace(new RegExp(`${EMOJI_START.source}\\uFE0F?\\s*`, "u"), "• ")).join("\n");
  // Capitalise a sentence start that lost its first words.
  return t.replace(/(^|\n|[.!?]\s+)([ \t]*)([a-z])/g, (_m, p, b, c) => p + b + c.toUpperCase()).replace(/\n{3,}/g, "\n\n").replace(/[ \t]+\n/g, "\n").replace(/ {2,}/g, " ").trim();
}

/** The writing guidance every generator gets: what to do, then what never to do. */
export const WRITING_GUIDE = `HOW TO WRITE:
- Sound like the author talking to a peer, not like a brand or a coach. Plain verbs, concrete nouns from the source, no adjectives the source doesn't earn.
- Open with the most specific thing the source has: a number, an action, a result or a blunt claim.
- Vary sentence length. Group related sentences into short paragraphs of 1–3 sentences; don't put every sentence on its own line unless the author's real posts do.
- End on the last real point from the source. No added moral, lesson, advice, summary line or invitation to comment.
- Keep the author's certainty: don't soften a claim into "maybe"/"것 같다", and don't make a hedge sound certain.
- Use the author's signature phrases only where the source's meaning already fits them. Never bolt one on as a closer.
- Correct grammar, spelling and punctuation. Keep names and terms spelled as in the source.`;

/** Never-use list for prompts, generated from SLOP_PHRASES so the prompt and the checks never drift apart. */
export function slopPrompt(): string {
  const block = SLOP_PHRASES.filter((x) => x.level === "block").map((x) => x.label).join("; ");
  const warn = SLOP_PHRASES.filter((x) => x.level === "warn").map((x) => x.label).join("; ");
  return `NEVER USE (these make a post read like AI wrote it): ${block}; more than ${MAX_EM_DASHES} em dash (—) per post; an emoji at the start of every line.
AVOID AS HABITS: ${warn}; one sentence per line throughout; stacked intensifiers (really, truly, incredibly); exclamation marks.`;
}
