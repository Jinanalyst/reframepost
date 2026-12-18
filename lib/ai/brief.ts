// Step 1 of generation: the message brief (see brief-core.ts). Optional: on any failure the rewrite works without it.
import { generate } from "./provider";
import { BRIEF_SYSTEM, parseBrief, type Brief } from "./brief-core";
export { type Brief } from "./brief-core";

/** The brief must not eat the rewrite's time: past this it is skipped. */
const BRIEF_TIMEOUT_MS = 10_000;

export const briefEnabled = () => (process.env.BRIEF ?? "").toLowerCase() !== "off";

/** A checked brief, or null (disabled, timed out, unusable answer). Never throws. */
export async function makeBrief(source: string, context: { business?: unknown; objective?: string | null }, onCall?: () => void): Promise<Brief | null> {
  if (!briefEnabled()) return null;
  onCall?.();
  const user = JSON.stringify({ source, context: { business: context.business ?? null, objective: context.objective ?? null } });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const raw = await Promise.race([
      generate(BRIEF_SYSTEM, user, { temperature: 0.2, maxTokens: 900, effort: "low" }),
      new Promise<string>((resolve) => { timer = setTimeout(() => resolve(""), BRIEF_TIMEOUT_MS); }),
    ]);
    return raw ? parseBrief(raw, source) : null;
  } catch (e) {
    console.error("Message brief failed, writing without it:", (e as Error).message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
