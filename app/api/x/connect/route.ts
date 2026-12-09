import { NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { currentUser, hasAccess } from "@/lib/session";
import { X_SCOPES, xRedirectUri } from "@/lib/x";

// X OAuth 2.0 Authorization Code + PKCE (S256).
export async function GET() {
  const site = process.env.NEXT_PUBLIC_SITE_URL!;
  const u = await currentUser();
  if (!u) return NextResponse.redirect(`${site}/signup`);
  if (!hasAccess(u)) return NextResponse.redirect(`${site}/paywall`);
  if (!process.env.X_CLIENT_ID) return NextResponse.redirect(`${site}/dashboard?error=x_config`);
  const state = randomBytes(16).toString("hex");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const url = new URL("https://x.com/i/oauth2/authorize");
  url.search = new URLSearchParams({
    response_type: "code", client_id: process.env.X_CLIENT_ID, redirect_uri: xRedirectUri(),
    scope: X_SCOPES, state, code_challenge: challenge, code_challenge_method: "S256",
  }).toString();
  const res = NextResponse.redirect(url);
  const opts = { httpOnly: true, secure: true, sameSite: "lax" as const, maxAge: 600, path: "/api/x" };
  res.cookies.set("x_state", state, opts);
  res.cookies.set("x_verifier", verifier, opts);
  return res;
}
