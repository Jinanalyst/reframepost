import { eq } from "drizzle-orm";
import { requirePaidUser } from "@/lib/session";
import { db, schema } from "@/lib/db";
import Onboarding from "@/components/Onboarding";

export const metadata = { title: "Get started — Reframe" };
export default async function Page({ searchParams }: { searchParams: Promise<{ step?: string; error?: string; reason?: string }> }) {
  const u = await requirePaidUser();
  const sp = await searchParams;
  const li = (await db.select().from(schema.linkedinAccounts).where(eq(schema.linkedinAccounts.userId, u.id)).limit(1))[0];
  const x = (await db.select().from(schema.xAccounts).where(eq(schema.xAccounts.userId, u.id)).limit(1))[0];
  return <Onboarding initialStep={Math.min(3, Math.max(1, Number(sp.step) || (li ? 3 : 1)))} linkedinConnected={!!li} xConnected={!!x} error={sp.error} reason={sp.reason} />;
}
