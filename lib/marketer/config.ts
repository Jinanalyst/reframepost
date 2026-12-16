// AI Marketer settings. No imports: the tests load this file directly with Node.

type Env = Record<string, string | undefined>;
const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return v?.trim() && Number.isFinite(n) && n >= 0 ? n : fallback;
};

/**
 * Estimated USD per million tokens [input, output], by provider name from lib/ai/provider.ts.
 * Estimates only: set the real prices with MARKETER_PRICE_NVIDIA / _GROQ / _CLAUDE = "input,output".
 */
export const DEFAULT_PRICES: Record<string, [number, number]> = {
  NVIDIA: [0.5, 2],
  Groq: [0.15, 0.75],
  Claude: [5, 25],
};

export function pricesFor(provider: string, env: Env = process.env): [number, number] {
  const raw = env[`MARKETER_PRICE_${provider.toUpperCase()}`];
  const m = raw?.split(",").map((s) => Number(s.trim()));
  if (m && m.length === 2 && m.every((n) => Number.isFinite(n) && n >= 0)) return [m[0], m[1]];
  return DEFAULT_PRICES[provider] ?? [5, 25]; // unknown provider: price it like the most expensive one
}

/** Per-user limits. MARKETER_DAILY_CALLS (default 40) and MARKETER_MONTHLY_CAP_USD (default 2). 0 turns the Marketer off. */
export function marketerLimits(env: Env = process.env) {
  return { dailyCalls: Math.floor(num(env.MARKETER_DAILY_CALLS, 40)), monthlyUsd: num(env.MARKETER_MONTHLY_CAP_USD, 2) };
}

export const TASKS_PER_DAY = 5;
export const MAX_TASKS_PER_DAY = 12; // daily + ones added from chat
export const CHAT_HISTORY = 12; // messages sent back to the model
