// Anti-Slop Guard: pattern checks on a draft, run live as the user types (pure: browser and tests).
// They catch common problems only. They can't check facts, names or context: the user still has to.

const FIGURE = /(?:[$€£₩]\s?)?\d+(?:[.,]\d+)*(?:\s?(?:%|x|k|m|b|명|원|개|배))?/gi;
/** "1,200", "1200" and "1.2k" are kept apart on purpose: a changed figure is worth a look. */
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "").replace(/,(?=\d{3}\b)/g, "");

export function figures(text: string) {
  return [...new Set((text.match(FIGURE) ?? []).map(norm).filter((f) => /\d/.test(f)))];
}

export const CLICHES = [
  "here's the thing", "game-changer", "game changer", "unlock", "dive in", "deep dive", "in today's world", "in today's fast-paced",
  "let that sink in", "it's not about", "the secret sauce", "level up", "supercharge", "revolutionize", "elevate your", "harness the power",
  "buckle up", "a testament to", "navigate the", "ever-evolving", "seamless", "leverage", "synergy", "thought leader", "crushing it",
  "agree?", "thoughts?", "what do you think?",
];

export type GuardResult = {
  figures: { ok: boolean; added: string[] };
  cliches: string[];
  addedQuestion: boolean;
  hashtags: boolean;
  ok: boolean;
};

const endsWithQuestion = (s: string) => /\?\s*$/.test(s.trim());

/** Checks `text` against what it was made from (`source`, the original tweet or notes). */
export function guard(text: string, source: string): GuardResult {
  const have = new Set(figures(source));
  // A tracking link's short code isn't a claim.
  const clean = text.replace(/https?:\/\/\S+/g, "");
  const added = source.trim() ? figures(clean).filter((f) => !have.has(f)) : [];
  const low = clean.toLowerCase();
  const cliches = CLICHES.filter((c) => low.includes(c));
  const addedQuestion = endsWithQuestion(clean) && !endsWithQuestion(source);
  const hashtags = /(^|\s)#[\p{L}\p{N}_]+/u.test(clean) && !/(^|\s)#[\p{L}\p{N}_]+/u.test(source);
  return { figures: { ok: added.length === 0, added }, cliches, addedQuestion, hashtags, ok: !added.length && !cliches.length && !addedQuestion && !hashtags };
}
