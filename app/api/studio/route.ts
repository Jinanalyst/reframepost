import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentUser, hasAccess } from "@/lib/session";
import { MODES } from "@/lib/calendar/core";
import { CalendarError } from "@/lib/calendar/server";
import { approve, removeDraft, saveText, studioData } from "@/lib/studio/server";
import { aiConfigured } from "@/lib/ai/provider";
import { checkHook, HOOK_MAX_INPUT } from "@/lib/hook";
import { consume } from "@/lib/usage";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const err = (error: string, status = 400, extra: object = {}) => NextResponse.json({ error, ...extra }, { status });
async function run(fn: () => Promise<unknown>) {
  try { return NextResponse.json(await fn(), { headers: { "Cache-Control": "no-store" } }); }
  catch (e) {
    if (e instanceof CalendarError) return err(e.message, e.status, e.extra);
    console.error("studio error", e instanceof Error ? e.message : e);
    return err("Something went wrong. Try again.", 500);
  }
}
async function gate() { const u = await currentUser(); return hasAccess(u) ? u : null; }

export async function GET() {
  const u = await gate();
  if (!u) return err("Unauthorized", 401);
  return run(() => studioData(u.id, u.timezone || "UTC", u.slots));
}

const Text = z.string().max(3000);
const Post = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), draftId: z.string().max(36), text: Text }),
  z.object({
    action: z.literal("approve"), draftId: z.string().max(36), text: Text, mode: z.enum(MODES),
    local: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
    checked: z.literal(true), // "I checked names, claims and context": nothing is approved without it
  }),
  z.object({ action: z.literal("hook"), text: Text }),
  z.object({ action: z.literal("delete"), draftId: z.string().max(36) }),
]);
const HOOK_PER_DAY = 40;

export async function POST(req: NextRequest) {
  const u = await gate();
  if (!u) return err("Unauthorized", 401);
  const raw = (await req.json().catch(() => null)) as { action?: string } | null;
  const b = Post.safeParse(raw);
  if (!b.success) {
    return err(raw?.action === "approve" ? "Tick “I checked names, claims and context” and pick a time first." : "Invalid request.");
  }
  const a = b.data, tz = u.timezone || "UTC";
  return run(async () => {
    if (a.action === "save") return { ok: true, ...(await saveText(u.id, a.draftId, a.text)) };
    if (a.action === "delete") return { ok: true, ...(await removeDraft(u.id, a.draftId)) };
    if (a.action === "approve") return { ok: true, ...(await approve(u.id, tz, a.draftId, a.text, a.local, a.mode)) };
    // Hook score for the opening (what shows above "…see more").
    const opening = a.text.trim().split(/\n\s*\n/)[0].slice(0, HOOK_MAX_INPUT);
    if (!opening) throw new CalendarError("Write the opening first.");
    if (!aiConfigured()) throw new CalendarError("Hook scoring is unavailable right now.", 503);
    if (!(await consume(`hook:user:${u.id}`, HOOK_PER_DAY))) throw new CalendarError(`You've used today's ${HOOK_PER_DAY} hook checks.`, 429);
    const r = await checkHook(opening, "paid");
    return { ok: true, score: r.score, verdict: r.verdict, tip: r.tip };
  });
}
