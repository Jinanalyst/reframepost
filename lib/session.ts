import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db, schema } from "@/lib/db";

export async function currentUser() {
  const s = await auth();
  const id = (s?.user as { id?: string } | undefined)?.id;
  if (!id) return null;
  return (await db.select().from(schema.users).where(eq(schema.users.id, id)).limit(1))[0] ?? null;
}
/** Signed in AND paid (lifetime). Otherwise redirect. */
export async function requirePaidUser() {
  const u = await currentUser();
  if (!u) redirect("/signup");
  if (u.plan !== "lifetime") redirect("/signup?paywall=1");
  return u;
}
