import { generate } from "./provider";

export const FORMATS = ["story", "insight", "short"] as const;
export type Format = (typeof FORMATS)[number];
/** One LinkedIn version: `hook` is what shows above "…see more"; the full post is hook + "\n\n" + body. */
export type Version = { format: Format; hook: string; body: string };
/** Full post text per format (hook + "\n\n" + body). Kept for the editor, onboarding and the queue. */
export type Outputs = Record<Format, string>;

const SYSTEM = `You turn a high-performing tweet into three LinkedIn posts, one per format. Return ONLY JSON in exactly this shape:
{"versions": [
  {"format": "story", "hook": string, "body": string},
  {"format": "insight", "hook": string, "body": string},
  {"format": "short", "hook": string, "body": string}
]}

Formats:
- story: first-person narrative, short lines separated by blank lines, ends with one question.
- insight: a bold claim, then exactly 3 bullets starting with "• ", then one takeaway line.
- short: 3-5 lines in total, punchy.

Hook and body:
- "hook" is the opening of the post that appears before LinkedIn's "…see more" cut.
- The hook must be 1–2 short lines, max ~140 characters total, using "\\n" for the line break.
- The hook must make the reader want to click "see more": a surprising number, a tension, or a bold claim. Do not open with "I'm excited to share" or similar.
- "body" is the rest of the post. It must not repeat the hook.
- The full post is hook + "\\n\\n" + body.

Rules: Keep 3 or fewer hashtags (prefer none). No emoji spam. No tweet slang (lol, ngl, thread 🧵). Never invent numbers or facts that are not in the tweet. Keep the author's voice. Plain text only inside the strings.`;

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

function toVersion(format: Format, v: unknown): Version | null {
  if (typeof v === "string") return v.trim() ? { format, ...splitPlain(v) } : null;
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  let hook = typeof o.hook === "string" ? clean(o.hook) : "";
  let body = typeof o.body === "string" ? clean(o.body) : "";
  if (!hook && !body) {
    const text = [o.text, o.post, o.content].find((x) => typeof x === "string") as string | undefined;
    return text?.trim() ? { format, ...splitPlain(text) } : null;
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

export async function rewrite(tweet: string, voiceSamples: string[] = [], variation = 0): Promise<{ versions: Version[]; outputs: Outputs }> {
  const voice = voiceSamples.length ? `\n\nAuthor's voice samples:\n${voiceSamples.slice(0, 3).join("\n---\n")}` : "";
  const user = `Tweet:\n${tweet}${voice}${variation ? `\n\nGive a noticeably different take (variation ${variation}).` : ""}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const versions = parseVersions(await generate(SYSTEM, user).catch((e) => { if (attempt === 1) throw e; return ""; }));
    if (versions) return { versions, outputs: Object.fromEntries(versions.map((v) => [v.format, fullText(v)])) as Outputs };
  }
  throw new Error("Model returned no usable versions");
}
