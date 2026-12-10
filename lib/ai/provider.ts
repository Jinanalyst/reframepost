import Anthropic from "@anthropic-ai/sdk";
import Groq from "groq-sdk";

// All AI calls go through generate(). Server-side only: keys never reach the browser.
// Order: NVIDIA (GLM) → Groq → Claude, skipping any provider whose key is unset.
// `opts.model` / `opts.maxTokens` are Groq settings for the homepage demo (cheap model, short output);
// `opts.temperature` is used by the LinkedIn rewrite (lower = sticks closer to the tweet's facts).
type Opts = { model?: string; maxTokens?: number; temperature?: number };

const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const NVIDIA_TIMEOUT_MS = 45_000;
// If GLM reasons at all, those tokens count toward max_tokens: leave room on top of the answer.
const NVIDIA_REASONING_ROOM = 2048;
const NVIDIA_DEFAULT_MAX = 4096;

const CLAUDE_TIMEOUT_MS = 60_000;

export const aiConfigured = () => !!(process.env.NVIDIA_API_KEY || process.env.GROQ_API_KEY || process.env.ANTHROPIC_API_KEY);

async function nvidia(system: string, user: string, opts: Opts): Promise<string> {
  const res = await fetch(NVIDIA_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.NVIDIA_API_KEY}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      model: process.env.NVIDIA_MODEL || "z-ai/glm-5.3-flash",
      temperature: opts.temperature ?? 0.7,
      top_p: 1,
      // GLM otherwise reasons for ~5,000 tokens (~80 s) before a 5-style rewrite. "low" answers directly.
      reasoning_effort: process.env.NVIDIA_REASONING_EFFORT || "low",
      max_tokens: opts.maxTokens ? opts.maxTokens + NVIDIA_REASONING_ROOM : NVIDIA_DEFAULT_MAX,
      stream: false,
      response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    }),
    signal: AbortSignal.timeout(NVIDIA_TIMEOUT_MS),
  });
  // Status only: the body can echo request details.
  if (!res.ok) throw new Error(`NVIDIA ${res.status}`);
  const j = (await res.json()) as { choices?: { message?: { content?: string | null }; finish_reason?: string }[] };
  const c = j.choices?.[0];
  const content = (c?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  if (!content) throw new Error(`NVIDIA empty answer (${c?.finish_reason ?? "no choice"})`);
  return content;
}

async function groq(system: string, user: string, opts: Opts): Promise<string> {
  const client = new Groq({ apiKey: process.env.GROQ_API_KEY });
  const res = await client.chat.completions.create({
    model: opts.model || process.env.GROQ_MODEL || "openai/gpt-oss-120b",
    temperature: opts.temperature ?? 0.7,
    ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
    response_format: { type: "json_object" },
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
  });
  return res.choices[0]?.message?.content ?? "";
}

// Claude: last fallback. No temperature (the model rejects sampling params) and no JSON mode:
// the prompts already ask for JSON and the parsers pull the {...} out of the text.
async function claude(system: string, user: string, _opts: Opts): Promise<string> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: CLAUDE_TIMEOUT_MS, maxRetries: 1 });
  const res = await client.beta.messages.create({
    model: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
    max_tokens: 16000,
    output_config: { effort: (process.env.ANTHROPIC_EFFORT as "low" | "medium" | "high") || "low" },
    // On a safety decline the API retries on another Claude model inside the same call.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    messages: [{ role: "user", content: user }],
  });
  if (res.stop_reason === "refusal") throw new Error("Claude refused");
  const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
  if (!text) throw new Error(`Claude empty answer (${res.stop_reason})`);
  return text;
}

type Provider = { name: string; key: string; run: (s: string, u: string, o: Opts) => Promise<string> };
const PROVIDERS: Provider[] = [
  { name: "NVIDIA", key: "NVIDIA_API_KEY", run: nvidia },
  { name: "Groq", key: "GROQ_API_KEY", run: groq },
  { name: "Claude", key: "ANTHROPIC_API_KEY", run: claude },
];

// Tries each configured provider in order; throws the last error if all fail.
export async function generate(system: string, user: string, opts: Opts = {}): Promise<string> {
  const chain = PROVIDERS.filter((p) => process.env[p.key]);
  if (!chain.length) throw new Error("No AI provider configured");
  let last: unknown;
  for (const [i, p] of chain.entries()) {
    try {
      return await p.run(system, user, opts);
    } catch (e) {
      last = e;
      const next = chain[i + 1];
      if (next) console.warn(`${p.name} failed, falling back to ${next.name}:`, e instanceof Error ? e.message : e);
    }
  }
  throw last;
}
