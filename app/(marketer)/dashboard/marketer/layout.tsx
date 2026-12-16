import Sidebar from "@/components/marketer/Sidebar";
import TimezoneSync from "@/components/TimezoneSync";
import { requireAccount, hasAccess } from "@/lib/session";
import { getProfile, usageSummary } from "@/lib/marketer/server";
import { profileReady } from "@/lib/marketer/core";

export const dynamic = "force-dynamic";

/** The AI Marketer has its own shell (left sidebar) instead of the app's top header. */
export default async function MarketerLayout({ children }: { children: React.ReactNode }) {
  const u = await requireAccount();
  const [profile, usage] = await Promise.all([getProfile(u.id), hasAccess(u) ? usageSummary(u.id) : null]);
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      <Sidebar profileReady={hasAccess(u) ? profileReady(profile) : !!profile} usage={usage ? { usdMonth: usage.usdMonth, monthlyUsd: usage.limits.monthlyUsd, callsToday: usage.callsToday, dailyCalls: usage.limits.dailyCalls } : null} />
      <div className="min-w-0">{children}</div>
      <TimezoneSync stored={u.timezone || "UTC"} />
    </div>
  );
}
