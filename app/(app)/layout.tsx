import { and, eq } from "drizzle-orm";
import { requirePaidUser, isAdmin } from "@/lib/session";
import { db, schema } from "@/lib/db";
import { linkedinStatus } from "@/lib/linkedin";
import Sidebar from "@/components/Sidebar";
import TimezoneSync from "@/components/TimezoneSync";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requirePaidUser();
  const sp = schema.scheduledPosts;
  const [queued, xCount, li] = await Promise.all([
    db.$count(sp, and(eq(sp.userId, u.id), eq(sp.status, "draft"))),
    db.$count(schema.xAccounts, eq(schema.xAccounts.userId, u.id)),
    linkedinStatus(u.id),
  ]);
  const exp = li.expiresAt?.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: u.timezone || "UTC" });
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <Sidebar queued={queued} x={xCount > 0} linkedin={li.connected && !li.expired} admin={isAdmin(u)} />
      <main className="mx-auto w-full min-w-0 max-w-[1280px] px-6 py-8">
        {li.connected && li.expiringSoon && (
          <div role="status" className={`mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3 text-sm ${li.expired ? "border-red-200 bg-red-50 text-red-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
            <span>{li.expired ? "Your LinkedIn connection expired. Scheduled posts won't go out until you reconnect." : `Your LinkedIn connection expires on ${exp}. Reconnect so scheduled posts keep going out.`}</span>
            <a href="/api/linkedin/connect" className="btn btn-blue !py-2 !text-xs">Reconnect LinkedIn</a>
          </div>
        )}
        {children}
      </main>
      <TimezoneSync stored={u.timezone || "UTC"} />
    </div>
  );
}
