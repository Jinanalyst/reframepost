import { and, eq } from "drizzle-orm";
import { requirePaidUser } from "@/lib/session";
import { db, schema } from "@/lib/db";
import { getCount, LIMITS } from "@/lib/usage";
import Sidebar from "@/components/Sidebar";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requirePaidUser();
  const queued = await db.$count(schema.drafts, and(eq(schema.drafts.userId, u.id), eq(schema.drafts.status, "scheduled")));
  const used = await getCount(`user:${u.id}`);
  return (
    <div className="min-h-screen md:flex">
      <Sidebar queued={queued} left={Math.max(0, LIMITS.user - used)} total={LIMITS.user} />
      <main className="flex-1 px-6 py-10 md:px-12">{children}</main>
    </div>
  );
}
