import Groq from "groq-sdk";

// All AI calls go through generate(). Server-side only: keys never reach the browser.
// Primary: NVIDIA (OpenAI-compatible, GLM) when NVIDIA_API_KEY is set. Fallback: Groq when GROQ_API_KEY is set.
// `opts.model` / `opts.maxTokens` are Groq settings for the homepage demo (cheap model, short output);
// `opts.temperature` is used by the LinkedIn rewrite (lower = sticks closer to the tweet's facts).
type Opts = { model?: string; maxTokens?: number; temperature?: number };

const NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions";
const NVIDIA_TIMEOUT_MS = 45_000;
// If GLM reasons at all, those tokens count toward max_tokens: leave room on top of the answer.
const NVIDIA_REASONING_ROOM = 2048;
const NVIDIA_DEFAULT_MAX = 4096;

export const aiConfigured = () => !!(process.env.NVIDIA_API_KEY || process.env.GROQ_API_KEY);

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

export async function generate(system: string, user: string, opts: Opts = {}): Promise<string> {
  if (!process.env.NVIDIA_API_KEY) return groq(system, user, opts);
  try {
    return await nvidia(system, user, opts);
  } catch (e) {
    if (!process.env.GROQ_API_KEY) throw e;
    console.warn("NVIDIA failed, falling back to Groq:", e instanceof Error ? e.message : e);
    return groq(system, user, opts);
  }
}
