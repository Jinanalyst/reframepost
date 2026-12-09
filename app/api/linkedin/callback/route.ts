import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { db, schema } from "@/lib/db";
import { encrypt } from "@/lib/crypto";

export async function GET(req: NextRequest) {
  const site = process.env.NEXT_PUBLIC_SITE_URL!;
  const u = await currentUser();
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!u || !code || !state || state !== req.cookies.get("li_state")?.value)
    return NextResponse.redirect(`${site}/onboarding?error=linkedin`);
  const tok = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code", code,
      client_id: process.env.LINKEDIN_CLIENT_ID!, client_secret: process.env.LINKEDIN_CLIENT_SECRET!,
      redirect_uri: `${site}/api/linkedin/callback`,
    }),
  }).then((r) => r.json());
  if (!tok.access_token) return NextResponse.redirect(`${site}/onboarding?error=linkedin`);
  const info = await fetch("https://api.linkedin.com/v2/userinfo", { headers: { Authorization: `Bearer ${tok.access_token}` } }).then((r) => r.json());
  const row = {
    userId: u.id, personUrn: `urn:li:person:${info.sub}`,
    accessTokenEnc: encrypt(tok.access_token),
    expiresAt: new Date(Date.now() + (tok.expires_in ?? 5184000) * 1000), connectedAt: new Date(),
  };
  await db.insert(schema.linkedinAccounts).values(row).onDuplicateKeyUpdate({ set: row });
  const res = NextResponse.redirect(`${site}${u.slots ? "/dashboard" : "/onboarding?step=3"}`);
  res.cookies.delete("li_state");
  return res;
}
