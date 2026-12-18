import Anthropic from "@anthropic-ai/sdk";
import Groq from "groq-sdk";

// All AI calls go through generate(). Server-side only: keys never reach the browser.
// Paid: Claude → NVIDIA → Groq. Free: Groq → NVIDIA, never Claude.
// Only Groq uses the demo model override. maxTokens is the task output budget.
// `opts.temperature` is used by the LinkedIn rewrite (lower = sticks closer to the tweet's facts).
export type Tier = "free" | "paid";
type Effort = "low" | "medium" | "high";
// `claudeModel` / `effort` let one task (the LinkedIn rewrite, the edit pass) differ from the ANTHROPIC_* defaults.
type Opts = { tier?: Tier; accept?: (text: string) => boolean; model?: string; maxTokens?: number; temperature?: number; claudeModel?: string; effort?: Effort };

const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const NVIDIA_TIMEOUT_MS = 45_000;
// If GLM reasons at all, those tokens count toward max_tokens: leave room on top of the answer.
const NVIDIA_REASONING_ROOM = 2048;
const NVIDIA_DEFAULT_MAX = 4096;

const CLAUDE_TIMEOUT_MS = 60_000;
// Adaptive thinking tokens count toward max_tokens: more effort, more room on top of the answer.
const THINKING_ROOM: Record<Effort, number> = { low: 1024, medium: 4096, high: 8192 };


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
  const client = new Groq({ apiKey: process.env.GROQ_API_KEY, ...(opts.tier==="free" ? { maxRetries:0, timeout:12000 } : {}) });
  const model = opts.model || process.env.GROQ_MODEL || "openai/gpt-oss-120b";
  const res = await client.chat.completions.create({
    model,
    temperature: opts.temperature ?? 0.7,
    // gpt-oss reasons first and those tokens count toward max_tokens: keep it short so small budgets still get an answer.
    ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" as const } : {}),
    ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
    response_format: { type: "json_object" },
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
  });
  const choice = res.choices[0];
  if (!choice?.message?.content?.trim() || choice.finish_reason === "length") throw new Error("Incomplete Groq response");
  return choice.message.content;
}

// Prompts request JSON directly and parsers extract the object from the answer.
async function claude(system: string, user: string, opts: Opts): Promise<string> {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: CLAUDE_TIMEOUT_MS, maxRetries: 0 });
  const effort: Effort = opts.effort || (process.env.ANTHROPIC_EFFORT as Effort) || "low";
  const res = await client.messages.create({
    model: opts.claudeModel || process.env.ANTHROPIC_MODEL || "claude-haiku-5-5",
    max_tokens: (opts.maxTokens ?? 4096) + THINKING_ROOM[effort],
    output_config: { effort },
    system,
    messages: [{ role: "user", content: user }],
  });
  if (res.stop_reason === "max_tokens") throw new Error("Claude output truncated");
  if (res.stop_reason === "refusal") throw new Error("Claude refused");
  const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
  if (!text) throw new Error(`Claude empty answer (${res.stop_reason})`);
  return text;
}

type Provider = { name: string; key: string; run: (s: string, u: string, o: Opts) => Promise<string> };
const claudeProvider: Provider = { name:"Claude", key:"ANTHROPIC_API_KEY", run:claude };
const nvidiaProvider: Provider = { name:"NVIDIA", key:"NVIDIA_API_KEY", run:nvidia };
const groqProvider: Provider = { name:"Groq", key:"GROQ_API_KEY", run:groq };
const routes: Record<Tier, Provider[]> = {
  free: [groqProvider, nvidiaProvider],
  paid: [claudeProvider, nvidiaProvider, groqProvider],
};
const configured = (tier:Tier = "paid") => routes[tier].filter(p=>process.env[p.key]?.trim());
export const aiConfigured = (tier:Tier = "paid") => configured(tier).length > 0;

// Tries each configured provider in order; throws the last error if all fail.
export async function generate(system: string, user: string, opts: Opts = {}): Promise<string> {
  const chain = configured(opts.tier);
  if (!chain.length) throw new Error("No AI provider configured");
  let last: unknown;
  for (const [i, p] of chain.entries()) {
    try {
      const text = await p.run(system, user, opts);
      if (opts.accept && !opts.accept(text)) throw new Error("Unusable model response");
      return text;
    } catch (e) {
      last = e;
      const next = chain[i + 1];
      if (next) console.warn(`${p.name} failed, falling back to ${next.name}:`, e instanceof Error ? e.name : "Error");
    }
  }
  throw last;
}
