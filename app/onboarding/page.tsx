import { eq } from "drizzle-orm";
import { requirePaidUser } from "@/lib/session";
import { db, schema } from "@/lib/db";
import { getProfile } from "@/lib/voice-dna/server";
import Onboarding from "@/components/Onboarding";

export const metadata = { title: "Get started — Reframe" };
// Steps: 1 = your voice (connect X → learn → compare), 2 = connect LinkedIn, 3 = posting slots.
// The LinkedIn callback links to ?step=2 (on error) and ?step=3 (connected).
export default async function Page({ searchParams }: { searchParams: Promise<{ step?: string; error?: string; reason?: string; xerror?: string }> }) {
  const u = await requirePaidUser();
  const sp = await searchParams;
  const [li, x, voice] = await Promise.all([
    db.select().from(schema.linkedinAccounts).where(eq(schema.linkedinAccounts.userId, u.id)).limit(1).then((r) => r[0]),
    db.select().from(schema.xAccounts).where(eq(schema.xAccounts.userId, u.id)).limit(1).then((r) => r[0]),
    getProfile(u.id),
  ]);
  const fallback = !voice ? 1 : li ? 3 : 2;
  const step = Math.min(3, Math.max(1, Number(sp.step) || fallback));
  return <Onboarding initialStep={step} linkedinConnected={!!li} xConnected={!!x} hasProfile={!!voice} xError={!!sp.xerror}
    error={sp.error} reason={sp.reason} />;
}
