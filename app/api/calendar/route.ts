import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentUser, hasAccess } from "@/lib/session";
import { isDay, MODES } from "@/lib/calendar/core";
import { CalendarError, cancel, getDetail, listPickable, listRange, listUpcoming, markPublished, reschedule, schedule } from "@/lib/calendar/server";

export const dynamic = "force-dynamic";

const err = (error: string, status = 400, extra: object = {}) => NextResponse.json({ error, ...extra }, { status });
async function run(fn: () => Promise<unknown>) {
  try { return NextResponse.json(await fn()); }
  catch (e) {
    if (e instanceof CalendarError) return err(e.message, e.status, e.extra);
    console.error("calendar error", e instanceof Error ? e.message : e);
    return err("Something went wrong. Try again.", 500);
  }
}
async function gate() {
  const u = await currentUser();
  return hasAccess(u) ? u : null;
}

// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD → entries in range; ?view=upcoming; ?view=drafts (content to schedule); ?id=… → one entry + its log.
export async function GET(req: NextRequest) {
  const u = await gate();
  if (!u) return err("Unauthorized", 401);
  const tz = u.timezone || "UTC", q = req.nextUrl.searchParams;
  const id = q.get("id"), view = q.get("view");
  if (id) return run(() => getDetail(u.id, tz, id));
  if (view === "upcoming") return run(async () => ({ entries: await listUpcoming(u.id, tz) }));
  if (view === "drafts") return run(async () => ({ drafts: await listPickable(u.id, tz) }));
  const from = q.get("from") ?? "", to = q.get("to") ?? "";
  if (!isDay(from) || !isDay(to)) return err("Invalid date range.");
  return run(async () => ({ entries: await listRange(u.id, tz, from, to) }));
}

const Local = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/); // wall clock in the user's time zone
const Schedule = z.object({
  draftId: z.string().min(1).max(36),
  mode: z.enum(MODES),
  local: Local,
  // Sent only by the "Confirm schedule" button after the preview. Nothing is scheduled without it.
  approve: z.literal(true),
});

export async function POST(req: NextRequest) {
  const u = await gate();
  if (!u) return err("Unauthorized", 401);
  const b = Schedule.safeParse(await req.json().catch(() => null));
  if (!b.success) return err("Pick content, an account and a time, then confirm.");
  return run(() => schedule(u.id, u.timezone || "UTC", b.data.draftId, b.data.mode, b.data.local));
}

const Patch = z.discriminatedUnion("action", [
  z.object({ action: z.literal("reschedule"), id: z.string().min(1), local: Local }),
  z.object({ action: z.literal("cancel"), id: z.string().min(1) }),
  z.object({ action: z.literal("mark_published"), id: z.string().min(1), url: z.string().max(500).optional() }),
]);

export async function PATCH(req: NextRequest) {
  const u = await gate();
  if (!u) return err("Unauthorized", 401);
  const b = Patch.safeParse(await req.json().catch(() => null));
  if (!b.success) return err("Invalid request.");
  const tz = u.timezone || "UTC", a = b.data;
  return run(async () => {
    if (a.action === "reschedule") return { ok: true, ...(await reschedule(u.id, tz, a.id, a.local)) };
    if (a.action === "cancel") { await cancel(u.id, a.id); return { ok: true }; }
    await markPublished(u.id, a.id, a.url);
    return { ok: true };
  });
}
