import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { currentUser } from "@/lib/session";

export async function GET() {
  const u = await currentUser();
  if (!u) return NextResponse.redirect(new URL("/signup", process.env.NEXT_PUBLIC_SITE_URL));
  const state = randomBytes(16).toString("hex");
  const url = new URL("https://www.linkedin.com/oauth/v2/authorization");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: process.env.LINKEDIN_CLIENT_ID!,
    redirect_uri: `${process.env.NEXT_PUBLIC_SITE_URL}/api/linkedin/callback`,
    scope: "openid profile email w_member_social",
    state,
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set("li_state", state, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 600, path: "/" });
  return res;
}
