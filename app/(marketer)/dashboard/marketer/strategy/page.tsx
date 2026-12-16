import { redirect } from "next/navigation";
import StrategyView from "@/components/marketer/StrategyView";
import { requirePaidUser } from "@/lib/session";
import { profileReady } from "@/lib/marketer/core";
import { getProfile, latestStrategy } from "@/lib/marketer/server";

export const metadata = { title: "Content strategy — AI Marketer" };

export default async function StrategyPage() {
  const u = await requirePaidUser();
  if (!profileReady(await getProfile(u.id))) redirect("/dashboard/marketer/profile");
  const plan = await latestStrategy(u.id);
  return <StrategyView initial={plan ? { strategy: plan.strategy, createdAt: plan.createdAt.toISOString() } : null} />;
}
