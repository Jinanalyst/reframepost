import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentUser, hasAccess } from "@/lib/session";
import { syncX, tokenRow, xMe, xRedirectUri, xToken } from "@/lib/x";

export async function GET(req: NextRequest) {
  const site = process.env.NEXT_PUBLIC_SITE_URL!;
  const fail = (why: string) => {
    // From onboarding: back there, where the user can paste posts instead.
    const r = NextResponse.redirect(req.cookies.get("x_next")?.value === "onboarding" ? `${site}/onboarding?xerror=1` : `${site}/app/settings?tab=accounts&error=${why}`);
    r.cookies.delete({ name: "x_state", path: "/api/x" }); r.cookies.delete({ name: "x_verifier", path: "/api/x" }); r.cookies.delete({ name: "x_next", path: "/api/x" });
    return r;
  };
  const u = await currentUser();
  if (!u || !hasAccess(u)) return fail("x");
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const verifier = req.cookies.get("x_verifier")?.value;
  if (!code || !state || !verifier || state !== req.cookies.get("x_state")?.value) return fail("x");

  try {
    const t = await xToken({ grant_type: "authorization_code", code, redirect_uri: xRedirectUri(), code_verifier: verifier });
    const me = await xMe(t.access_token);
    const prev = (await db.select().from(schema.xAccounts).where(eq(schema.xAccounts.userId, u.id)).limit(1))[0];
    const switched = prev && prev.xUserId !== me.id;
    if (switched) await db.delete(schema.tweets).where(eq(schema.tweets.userId, u.id)); // different X account: start fresh
    const row = { xUserId: me.id, username: me.username, scopes: null as string | null, ...tokenRow(t), lastError: null, ...(switched ? { newestTweetId: null, lastSyncedAt: null } : {}) };
    await db.insert(schema.xAccounts).values({ userId: u.id, ...row }).onDuplicateKeyUpdate({ set: row });
    // First import right away (up to 200 posts; counts as today's sync). Top tweets and Voice DNA both read these rows.
    if (!prev || switched) await syncX(u.id).catch((e) => console.error("initial X sync failed", e));
  } catch (e) {
    console.error("X connect failed", e);
    return fail("x");
  }
  const nxt = req.cookies.get("x_next")?.value;
  const back = nxt === "autopilot" ? "/admin/autopilot?connected=x" : nxt === "onboarding" ? "/onboarding?connected=x" : "/app/settings?tab=accounts&connected=x";
  const r = NextResponse.redirect(`${site}${back}`);
  r.cookies.delete({ name: "x_state", path: "/api/x" }); r.cookies.delete({ name: "x_verifier", path: "/api/x" }); r.cookies.delete({ name: "x_next", path: "/api/x" });
  return r;
}
