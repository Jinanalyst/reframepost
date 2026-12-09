import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rewrite } from "@/lib/ai/rewrite";
import { consume, LIMITS } from "@/lib/usage";
import { currentUser } from "@/lib/session";

const Body = z.object({ tweet: z.string().trim().min(10).max(1500), variation: z.number().int().min(0).max(9).optional() });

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
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Paste the tweet text (10–1500 characters)." }, { status: 400 });
  if (/^https?:\/\/\S+$/.test(parsed.data.tweet)) return NextResponse.json({ error: "Links aren't supported yet — paste the tweet text." }, { status: 400 });
  if (!process.env.GROQ_API_KEY) return NextResponse.json({ error: "AI is not configured." }, { status: 503 });

  const user = await currentUser();
  const paid = user?.plan === "lifetime";
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const [key, limit] = paid ? [`user:${user!.id}`, LIMITS.user] : [`ip:${ip}`, LIMITS.anon];
  if (!(await consume(key, limit)))
    return NextResponse.json({ error: paid ? "You've used all 50 reframes today. Resets at midnight." : "Free limit reached (3/day). Get lifetime access for 50 a day." }, { status: 429 });
  try {
    const { outputs, versions } = await rewrite(parsed.data.tweet, paid ? user!.voiceSamples ?? [] : [], parsed.data.variation ?? 0);
    return NextResponse.json({ outputs, versions });
  } catch (e) {
    console.error("rewrite generation failed", e);
    return NextResponse.json({ error: "Couldn't generate right now. Try again." }, { status: 502 });
  }
}
