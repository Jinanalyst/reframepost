import { requirePaidUser } from "@/lib/session";
import Analytics from "@/components/analytics/Analytics";

export const metadata = { title: "Analytics & conversions — Reframe" };
export default async function AnalyticsPage() {
  await requirePaidUser();
  return <Analytics />;
}
