import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { db, schema } from "@/lib/db";
import { scoped } from "@/lib/db/scoped";
import { currentUser } from "@/lib/session";
import { postToLinkedIn, LinkedInError } from "@/lib/linkedin";
import { reschedule, setOrder } from "@/lib/queue";

async function gate() {
  const u = await currentUser();
  return u && u.plan === "lifetime" ? u : null;
}
const Add = z.object({
  action: z.enum(["queue", "now"]),
  sourceText: z.string().max(1500),
  outputs: z.object({ story: z.string(), insight: z.string(), short: z.string() }).optional(),
  finalText: z.string().trim().min(1).max(3000),
});

export async function POST(req: NextRequest) {
  const u = await gate();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = Add.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid post (max 3,000 characters)." }, { status: 400 });
  const id = randomUUID();
  await db.insert(schema.drafts).values({
    id, userId: u.id, sourceText: b.data.sourceText, outputs: b.data.outputs, finalText: b.data.finalText,
    status: b.data.action === "now" ? "posting" : "scheduled", scheduledAt: new Date(Date.now() + 86400e3 * 365),
  });
  if (b.data.action === "queue") {
    await reschedule(u.id);
    return NextResponse.json({ ok: true, id });
  }
  try {
    const urn = await postToLinkedIn(u.id, b.data.finalText);
    await scoped(u.id).update(id, { status: "posted", postedAt: new Date(), linkedinPostUrn: urn });
    return NextResponse.json({ ok: true, id, urn });
  } catch (e) {
    const msg = e instanceof LinkedInError ? e.message : "Post failed";
    await scoped(u.id).update(id, { status: "failed", error: msg, attempts: 1 });
    return NextResponse.json({ error: msg, disconnected: e instanceof LinkedInError && e.disconnected }, { status: 502 });
  }
}

const Patch = z.object({ id: z.string().optional(), finalText: z.string().trim().min(1).max(3000).optional(), order: z.array(z.string()).optional() });
export async function PATCH(req: NextRequest) {
  const u = await gate();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = Patch.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid" }, { status: 400 });
  if (b.data.order) await setOrder(u.id, b.data.order);
  else if (b.data.id && b.data.finalText) await scoped(u.id).update(b.data.id, { finalText: b.data.finalText });
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const u = await gate();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  await scoped(u.id).remove(id);
  await reschedule(u.id);
  return NextResponse.json({ ok: true });
}
