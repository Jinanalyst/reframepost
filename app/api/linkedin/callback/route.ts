import { NextRequest, NextResponse } from "next/server";
import { currentUser, hasAccess } from "@/lib/session";
import { db, schema } from "@/lib/db";
import { encrypt } from "@/lib/crypto";

export async function GET(req: NextRequest) {
  const site = process.env.NEXT_PUBLIC_SITE_URL!;
  const q = req.nextUrl.searchParams;
  // Sends the user back to the Connect step with a short, non-secret reason so failures can be diagnosed.
  const fail = (reason: string, detail?: unknown) => {
    console.error("linkedin connect failed:", reason, detail ?? "");
    const r = NextResponse.redirect(`${site}/onboarding?step=2&error=linkedin&reason=${encodeURIComponent(reason.slice(0, 80))}`);
    r.cookies.delete("li_state");
    return r;
  };

  // LinkedIn reports refusals (user cancelled, scope not granted to the app) as ?error=...
  if (q.get("error")) return fail(q.get("error")!, q.get("error_description"));
  const u = await currentUser();
  if (!u) return fail("not_signed_in");
  if (!hasAccess(u)) return fail("no_access");
  const code = q.get("code"), state = q.get("state");
  if (!code) return fail("no_code");
  if (!state || state !== req.cookies.get("li_state")?.value) return fail("state_mismatch");

  const tokRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code", code,
      client_id: process.env.LINKEDIN_CLIENT_ID!, client_secret: process.env.LINKEDIN_CLIENT_SECRET!,
      redirect_uri: `${site}/api/linkedin/callback`,
    }),
  }).catch((e) => e as Error);
  if (tokRes instanceof Error) return fail("token_network", tokRes.message);
  const tok = await tokRes.json().catch(() => ({}));
  if (!tok.access_token) return fail(`token_${tok.error || tokRes.status}`, tok.error_description);

  const infoRes = await fetch("https://api.linkedin.com/v2/userinfo", { headers: { Authorization: `Bearer ${tok.access_token}` } }).catch((e) => e as Error);
  if (infoRes instanceof Error) return fail("userinfo_network", infoRes.message);
  const info = await infoRes.json().catch(() => ({}));
  if (!info.sub) return fail(`userinfo_${infoRes.status}`, info.message);

  let accessTokenEnc: string;
  try { accessTokenEnc = encrypt(tok.access_token); } catch (e) { return fail("encryption_key", e); } // TOKEN_ENCRYPTION_KEY missing/invalid
  const row = {
    memberUrn: `urn:li:person:${info.sub}`,
    name: typeof info.name === "string" ? info.name.slice(0, 255) : null,
    accessTokenEnc,
    // LinkedIn member tokens last ~60 days; there is usually no refresh token.
    expiresAt: new Date(Date.now() + (tok.expires_in ?? 5184000) * 1000), connectedAt: new Date(),
  };
  try {
    await db.insert(schema.linkedinAccounts).values({ userId: u.id, ...row }).onDuplicateKeyUpdate({ set: row });
  } catch (e) {
    const err = e as { code?: string; cause?: { code?: string } };
    return fail(`db_${err.cause?.code ?? err.code ?? "error"}`, e);
  }
  const res = NextResponse.redirect(`${site}${u.slots ? "/app/settings?tab=accounts&connected=linkedin" : "/onboarding?step=3"}`);
  res.cookies.delete("li_state");
  return res;
}
