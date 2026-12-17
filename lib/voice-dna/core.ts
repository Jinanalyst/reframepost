// Voice DNA: pure logic (types, validation, banned-phrase checks, edit diffs, post selection).
// No server or "@/" imports: used by client components, server code and `node --test`.
import { BANNED_PHRASES, MAX_EMOJI_BULLETS, MAX_EM_DASHES } from "./banned.ts";
import { analyze, type Profile as SimpleProfile } from "../voice.ts";

export type SentenceLength = "short" | "medium" | "long" | "mixed";
export type EmojiFrequency = "none" | "rare" | "moderate" | "heavy";
export type Capitalization = "normal" | "lowercase" | "mixed";

export type VoiceDna = {
  tone: string;
  sentence_length: SentenceLength;
  formality: number; // 1 (very casual) – 5 (very formal)
  hook_patterns: string[];
  closing_patterns: string[];
  signature_phrases: string[];
  formatting: { uses_line_breaks: boolean; uses_lists: boolean; emoji_frequency: EmojiFrequency; capitalization: Capitalization };
  topics: string[];
  avoid: string[];
  sample_posts: string[];
};

export const SENTENCE_LENGTHS: SentenceLength[] = ["short", "medium", "long", "mixed"];
export const EMOJI_FREQUENCIES: EmojiFrequency[] = ["none", "rare", "moderate", "heavy"];
export const CAPITALIZATIONS: Capitalization[] = ["normal", "lowercase", "mixed"];

/** Fewer usable X posts than this: ask the user to paste posts instead. */
export const MIN_X_POSTS = 20;
/** Minimum number of pasted posts. */
export const MIN_PASTED_POSTS = 10;
/** Learning from edits runs once this many approved edits are waiting. */
export const EDITS_PER_LEARNING = 5;

// ---------- validation ----------

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const list = (v: unknown, maxItems: number, maxLen = 200) =>
  (Array.isArray(v) ? v : typeof v === "string" ? [v] : [])
    .map((x) => str(x, maxLen)).filter(Boolean)
    .filter((x, i, a) => a.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i)
    .slice(0, maxItems);
const oneOf = <T extends string>(v: unknown, opts: readonly T[], dflt: T): T => {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  return (opts as readonly string[]).includes(s) ? (s as T) : dflt;
};
const bool = (v: unknown, dflt: boolean) => (typeof v === "boolean" ? v : v === "true" ? true : v === "false" ? false : dflt);
const postText = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim().slice(0, 1500) : "");

/** Coerces model output (or a Settings form) into a valid VoiceDna. Returns null if it isn't a profile at all. */
export function normalizeDna(raw: unknown): VoiceDna | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const f = (o.formatting && typeof o.formatting === "object" ? o.formatting : {}) as Record<string, unknown>;
  const formality = Math.round(Number(o.formality));
  const dna: VoiceDna = {
    tone: str(o.tone, 200),
    sentence_length: oneOf(o.sentence_length, SENTENCE_LENGTHS, "mixed"),
    formality: Number.isFinite(formality) ? Math.min(5, Math.max(1, formality)) : 2,
    hook_patterns: list(o.hook_patterns, 8),
    closing_patterns: list(o.closing_patterns, 8),
    signature_phrases: list(o.signature_phrases, 15, 80),
    formatting: {
      uses_line_breaks: bool(f.uses_line_breaks, true),
      uses_lists: bool(f.uses_lists, false),
      emoji_frequency: oneOf(f.emoji_frequency, EMOJI_FREQUENCIES, "rare"),
      capitalization: oneOf(f.capitalization, CAPITALIZATIONS, "normal"),
    },
    topics: list(o.topics, 10, 80),
    avoid: list(o.avoid, 12),
    sample_posts: (Array.isArray(o.sample_posts) ? o.sample_posts : []).map(postText).filter(Boolean).slice(0, 5),
  };
  // A profile with no tone and no patterns at all is not an answer.
  return dna.tone || dna.hook_patterns.length || dna.signature_phrases.length ? dna : null;
}

