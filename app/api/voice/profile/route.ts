import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentUser, hasAccess } from "@/lib/session";
import { normalizeDna } from "@/lib/voice-dna/core";
import { getHistory, getProfile, pendingEdits, revertChange, saveProfile, VoiceError } from "@/lib/voice-dna/server";

async function gate() {
  const u = await currentUser();
  return u && hasAccess(u) ? u : null;
}
const unauthorized = () => NextResponse.json({ error: "Unauthorized" }, { status: 401 });

export async function GET() {
  const u = await gate();
  if (!u) return unauthorized();
  const [prof, history, pending] = await Promise.all([getProfile(u.id), getHistory(u.id), pendingEdits(u.id)]);
  return NextResponse.json({ profile: prof?.profile ?? null, source: prof?.source ?? null, history, pendingEdits: pending });
}

/** Settings: the user edits their profile by hand. */
export async function PUT(req: NextRequest) {
  const u = await gate();
  if (!u) return unauthorized();
  const body = await req.json().catch(() => null);
  const dna = normalizeDna(body?.profile);
  if (!dna) return NextResponse.json({ error: "Add at least a tone or one signature phrase." }, { status: 400 });
  if (!(await getProfile(u.id))) return NextResponse.json({ error: "Learn your voice first." }, { status: 409 });
  await saveProfile(u.id, dna, "manual");
  return NextResponse.json({ ok: true, profile: dna });
}

const Revert = z.object({ revert: z.string().uuid() });
/** Settings: restore the profile as it was before a logged change. */
export async function POST(req: NextRequest) {
  const u = await gate();
  if (!u) return unauthorized();
  const b = Revert.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  try { await revertChange(u.id, b.data.revert); }
  catch (e) { if (e instanceof VoiceError) return NextResponse.json({ error: e.message }, { status: 400 }); throw e; }
  return NextResponse.json({ ok: true, profile: (await getProfile(u.id))?.profile ?? null });
}
