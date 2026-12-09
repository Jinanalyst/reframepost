import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentUser } from "@/lib/session";

const Body = z.object({
  slots: z.object({ days: z.array(z.number().int().min(0).max(6)).min(1).max(7), time: z.string().regex(/^\d{2}:\d{2}$/) }).optional(),
  timezone: z.string().max(64).optional(),
  voiceSamples: z.array(z.string().max(1500)).max(3).optional(),
});
// Scheduled posts keep their exact UTC time when slots or timezone change; slots only drive "Next free slot".
export async function PATCH(req: NextRequest) {
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid" }, { status: 400 });
  if (b.data.timezone) { try { new Intl.DateTimeFormat("en-US", { timeZone: b.data.timezone }); } catch { return NextResponse.json({ error: "Bad timezone" }, { status: 400 }); } }
  await db.update(schema.users).set(b.data).where(eq(schema.users.id, u.id));
  return NextResponse.json({ ok: true });
}
