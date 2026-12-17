import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentUser, hasAccess } from "@/lib/session";
import { aiConfigured } from "@/lib/ai/provider";
import { consume } from "@/lib/usage";
import { analyzeFromPaste, analyzeFromX, getProfile, VoiceError } from "@/lib/voice-dna/server";

export const maxDuration = 60;

const Body = z.discriminatedUnion("source", [
  // redo: re-learn although a profile exists (Settings). The first analysis is otherwise done once.
  z.object({ source: z.literal("x"), redo: z.boolean().optional() }),
  z.object({ source: z.literal("paste"), posts: z.array(z.string().max(4000)).min(1).max(60) }),
]);
/** Analyses per user per day (each one reads up to 100 posts into the model). */
const ANALYSES_PER_DAY = 3;

export async function POST(req: NextRequest) {
  const u = await currentUser();
  if (!u || !hasAccess(u)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  if (!aiConfigured()) return NextResponse.json({ error: "AI is not configured." }, { status: 503 });

  // Initial analysis runs once: a returning user gets the stored profile (no X read, no AI call).
  if (b.data.source === "x" && !b.data.redo) {
    const prof = await getProfile(u.id);
    if (prof) return NextResponse.json({ ok: true, profile: prof.profile, posts: prof.postsAnalyzed, cached: true });
  }
  if (!(await consume(`voice:${u.id}`, ANALYSES_PER_DAY)))
    return NextResponse.json({ error: "You've re-learned your voice a few times today. Try again tomorrow." }, { status: 429 });

  try {
    const r = b.data.source === "x" ? await analyzeFromX(u.id) : await analyzeFromPaste(u.id, b.data.posts);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    if (e instanceof VoiceError) {
      // need_more / x / no_x: the page switches to "paste your posts" instead of stopping.
      const status = e.code === "ai" ? 502 : e.code === "bad_input" ? 400 : 200;
      return NextResponse.json({ error: e.message, code: e.code, fallback: e.code !== "ai" && e.code !== "bad_input" ? "paste" : undefined, ...e.extra }, { status });
    }
    console.error("voice analyze failed", e);
    return NextResponse.json({ error: "Something went wrong. Try again, or paste a few of your posts instead.", fallback: "paste" }, { status: 500 });
  }
}
