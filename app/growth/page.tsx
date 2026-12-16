import { redirect } from "next/navigation";
import { hasAccess, requireAccount } from "@/lib/session";
import { growthTarget } from "@/lib/growth";

export default async function Growth({ searchParams }: {
  searchParams: Promise<{ view?: string; days?: string; next?: string }>;
}) {
  const user = await requireAccount();
  const { view, days, next } = await searchParams;
  if (view === "Voice DNA") redirect(hasAccess(user) ? "/dashboard#voice-panel" : "/#voice");
  if (view === "Calendar" && !hasAccess(user)) redirect("/paywall");
  redirect(growthTarget(view, days, next));
}