/** Parses a model answer (JSON, possibly wrapped in prose or code fences). */
export function parseDnaJson(raw: string): VoiceDna | null {
  let data: unknown;
  try { data = JSON.parse(raw); } catch {
    const m = raw.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { data = JSON.parse(m[0]); } catch { return null; }
  }
  const o = data as Record<string, unknown> | null;
  // Accept {"profile": {...}} / {"voice_dna": {...}} too.
  const inner = o && typeof o === "object" ? (o.profile ?? o.voice_dna ?? o.voiceDna ?? o) : o;
  return normalizeDna(inner);
}

// ---------- posts ----------

const URL_RE = /https?:\/\/\S+/g;
const withoutLinks = (t: string) => t.replace(URL_RE, "").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
/** Written by the user, not a bare link: at least a short sentence once links are removed. */
export const voiceEligible = (text: string) => {
  const t = withoutLinks(text);
  return t.length >= 15 && /\p{L}{2,}/u.test(t);
};

type Scored = { text: string; score: number; createdAt?: Date };
/**
 * Picks what the model reads: the top posts by engagement (the core of the analysis), then the most recent of
 * the rest (breadth). Text without links; character budget keeps the prompt within the model's limits.
 */
export function selectPosts(posts: Scored[], { top = 40, rest = 60, budget = 24_000 } = {}) {
  const clean = posts.map((p) => ({ ...p, text: withoutLinks(p.text) })).filter((p) => voiceEligible(p.text));
  const byScore = [...clean].sort((a, b) => b.score - a.score);
  const topPosts = byScore.slice(0, top);
  const others = byScore.slice(top).sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)).slice(0, rest);
  let used = 0;
  const take = (arr: typeof clean) => arr.filter((p) => {
    const t = p.text.slice(0, 700);
    if (used + t.length > budget) return false;
    used += t.length;
    return true;
  }).map((p) => p.text.slice(0, 700));
  const topTexts = take(topPosts);
  return { top: topTexts, rest: take(others), usable: clean.length };
}

const norm = (s: string) => s.toLowerCase().replace(/https?:\/\/\S+/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/**
 * sample_posts must be the user's real posts, word for word. Keeps the ones that match a source post
 * (replaced by the exact original) and fills up to `want` with the top posts.
 */
export function realSamples(samples: string[], sources: string[], want = 5): string[] {
  const out: string[] = [];
  const srcNorm = sources.map((s) => ({ s, n: norm(s) }));
  for (const sample of samples) {
    const n = norm(sample);
    if (n.length < 10) continue;
    const hit = srcNorm.find((x) => x.n === n || (n.length >= 30 && (x.n.includes(n) || n.includes(x.n.slice(0, 60)))));
    if (hit && !out.includes(hit.s)) out.push(hit.s);
    if (out.length >= want) break;
  }
  for (const s of sources) {
    if (out.length >= Math.min(want, 3) || out.length >= want) break;
    if (!out.includes(s)) out.push(s);
  }
  return out.slice(0, want);
}

// ---------- banned phrases ----------

const EMOJI_START = /^[ \t]*(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{1F51F}\u{0023}-\u{0039}]\u{FE0F}?\u{20E3})/u;
const global = (re: RegExp) => new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");

/** Labels of every banned pattern in `text`. A phrase the source tweet itself uses is the author's own words: allowed. */
export function findBanned(text: string, source = ""): string[] {
  const hits: string[] = [];
  for (const r of BANNED_PHRASES) if (r.re.test(text) && !r.re.test(source)) hits.push(r.label);
  const dashes = (text.match(/—/g) ?? []).length;
  if (dashes > MAX_EM_DASHES && dashes > (source.match(/—/g) ?? []).length) hits.push("em dash (—) overuse");
  const emojiLines = text.split("\n").filter((l) => EMOJI_START.test(l)).length;
  if (emojiLines >= MAX_EMOJI_BULLETS) hits.push("emoji bullets");
  return hits;
}

