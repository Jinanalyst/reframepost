import { and, eq } from "drizzle-orm";
import { hasAccess, isAdmin, type User } from "@/lib/session";
import { db, schema } from "@/lib/db";
import { linkedinStatus } from "@/lib/linkedin";
import { profileOf } from "@/lib/growth-db";
import Sidebar from "@/components/Sidebar";
import TimezoneSync from "@/components/TimezoneSync";

import { cookies } from "next/headers";
import { after } from "next/server";
import { syncOnVisit } from "@/lib/x";
export default async function Workspace({ user: u, children }: { user: User; children: React.ReactNode }) {
  const collapsed = (await cookies()).get("rf_sidebar_collapsed")?.value === "1";
  const business = await profileOf(u.id).then((r) => r?.profile["Business Name"]).catch(() => undefined);
  const workspace = `${business || "My workspace"} · ${u.plan === "lifetime" ? "Lifetime" : isAdmin(u) ? "Admin" : "Free plan"}`;
  if (!hasAccess(u)) {
    return (
      <div className="min-h-screen lg:flex">
        <Sidebar paid={false} initialCollapsed={collapsed} drafts={0} x={false} linkedin={false} workspace={workspace} />
        <main className="mx-auto w-full min-w-0 max-w-[1280px] px-4 py-8 sm:px-6">{children}</main>
      </div>
    );
  }
  const sp = schema.scheduledPosts;
  const [drafts, xCount, li] = await Promise.all([
    db.$count(sp, and(eq(sp.userId, u.id), eq(sp.status, "draft"))),
    db.$count(schema.xAccounts, eq(schema.xAccounts.userId, u.id)),
    linkedinStatus(u.id),
  ]);
  // New X posts (since_id only) when the user opens the app, at most once a day; runs after the page is sent.
  if (xCount > 0) after(() => syncOnVisit(u.id).catch((e) => console.warn("visit sync failed", e instanceof Error ? e.message : e)));
  const exp = li.expiresAt?.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: u.timezone || "UTC" });
  return (
    <div className="min-h-screen lg:flex">
      <Sidebar paid initialCollapsed={collapsed} drafts={drafts} x={xCount > 0} linkedin={li.connected && !li.expired} admin={isAdmin(u)} workspace={workspace} />
      <main className="mx-auto w-full min-w-0 max-w-[1280px] px-4 py-8 sm:px-6">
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
