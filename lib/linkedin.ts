import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { LinkedInError, publishPost, RECONNECT_MSG, type PostImage } from "@/lib/linkedin-api";

export { escapeCommentary, ImageUploadError, isImageFailure, LinkedInError, linkedinVersion, linkedinVersions, RECONNECT_MSG } from "@/lib/linkedin-api";
export const LINKEDIN_SCOPES = "openid profile w_member_social";
const WARN_DAYS = 7;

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

/** Posts text plus 0-4 images (uploaded to LinkedIn now, at publish time). Returns the post URN. */
export async function postToLinkedIn(userId: string, text: string, images: PostImage[] = []): Promise<string> {
  const acct = (await db.select().from(schema.linkedinAccounts).where(eq(schema.linkedinAccounts.userId, userId)).limit(1))[0];
  if (!acct) throw new LinkedInError("Reconnect LinkedIn: no LinkedIn account is connected.", true);
  // Don't send a request we know will fail.
  if (acct.expiresAt && acct.expiresAt.getTime() <= Date.now()) throw new LinkedInError(RECONNECT_MSG, true);
  let token: string;
  try { token = decrypt(acct.accessTokenEnc); } catch { throw new LinkedInError(RECONNECT_MSG, true); }
  return publishPost(token, acct.memberUrn, text, images);
}
