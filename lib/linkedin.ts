import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { decrypt } from "@/lib/crypto";

export const LINKEDIN_SCOPES = "openid profile w_member_social";
export const RECONNECT_MSG = "Reconnect LinkedIn: your connection expired or was revoked. Reconnect, then retry this post.";
const WARN_DAYS = 7;

/** `fatal`: retrying won't help (auth or content problem). `reconnect`: user must reconnect LinkedIn. */
export class LinkedInError extends Error {
  constructor(msg: string, public reconnect = false, public fatal = reconnect) { super(msg); }
}

/** "Current" LinkedIn-Version (YYYYMM). Defaults to last month: a new month's version isn't always live on the 1st. */
export function linkedinVersion() {
  if (process.env.LINKEDIN_VERSION) return process.env.LINKEDIN_VERSION;
  const d = new Date();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1);
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

// LinkedIn's "little text" format reserves these characters; each must be backslash-escaped in commentary.
const RESERVED = /[\\|{}@[\]()<>#*_~]/g;
export const escapeCommentary = (t: string) => t.replace(RESERVED, (c) => "\\" + c);

export type LinkedInStatus = { connected: boolean; expiresAt: Date | null; expired: boolean; expiringSoon: boolean; name: string | null };
export async function linkedinStatus(userId: string): Promise<LinkedInStatus> {
  const a = (await db.select().from(schema.linkedinAccounts).where(eq(schema.linkedinAccounts.userId, userId)).limit(1))[0];
  if (!a) return { connected: false, expiresAt: null, expired: false, expiringSoon: false, name: null };
  const exp = a.expiresAt, now = Date.now();
  return {
    connected: true, expiresAt: exp, name: a.name,
    expired: !!exp && exp.getTime() <= now,
    expiringSoon: !!exp && exp.getTime() - now < WARN_DAYS * 86400e3,
  };
}

export async function postToLinkedIn(userId: string, text: string): Promise<string> {
  const acct = (await db.select().from(schema.linkedinAccounts).where(eq(schema.linkedinAccounts.userId, userId)).limit(1))[0];
  if (!acct) throw new LinkedInError("Reconnect LinkedIn: no LinkedIn account is connected.", true);
  // Don't send a request we know will fail.
  if (acct.expiresAt && acct.expiresAt.getTime() <= Date.now()) throw new LinkedInError(RECONNECT_MSG, true);
  let token: string;
  try { token = decrypt(acct.accessTokenEnc); } catch { throw new LinkedInError(RECONNECT_MSG, true); }

  const res = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "LinkedIn-Version": linkedinVersion(),
      "X-Restli-Protocol-Version": "2.0.0",
    },
    body: JSON.stringify({
      author: acct.memberUrn,
      commentary: escapeCommentary(text),
      visibility: "PUBLIC",
      distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
    }),
  });
  if (res.ok) return res.headers.get("x-restli-id") || "";
  const detail = ((await res.json().catch(() => ({}))) as { message?: string }).message?.slice(0, 200) ?? "";
  if (res.status === 401) throw new LinkedInError(RECONNECT_MSG, true);
  if (res.status === 403) throw new LinkedInError(`LinkedIn refused the post (403)${detail ? `: ${detail}` : ""}. Reconnect LinkedIn to re-grant posting permission.`, true);
  if (res.status === 429 || res.status >= 500) throw new LinkedInError(`LinkedIn is busy (${res.status}). Will retry.`);
  throw new LinkedInError(`LinkedIn error ${res.status}${detail ? `: ${detail}` : ""}`, false, true);
}
