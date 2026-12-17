import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentUser, hasAccess } from "@/lib/session";
import { readVoice } from "@/lib/voice";
import { dnaWithSimple } from "@/lib/voice-dna/core";
import { getProfile, saveProfile } from "@/lib/voice-dna/server";

const samples = z.array(z.string().max(1500)).max(3);
const Body = z.object({
  slots: z.object({ days: z.array(z.number().int().min(0).max(6)).min(1).max(7), time: z.string().regex(/^\d{2}:\d{2}$/) }).optional(),
  timezone: z.string().max(64).optional(),
  voiceSamples: z.union([samples, z.object({samples, profile:z.object({
    tone:z.enum(["direct","conversational","reflective"]), length:z.enum(["short","mixed","long"]),
    noQuestions:z.boolean(), noEmoji:z.boolean(), noTags:z.boolean(), notes:z.string().max(300),
  })})]).optional(),
});
// Scheduled posts keep their exact UTC time when slots or timezone change; slots only drive "Next free slot".
export async function PATCH(req: NextRequest) {
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid" }, { status: 400 });
  if (b.data.timezone) { try { new Intl.DateTimeFormat("en-US", { timeZone: b.data.timezone }); } catch { return NextResponse.json({ error: "Bad timezone" }, { status: 400 }); } }
  if (b.data.voiceSamples) {
    if (!hasAccess(u)) return NextResponse.json({error:"Lifetime access required"}, {status:403});
    if (Array.isArray(b.data.voiceSamples) && u.voiceSamples && !Array.isArray(u.voiceSamples))
      b.data.voiceSamples = {...u.voiceSamples, samples:b.data.voiceSamples};
  }
  await db.update(schema.users).set(b.data).where(eq(schema.users.id, u.id));
  // A habit saved in the simple settings (e.g. "Remember this: skip emoji") also updates the Voice DNA profile.
  if (b.data.voiceSamples && !Array.isArray(b.data.voiceSamples)) {
    const dna = await getProfile(u.id);
    const next = dna && dnaWithSimple(dna.profile, readVoice(u.voiceSamples ?? null).profile, b.data.voiceSamples.profile);
    if (next) await saveProfile(u.id, next, "manual", { syncSimple: false });
  }
  return NextResponse.json({ ok: true });
}
