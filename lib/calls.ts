import { sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";

/** x_read: requests to X (units = posts read). ai_*: one AI generation each (a retry counts as another call). */
export type CallKind = "x_read" | "ai_rewrite" | "ai_voice_analyze" | "ai_voice_compare" | "ai_voice_learn";

/** Adds to today's per-user API call log (api_calls). Never throws: logging must not break the request. */
export async function logCall(userId: string, kind: CallKind, calls = 1, units = 0) {
  if (calls <= 0 && units <= 0) return;
  const day = new Date().toISOString().slice(0, 10);
  const t = schema.apiCalls;
  try {
    await db.insert(t).values({ userId, day, kind, calls, units })
      .onDuplicateKeyUpdate({ set: { calls: sql`${t.calls} + ${calls}`, units: sql`${t.units} + ${units}` } });
  } catch (e) {
    console.warn("api call log failed", (e as { code?: string })?.code ?? (e instanceof Error ? e.message : e));
  }
}
