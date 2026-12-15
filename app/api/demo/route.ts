import {profileOf} from "@/lib/growth-db";
import { currentUser, hasAccess } from "@/lib/session";
import { aiConfigured } from "@/lib/ai/provider";
import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DEMO_COOKIE, DEMO_MAX_INPUT, demoRelease, demoRemaining, demoReserve, demoRewrite } from "@/lib/demo";
import { stripLinks } from "@/lib/x";

// Homepage demo only. The dashboard keeps using /api/rewrite.
export const maxDuration = 30;

const Body = z.object({ tweet: z.string().trim().min(10).max(DEMO_MAX_INPUT) });
const ipOf = (req: NextRequest) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
const validCid = (v?: string) => (v && /^[0-9a-f-]{36}$/.test(v) ? v : null);

function withCookie(res: NextResponse, cid: string) {
  res.cookies.set(DEMO_COOKIE, cid, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  return res;
}

export async function GET(req: NextRequest) {
  try {
    const user=await currentUser();
    if (hasAccess(user)) return NextResponse.json({unlimited:true, remaining:null}, {headers:{"Cache-Control":"private, no-store"}});
    const cid = validCid(req.cookies.get(DEMO_COOKIE)?.value);
    return NextResponse.json({ remaining: await demoRemaining(ipOf(req), cid,user?.id) }, {headers:{"Cache-Control":"private, no-store"}});
  } catch (e) {
    console.error("demo remaining failed", e);
    return NextResponse.json({ remaining: null });
  }
}

export async function POST(req: NextRequest) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: `Paste a tweet (10–${DEMO_MAX_INPUT} characters).` }, { status: 400 });
  const tweet = stripLinks(parsed.data.tweet);
  if (tweet.length < 10) return NextResponse.json({ error: "That's only a link. Paste the tweet text itself." }, { status: 400 });

  const ip = ipOf(req);
  const cid = validCid(req.cookies.get(DEMO_COOKIE)?.value) ?? randomUUID();
  try {
    const user=await currentUser();
    if (hasAccess(user)) {
      if (!aiConfigured("paid")) return NextResponse.json({error:"AI is not configured."},{status:503});
      return NextResponse.json({...await demoRewrite(tweet,"paid",user?.voiceSamples,user&&(await profileOf(user.id))?.profile),unlimited:true,remaining:null});
    }
    const reservation=await demoReserve(ip,cid,user?.id);
    if (!reservation) return withCookie(NextResponse.json({ limit: true, remaining:0 }, { status: 429 }), cid);
    if (!aiConfigured("free")) { await demoRelease(ip,cid,user?.id,reservation.day); return NextResponse.json({ error: "AI is not configured." }, { status: 503 }); }
    try {
      const preview = await demoRewrite(tweet,"free",undefined,user&&(await profileOf(user.id))?.profile);
      return withCookie(NextResponse.json({ ...preview, remaining: reservation.remaining }), cid);
    } catch (e) {
      console.error("demo generation failed", e);
      await demoRelease(ip,cid,user?.id,reservation.day);
      return withCookie(NextResponse.json({ error: "Couldn't generate right now. Try again." }, { status: 502 }), cid);
    }
  } catch (e) {
    console.error("demo failed", e);
    return NextResponse.json({ error: "Something went wrong on our side. Try again in a moment." }, { status: 500 });
  }
}
