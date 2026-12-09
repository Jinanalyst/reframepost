import Groq from "groq-sdk";

// Swap this one function to move to Claude / OpenAI later.
export async function generate(system: string, user: string): Promise<string> {
  const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
  const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
  const res = await groq.chat.completions.create({
    model,
    temperature: 0.7,
    response_format: { type: "json_object" },
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
  });
  return res.choices[0]?.message?.content ?? "";
}
