// Phrases that make a post read like AI wrote it. The list itself lives in lib/slop.ts (one list for every check);
// this module keeps the names Voice DNA, Settings and the tests already use. To ban another phrase, add it there.
// No server imports: safe for client components and for `node --test`.
import { SLOP_PHRASES, type SlopRule } from "../slop.ts";

export type BannedRule = SlopRule;

/** The "block" rules: a hit triggers one automatic regeneration, then a mechanical fix where one exists. */
export const BANNED_PHRASES: BannedRule[] = SLOP_PHRASES.filter((r) => r.level === "block");

export { MAX_EM_DASHES, MAX_EMOJI_BULLETS } from "../slop.ts";
