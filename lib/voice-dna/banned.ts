// Phrases that make a post read like AI wrote it. Every LinkedIn rewrite is checked against this list;
// a hit triggers one automatic regeneration. To ban another phrase, add one entry below.
// No server imports: safe for client components and for `node --test`.

export type BannedRule = {
  /** Shown to the model and in Settings. */
  label: string;
  /** Matches the phrase. Use the `i` flag; `g` is added by the checker. */
  re: RegExp;
  /** Mechanical fix used only as a last resort, after the regeneration still used it. Omit to leave it in. */
  fix?: string;
};

const apos = "['’]";

export const BANNED_PHRASES: BannedRule[] = [
  { label: "Here's the thing", re: new RegExp(`\\bhere${apos}?s the thing\\b[:.,!]?\\s*`, "i"), fix: "" },
  { label: "Let's dive in", re: new RegExp(`\\blet${apos}?s dive (?:in|into)\\b[.!:]?\\s*`, "i"), fix: "" },
  { label: "game-changer", re: /\bgame[- ]?chang(?:er|ers|ing)\b/i, fix: "big shift" },
  { label: "In today's fast-paced world", re: new RegExp(`\\bin today${apos}?s fast[- ]paced (?:world|environment|landscape)\\b,?\\s*`, "i"), fix: "" },
  { label: "Unlock", re: /\bunlock(?:s|ed|ing)?\b/i, fix: "open up" },
  { label: "Elevate", re: /\belevat(?:e|es|ed|ing)\b/i, fix: "raise" },
  { label: "Delve", re: /\bdelv(?:e|es|ed|ing)\b/i, fix: "dig" },
  { label: "It's not just X, it's Y", re: new RegExp(`\\bit${apos}?s not (?:just|only|merely) [^.\\n]{1,80}?[,;—–-]\\s*it${apos}?s\\b`, "i") },
  { label: "Agree? 👇", re: /(?:^|\n)[ \t]*agree\s*\?\s*(?:👇|⬇️|👇🏻|👇🏼|👇🏽|👇🏾|👇🏿)?[ \t]*(?=\n|$)/i, fix: "" },
  { label: "Thoughts?", re: /(?:^|\n)[ \t]*(?:your |any )?thoughts\s*\?\s*(?:👇|⬇️)?[ \t]*(?=\n|$)/i, fix: "" },
];

/** More em dashes than this in one post counts as overuse. */
export const MAX_EM_DASHES = 1;
/** This many lines or more that start with an emoji counts as "an emoji bullet on every line". */
export const MAX_EMOJI_BULLETS = 2;
