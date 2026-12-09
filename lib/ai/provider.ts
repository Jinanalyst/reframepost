import Groq from "groq-sdk";

// Swap this one function to move to Claude / OpenAI later.
// `opts` is used only by the homepage demo (cheap model, short output); the app's defaults are unchanged.
export async function generate(system: string, user: string, opts: { model?: string; maxTokens?: number } = {}): Promise<string> {
  const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
  const model = opts.model || process.env.GROQ_MODEL || "openai/gpt-oss-120b";
  const res = await groq.chat.completions.create({
    model,
    temperature: 0.7,
    ...(opts.maxTokens ? { max_tokens: opts.maxTokens } : {}),
    response_format: { type: "json_object" },
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
  });
  return res.choices[0]?.message?.content ?? "";
}
