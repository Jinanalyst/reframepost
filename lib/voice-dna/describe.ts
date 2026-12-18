// Voice DNA in plain words: what the Voice DNA page shows instead of a form.
import type { VoiceDna } from "./core";

const LENGTH: Record<VoiceDna["sentence_length"], string> = {
  short: "Short sentences, one idea each",
  medium: "Medium-length sentences",
  long: "Long, detailed sentences",
  mixed: "A mix of short and long sentences",
};
const EMOJI: Record<VoiceDna["formatting"]["emoji_frequency"], string> = {
  none: "No emoji",
  rare: "Emoji only once in a while",
  moderate: "Some emoji",
  heavy: "Plenty of emoji",
};

const clean = (s: string) => s.trim().replace(/[.\s]+$/, "");

/** One headline ("You sound direct and practical.") and a few short lines on how the person writes. */
export function describeVoice(dna: VoiceDna) {
  const tone = clean(dna.tone);
  const headline = tone ? `You sound ${tone.charAt(0).toLowerCase()}${tone.slice(1)}.` : "Your voice is learned.";
  const style = [
    LENGTH[dna.sentence_length],
    dna.formality <= 2 ? "Casual, like talking to a friend" : dna.formality >= 4 ? "Formal and polished" : "Neither casual nor formal",
    dna.formatting.uses_line_breaks ? "Lots of line breaks" : "Few line breaks",
    dna.formatting.uses_lists ? "Uses lists" : null,
    EMOJI[dna.formatting.emoji_frequency],
    dna.formatting.capitalization === "lowercase" ? "Writes in lowercase" : null,
  ].filter((s): s is string => !!s);
  return {
    headline,
    style,
    opens: dna.hook_patterns.map(clean).filter(Boolean).slice(0, 2),
    closes: dna.closing_patterns.map(clean).filter(Boolean).slice(0, 2),
    phrases: dna.signature_phrases.map(clean).filter(Boolean).slice(0, 6),
    never: dna.avoid.map(clean).filter(Boolean).slice(0, 4),
    example: dna.sample_posts.find((p) => p.trim().length > 0)?.trim() ?? null,
  };
}
