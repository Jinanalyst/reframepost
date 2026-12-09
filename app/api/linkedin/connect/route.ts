import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { currentUser, hasAccess } from "@/lib/session";
import { LINKEDIN_SCOPES } from "@/lib/linkedin";

export async function GET() {
  const site = process.env.NEXT_PUBLIC_SITE_URL!;
  const u = await currentUser();
  if (!u) return NextResponse.redirect(`${site}/signup`);
  if (!hasAccess(u)) return NextResponse.redirect(`${site}/paywall`);
  const state = randomBytes(16).toString("hex");
  const url = new URL("https://www.linkedin.com/oauth/v2/authorization");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: process.env.LINKEDIN_CLIENT_ID!,
    redirect_uri: `${site}/api/linkedin/callback`,
    scope: LINKEDIN_SCOPES,
    state,
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set("li_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/" });
  return res;
}
