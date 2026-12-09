import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { decrypt } from "@/lib/crypto";

export class LinkedInError extends Error {
  constructor(msg: string, public disconnected = false) { super(msg); }
}
// LinkedIn "little text" format reserves these characters.
const escapeText = (t: string) => t.replace(/[\\|{}@\[\]()<>*_~]/g, (c) => "\\" + c);

export async function postToLinkedIn(userId: string, text: string): Promise<string> {
  const acct = (await db.select().from(schema.linkedinAccounts).where(eq(schema.linkedinAccounts.userId, userId)).limit(1))[0];
  if (!acct) throw new LinkedInError("LinkedIn disconnected", true);
  if (acct.expiresAt && acct.expiresAt < new Date()) throw new LinkedInError("LinkedIn token expired", true);
  const res = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${decrypt(acct.accessTokenEnc)}`,
      "Content-Type": "application/json",
      "LinkedIn-Version": process.env.LINKEDIN_VERSION || "202511",
      "X-Restli-Protocol-Version": "2.0.0",
    },
    body: JSON.stringify({
      author: acct.personUrn,
      commentary: escapeText(text),
      visibility: "PUBLIC",
      distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
    }),
  });
  if (res.status === 401 || res.status === 403) throw new LinkedInError("LinkedIn disconnected", true);
  if (!res.ok) throw new LinkedInError(`LinkedIn error ${res.status}`);
  return res.headers.get("x-restli-id") || "";
}
