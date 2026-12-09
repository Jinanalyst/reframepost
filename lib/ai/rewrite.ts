import { z } from "zod";
import { generate } from "./provider";

export const Outputs = z.object({ story: z.string().min(1), insight: z.string().min(1), short: z.string().min(1) });
export type Outputs = z.infer<typeof Outputs>;

const SYSTEM = `You turn a high-performing tweet into three LinkedIn posts. Return ONLY JSON: {"story": string, "insight": string, "short": string}.
- story: first-person narrative, short lines separated by blank lines, ends with one question.
- insight: a bold claim line, then exactly 3 bullets starting with "• ", then one takeaway line.
- short: 3-5 lines, punchy.
Rules: the FIRST TWO lines of every post must work as a hook before LinkedIn's "...see more" cut. Keep 3 or fewer hashtags (prefer none). No emojis spam. No tweet slang (lol, ngl, thread 🧵). Never invent numbers or facts that are not in the tweet. Keep the author's voice. Plain text only.`;

export async function rewrite(tweet: string, voiceSamples: string[] = [], variation = 0): Promise<Outputs> {
  const voice = voiceSamples.length ? `\n\nAuthor's voice samples:\n${voiceSamples.slice(0, 3).join("\n---\n")}` : "";
  const user = `Tweet:\n${tweet}${voice}${variation ? `\n\nGive a noticeably different take (variation ${variation}).` : ""}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await generate(SYSTEM, user);
      return Outputs.parse(JSON.parse(raw));
    } catch (e) {
      if (attempt === 1) throw e;
    }
  }
  throw new Error("unreachable");
}
