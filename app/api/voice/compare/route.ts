import { NextResponse } from "next/server";
import { currentUser, hasAccess } from "@/lib/session";
import { consume } from "@/lib/usage";
import { compare, VoiceError } from "@/lib/voice-dna/server";

export const maxDuration = 60;
const COMPARES_PER_DAY = 10;

/** Onboarding comparison: one of the user's top posts, written by a generic AI prompt and in their voice. */
export async function POST() {
  const u = await currentUser();
  if (!u || !hasAccess(u)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await consume(`voicecmp:${u.id}`, COMPARES_PER_DAY)))
    return NextResponse.json({ error: "That's enough comparisons for today. Your voice is saved, so carry on." }, { status: 429 });
  try {
    return NextResponse.json({ ok: true, ...(await compare(u.id)) });
  } catch (e) {
    if (e instanceof VoiceError) return NextResponse.json({ error: e.message }, { status: e.code === "ai" ? 502 : 400 });
    console.error("voice compare failed", e);
    return NextResponse.json({ error: "Couldn't write the comparison. Try again." }, { status: 500 });
  }
}
