import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db, schema } from "@/lib/db";

import { isAdminEmail } from "@/lib/admin";

export { isAdminEmail };
export type User = typeof schema.users.$inferSelect;
export const isAdmin = (u: Pick<User, "email"> | null | undefined) => !!u && isAdminEmail(u.email);
/** Paid (lifetime) or admin: may use the app, connect accounts and schedule. */
export const hasAccess = (u: Pick<User, "email" | "plan"> | null | undefined) => !!u && (u.plan === "lifetime" || isAdminEmail(u.email));

export async function currentUser() {
  const s = await auth();
  const id = (s?.user as { id?: string } | undefined)?.id;
  if (!id) return null;
  const u = (await db.select().from(schema.users).where(eq(schema.users.id, id)).limit(1))[0];
  if (!u) return null;
  // Keep the stored role in step with ADMIN_EMAILS (env changes apply without re-login).
  const role = isAdminEmail(u.email) ? "admin" : "user";
  if (u.role !== role) {
    await db.update(schema.users).set({ role }).where(eq(schema.users.id, u.id));
    u.role = role;
  }
  return u;
}
/** Signed in, paid or not. Otherwise redirect to sign-up. */
export async function requireUser() {
  const u = await currentUser();
  if (!u) redirect("/signup");
  return u;
}
/** Signed in AND (paid or admin). Otherwise redirect. */
export async function requirePaidUser() {
  const u = await currentUser();
  if (!u) redirect("/signup");
  if (!hasAccess(u)) redirect("/paywall");
  return u;
}