/** Last-resort mechanical fix after the regeneration still used banned patterns. */
export function scrubBanned(text: string, source = ""): string {
  let t = text;
  for (const r of BANNED_PHRASES) {
    if (r.fix === undefined || r.re.test(source)) continue;
    t = t.replace(global(r.re), (m) => {
      if (r.fix) return /^[A-Z]/.test(m.trim()) ? r.fix[0].toUpperCase() + r.fix.slice(1) : r.fix;
      return m.startsWith("\n") ? "\n" : "";
    });
  }
  if ((t.match(/—/g) ?? []).length > MAX_EM_DASHES) t = t.replace(/\s*—\s*/g, ", ");
  if (t.split("\n").filter((l) => EMOJI_START.test(l)).length >= MAX_EMOJI_BULLETS)
    t = t.split("\n").map((l) => l.replace(new RegExp(`${EMOJI_START.source}\\uFE0F?\\s*`, "u"), "• ")).join("\n");
  // Capitalise a sentence start that lost its first words.
  return t.replace(/(^|\n)([ \t]*)([a-z])/g, (_m, a, b, c) => a + b + c.toUpperCase()).replace(/\n{3,}/g, "\n\n").replace(/[ \t]+\n/g, "\n").trim();
}

// ---------- edits ----------

export type EditDiff = {
  lenBefore: number; lenAfter: number;
  emojiBefore: number; emojiAfter: number;
  linesBefore: number; linesAfter: number;
  hashtagsBefore: number; hashtagsAfter: number;
  removedWords: string[]; addedWords: string[];
};
const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}'’-]+/gu) ?? [];
const emojiCount = (s: string) => (s.match(/\p{Extended_Pictographic}/gu) ?? []).length;
const STOP = new Set("a an the and or but of to in on for with is are was were be it this that i you we my our your at as by from so".split(" "));

/** Small summary of what the user changed, stored with the edit and shown to the model when it learns. */
export function editDiff(before: string, after: string): EditDiff {
  const b = words(before), a = words(after);
  const bs = new Set(b), as = new Set(a);
  const pick = (from: string[], notIn: Set<string>) => [...new Set(from)].filter((w) => !notIn.has(w) && !STOP.has(w) && w.length > 1).slice(0, 25);
  return {
    lenBefore: before.length, lenAfter: after.length,
    emojiBefore: emojiCount(before), emojiAfter: emojiCount(after),
    linesBefore: before.split("\n").filter((l) => l.trim()).length, linesAfter: after.split("\n").filter((l) => l.trim()).length,
    hashtagsBefore: (before.match(/#\w+/g) ?? []).length, hashtagsAfter: (after.match(/#\w+/g) ?? []).length,
    removedWords: pick(b, as), addedWords: pick(a, bs),
  };
}
/** Did the user actually change the post (more than whitespace)? */
export const isRealEdit = (before: string, after: string) => before.replace(/\s+/g, " ").trim() !== after.replace(/\s+/g, " ").trim();

// ---------- history ----------

const LABELS: Record<string, string> = {
  tone: "Tone", sentence_length: "Sentence length", formality: "Formality", hook_patterns: "Hooks", closing_patterns: "Closings",
  signature_phrases: "Signature phrases", topics: "Topics", avoid: "Avoid", sample_posts: "Sample posts",
  "formatting.uses_line_breaks": "Line breaks", "formatting.uses_lists": "Lists", "formatting.emoji_frequency": "Emoji", "formatting.capitalization": "Capitalization",
};
const show = (v: unknown) => (Array.isArray(v) ? `${v.length} item${v.length === 1 ? "" : "s"}` : typeof v === "boolean" ? (v ? "yes" : "no") : String(v));
/** "Emoji: rare → none; Signature phrases: 4 items → 5 items". Empty when nothing changed. */
export function describeChanges(before: VoiceDna | null, after: VoiceDna): string {
  if (!before) return "";
  const flat = (d: VoiceDna): Record<string, unknown> => {
    const { formatting, ...rest } = d;
    return { ...rest, ...Object.fromEntries(Object.entries(formatting).map(([k, v]) => [`formatting.${k}`, v])) };
  };
  const b = flat(before), a = flat(after);
  return Object.keys(LABELS).filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k]))
    .map((k) => (Array.isArray(a[k]) && Array.isArray(b[k]) && (a[k] as unknown[]).length === (b[k] as unknown[]).length
      ? `${LABELS[k]} updated` : `${LABELS[k]}: ${show(b[k])} → ${show(a[k])}`))
    .join("; ");
}

