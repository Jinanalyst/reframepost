import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentUser, hasAccess } from "@/lib/session";
import { RANGES } from "@/lib/analytics/core";
import { addImpressions, AnalyticsError, report, undoManual } from "@/lib/analytics/server";

export const dynamic = "force-dynamic";

const err = (error: string, status = 400) => NextResponse.json({ error }, { status });
async function run(fn: () => Promise<unknown>) {
  try { return NextResponse.json(await fn(), { headers: { "Cache-Control": "no-store" } }); }
  catch (e) {
    if (e instanceof AnalyticsError) return err(e.message, e.status);
    console.error("analytics error", e instanceof Error ? e.message : e);
    return err("Something went wrong. Try again.", 500);
  }
}
async function gate() { const u = await currentUser(); return hasAccess(u) ? u : null; }

// GET ?range=7|30|90 → the live report (the page polls this every 10 seconds).
export async function GET(req: NextRequest) {
  const u = await gate();
  if (!u) return err("Unauthorized", 401);
  const days = Number(req.nextUrl.searchParams.get("range") ?? 30);
  if (!(RANGES as readonly number[]).includes(days)) return err("Invalid range.");
  return run(() => report(u.id, u.timezone || "UTC", days));
}

const Post = z.discriminatedUnion("action", [
  z.object({ action: z.literal("impressions"), link: z.uuid(), amount: z.number().int().min(0).max(100_000_000) }),
  z.object({ action: z.literal("undo"), id: z.string().min(1).max(64) }),
]);

export async function POST(req: NextRequest) {
  const u = await gate();
  if (!u) return err("Unauthorized", 401);
  const b = Post.safeParse(await req.json().catch(() => null));
  if (!b.success) return err("Invalid request.");
  const a = b.data;
  return run(async () => {
    if (a.action === "impressions") return { ok: true, ...(await addImpressions(u.id, a.link, a.amount)) };
    await undoManual(u.id, a.id);
    return { ok: true };
  });
}
