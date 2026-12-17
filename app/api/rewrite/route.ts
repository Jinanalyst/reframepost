import {profileOf} from "@/lib/growth-db";
import { aiConfigured } from "@/lib/ai/provider";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rewrite } from "@/lib/ai/rewrite";
import { currentUser, hasAccess } from "@/lib/session";
import { getTweet, markUsed, stripLinks } from "@/lib/x";
import { getProfile } from "@/lib/voice-dna/server";
import { logCall } from "@/lib/calls";

import {objectives,objectiveFor} from "@/lib/growth";
const Body = z.object({
  objective:z.enum(objectives).optional(),
  tweet: z.string().trim().min(10).max(4000).optional(),
  tweetId: z.string().regex(/^\d{1,32}$/).optional(), // one of the user's synced X posts
  variation: z.number().int().min(0).optional(),
}).refine((b) => b.tweet || b.tweetId);

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    return await handle(req);
  } catch (e) {
    console.error("rewrite failed", e);
    // Error codes only (e.g. ER_NO_SUCH_TABLE, ECONNREFUSED): no messages, which can contain hostnames or SQL.
    const err = e as { code?: unknown; cause?: { code?: unknown } };
    const code = err?.code ?? err?.cause?.code; // Drizzle wraps the mysql2 error in `cause`
    return NextResponse.json({ error: "Something went wrong on our side. Try again in a moment.", code: typeof code === "string" ? code : undefined }, { status: 500 });
  }
}

async function handle(req: NextRequest) {
  // Paid users and admins only. Visitors get free daily drafts from /api/demo.
  const user = await currentUser();
  if (!user || !hasAccess(user)) return NextResponse.json({ error: "Get lifetime access to use Reframe." }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Paste the tweet text (10–1500 characters)." }, { status: 400 });

  let tweet = parsed.data.tweet ?? "";
  const { tweetId } = parsed.data;
  if (tweetId) {
    const t = await getTweet(user.id, tweetId);
    if (!t) return NextResponse.json({ error: "Tweet not found. Try syncing again." }, { status: 404 });
    tweet = t.text;
  } else if (tweet.length > 1500) {
    return NextResponse.json({ error: "Paste the tweet text (10–1500 characters)." }, { status: 400 });
  }
  tweet = stripLinks(tweet); // t.co links are noise to the model and don't belong in the post
  if (tweet.length < 10) return NextResponse.json({ error: "That's only a link. Paste the tweet text itself." }, { status: 400 });
  if (!aiConfigured()) return NextResponse.json({ error: "AI is not configured." }, { status: 503 });

  try {
    const business=(await profileOf(user.id))?.profile;
    // Voice DNA (when learned) shapes every version, on top of the simple voice settings.
    const dna=(await getProfile(user.id))?.profile ?? null;
    let calls=0;
    const { outputs, versions, fallback, objective, cta } = await rewrite(tweet, user.voiceSamples ?? [], parsed.data.variation ?? 0,{business,objective:parsed.data.objective??(business?objectiveFor(business):undefined),dna,onCall:()=>{calls++;}})
      .finally(()=>logCall(user.id,"ai_rewrite",calls));
    if (tweetId) await markUsed(user.id, tweetId);
    return NextResponse.json({ outputs, versions, fallback, source: tweet, objective, cta, voice: !!dna });
  } catch (e) {
    console.error("rewrite generation failed", e);
    return NextResponse.json({ error: "Couldn't generate right now. Try again." }, { status: 502 });
  }
}