// ---------- prompt ----------

/** The block every voice-aware rewrite gets: the profile (without samples) and the real posts as few-shot examples. */
export function voicePrompt(dna: VoiceDna): string {
  const { sample_posts, ...profile } = dna;
  const examples = sample_posts.map((p, i) => `Example ${i + 1}:\n${p}`).join("\n\n");
  return `AUTHOR'S VOICE DNA (extracted from their own X posts):
${JSON.stringify(profile, null, 2)}

REAL POSTS BY THIS AUTHOR (match this vocabulary, rhythm and tone; never copy their content into the new post):
${examples || "(none)"}

VOICE RULES:
- Follow LinkedIn's form (a short hook before "see more", then the story and what it means, using only what the source says, with readable line breaks), but the vocabulary, rhythm and tone must be the same as this author's X posts.
- Never add expressions this author would not actually use. Prefer their signature phrases where they fit naturally; never force them in.
- Sentence length: ${dna.sentence_length}. Formality: ${dna.formality}/5. Emoji: ${dna.formatting.emoji_frequency}. Capitalization: ${dna.formatting.capitalization}.
- Things this author never does: ${dna.avoid.length ? dna.avoid.join("; ") : "(none listed)"}.`;
}

export function bannedPrompt(): string {
  return `BANNED (these make a post read like AI wrote it; never use them):
${BANNED_PHRASES.map((r) => `- "${r.label}"`).join("\n")}
- More than ${MAX_EM_DASHES} em dash (—) in a post: use a period or comma instead.
- An emoji at the start of every line or bullet.`;
}

// ---------- bridge to the simple voice settings (lib/voice.ts) ----------
// The Create page's quick settings and the draft checks (`guard`) read users.voice_samples. Voice DNA keeps them in step.

/** The simple settings a Voice DNA profile implies. Keeps the user's own notes. */
export function simpleFromDna(dna: VoiceDna, prev?: SimpleProfile | null): SimpleProfile {
  const fromSamples = analyze(dna.sample_posts);
  const avoids = (re: RegExp) => dna.avoid.some((a) => re.test(a));
  const t = dna.tone.toLowerCase();
  const tone: SimpleProfile["tone"] = /reflect|introspect|thoughtful|vulnerab|honest/.test(t) ? "reflective"
    : /conversation|casual|friendly|chatty|humou?r|playful|witty|sarcas/.test(t) ? "conversational"
    : /direct|blunt|concise|no-nonsense|matter-of-fact|data/.test(t) ? "direct" : fromSamples.tone;
  return {
    tone,
    length: dna.sentence_length === "short" ? "short" : dna.sentence_length === "long" ? "long" : "mixed",
    noEmoji: dna.formatting.emoji_frequency === "none",
    noTags: avoids(/hashtag/i) || fromSamples.noTags,
    noQuestions: avoids(/question/i) || fromSamples.noQuestions,
    notes: prev?.notes ?? "",
  };
}

/**
 * A change the user made in the simple settings (e.g. "Remember this: skip emoji") carried into Voice DNA.
 * Returns null when it changes nothing in the profile.
 */
export function dnaWithSimple(dna: VoiceDna, before: SimpleProfile, after: SimpleProfile): VoiceDna | null {
  const next: VoiceDna = { ...dna, formatting: { ...dna.formatting }, avoid: [...dna.avoid] };
  const avoid = (label: string, re: RegExp) => { if (!next.avoid.some((a) => re.test(a))) next.avoid.push(label); };
  if (after.noEmoji && !before.noEmoji) next.formatting.emoji_frequency = "none";
  if (after.noTags && !before.noTags) avoid("hashtags", /hashtag/i);
  if (after.noQuestions && !before.noQuestions) avoid("closing questions", /question/i);
  if (after.length !== before.length) next.sentence_length = after.length;
  next.avoid = next.avoid.slice(0, 12);
  return JSON.stringify(next) === JSON.stringify(dna) ? null : next;
}
