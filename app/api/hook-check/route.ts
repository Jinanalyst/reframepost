import { currentUser, hasAccess } from "@/lib/session";
import { aiConfigured } from "@/lib/ai/provider";
import { NextRequest, NextResponse } from "next/server";
import { HOOK_MAX_INPUT, checkHook, hookRelease, hookRemaining, hookReserve } from "@/lib/hook";

// Free Tweet Hook Checker. No login; 10 checks per IP per day.
export const maxDuration = 30;

const LIMIT_MSG = "Daily limit reached. Come back tomorrow — or try Reframe.";
const ipOf = (req: NextRequest) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";

export async function GET(req: NextRequest) {
  try {
    if (hasAccess(await currentUser())) return NextResponse.json({unlimited:true, remaining:null}, {headers:{"Cache-Control":"private, no-store"}});
    return NextResponse.json({ remaining: await hookRemaining(ipOf(req)) });
  } catch (e) {
    console.error("hook remaining failed", e);
    return NextResponse.json({ remaining: null });
  }
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { tweet?: unknown } | null;
  const tweet = typeof body?.tweet === "string" ? body.tweet.replace(/\r\n?/g, "\n").trim() : "";
  if (!tweet) return NextResponse.json({ error: "Paste a tweet draft first." }, { status: 400 });
  if (tweet.length > HOOK_MAX_INPUT) return NextResponse.json({ error: `Keep it to ${HOOK_MAX_INPUT} characters.` }, { status: 400 });

  const ip = ipOf(req);
  try {
    if (hasAccess(await currentUser())) {
      if (!aiConfigured("paid")) return NextResponse.json({error:"The checker is resting. Try again soon."},{status:503});
      return NextResponse.json({result:await checkHook(tweet,"paid"),unlimited:true,remaining:null});
    }
    if (!(await hookReserve(ip))) return NextResponse.json({ error: LIMIT_MSG, limit: true, remaining: 0 }, { status: 429 });
    if (!aiConfigured("free")) { await hookRelease(ip); return NextResponse.json({ error: "The checker is resting. Try again soon." }, { status: 503 }); }
    try {
      const result = await checkHook(tweet,"free");
      return NextResponse.json({ result, remaining: await hookRemaining(ip) });
    } catch (e) {
      console.error("hook check failed", e);
      await hookRelease(ip);
      return NextResponse.json({ error: "Couldn't score that one. Give it another try." }, { status: 502 });
    }
  } catch (e) {
    console.error("hook check route failed", e);
    return NextResponse.json({ error: "Something broke on our side. Try again in a moment." }, { status: 500 });
  }
}
