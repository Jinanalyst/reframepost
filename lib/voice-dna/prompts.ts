// Prompts for Voice DNA analysis and learning. No server imports.

export const ANALYZE_SYSTEM = `You study how one person writes on X so their LinkedIn posts can sound exactly like them.
Describe HOW they write (voice, rhythm, structure, word choice), not just what they talk about.
Return ONLY valid JSON with exactly these keys:
{
  "tone": string,                 // 3–8 words, e.g. "direct, self-deprecating, data-driven"
  "sentence_length": "short" | "medium" | "long" | "mixed",
  "formality": 1 | 2 | 3 | 4 | 5, // 1 = very casual, 5 = very formal
  "hook_patterns": string[],      // 3–6 ways they open posts, each a short template plus a real example from their posts
  "closing_patterns": string[],   // 2–5 ways they end posts
  "signature_phrases": string[],  // 3–12 words or expressions they really use often, copied as written
  "formatting": {
    "uses_line_breaks": boolean,
    "uses_lists": boolean,
    "emoji_frequency": "none" | "rare" | "moderate" | "heavy",
    "capitalization": "normal" | "lowercase" | "mixed"
  },
  "topics": string[],             // 3–8 subjects they write about most
  "avoid": string[],              // 4–10 styles absent from their writing that would sound fake for them (e.g. corporate jargon, hashtags, exclamation marks, motivational clichés)
  "sample_posts": string[]        // 3–5 posts copied WORD FOR WORD from TOP POSTS that best show their voice
}
Base every field on the posts given. TOP POSTS (their best-performing) count most; OTHER POSTS confirm patterns.
Write descriptions in English; copy signature_phrases and sample_posts in the original language, unchanged.`;

export function analyzeUser(top: string[], rest: string[]) {
  return `TOP POSTS (${top.length}):\n${top.map((t, i) => `[${i + 1}] ${t}`).join("\n\n")}${rest.length ? `\n\nOTHER POSTS (${rest.length}):\n${rest.map((t, i) => `[${i + 1}] ${t}`).join("\n\n")}` : ""}`;
}

export const LEARN_SYSTEM = `You keep a writer's Voice DNA profile up to date. The writer edited AI-written LinkedIn posts before publishing.
Each edit shows the generated text, their final text and a summary of the difference.
Update the profile ONLY where several edits clearly agree (e.g. they always delete emoji → emoji_frequency "none";
they always cut the closing question → add it to "avoid"; they keep shortening sentences → sentence_length "short").
Leave every other field exactly as it is. Never change sample_posts.
Return ONLY valid JSON: {"profile": <the full updated profile, same keys as the current one>, "changes": string[]}
"changes" lists each change in plain words, e.g. "You always delete emoji, so emoji is now: none". Empty list if nothing should change.`;
