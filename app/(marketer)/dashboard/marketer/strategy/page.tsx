import { redirect } from "next/navigation";
import StrategyView from "@/components/marketer/StrategyView";
import { requireAccount, hasAccess } from "@/lib/session";
import { profileReady } from "@/lib/marketer/core";
import { getProfile, latestStrategy } from "@/lib/marketer/server";

export const metadata = { title: "Content strategy — AI Marketer" };

import Templates from "@/app/growth/Strategy";
import { profileOf } from "@/lib/growth-db";
export default async function StrategyPage({searchParams}: {searchParams: Promise<{next?: string}>}) {
  const u = await requireAccount();
  if (!hasAccess(u)) {
    const row = await profileOf(u.id);
    if (!row) redirect("/dashboard/marketer/profile");
    return <main className="grid max-w-4xl gap-5 p-8"><h1 className="text-3xl">Strategy</h1>
      <Templates id={u.id} p={row.profile} next={(await searchParams).next === "1"} />
    </main>;
  }
  if (!profileReady(await getProfile(u.id))) redirect("/dashboard/marketer/profile");
  const plan = await latestStrategy(u.id);
  return <StrategyView initial={plan ? { strategy: plan.strategy, createdAt: plan.createdAt.toISOString() } : null} />;
}
