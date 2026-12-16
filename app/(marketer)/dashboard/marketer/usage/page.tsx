import { PageHead } from "@/components/marketer/shared";
import { requirePaidUser } from "@/lib/session";
import { usageSummary } from "@/lib/marketer/server";

export const metadata = { title: "Usage & limits — AI Marketer" };

const pct = (a: number, b: number) => `${Math.min(100, b > 0 ? (a / b) * 100 : 100)}%`;
function Meter({ label, value, of, width, note }: { label: string; value: string; of: string; width: string; note: string }) {
  return (
    <div className="card p-6">
      <div className="text-sm text-muted">{label}</div>
      <div className="mt-1 font-display text-[34px] font-bold leading-tight">{value} <span className="text-lg font-semibold text-muted">{of}</span></div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-black/10"><div className="h-full rounded-full bg-brand" style={{ width }} /></div>
      <p className="mt-3 text-sm text-muted">{note}</p>
    </div>
  );
}

export default async function UsagePage() {
  const u = await requirePaidUser();
  const s = await usageSummary(u.id);
  return (
    <main className="max-w-[920px] px-6 py-10 sm:px-10 lg:px-14">
      <PageHead eyebrow="Your context" title="Usage & limits" sub="Every plan, chat answer and draft is one AI request. The limits keep costs predictable." />
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <Meter label="Requests today" value={String(s.callsToday)} of={`of ${s.limits.dailyCalls}`} width={pct(s.callsToday, s.limits.dailyCalls)} note="Resets at midnight UTC." />
        <Meter label="Estimated cost this month" value={`$${s.usdMonth.toFixed(2)}`} of={`of $${s.limits.monthlyUsd.toFixed(2)}`} width={pct(s.usdMonth, s.limits.monthlyUsd)}
          note="Resets on the 1st (UTC). Estimated from the tokens each request used." />
      </div>
      <div className="card mt-4 space-y-2 p-6 text-[15px] leading-relaxed text-[#3F444C]">
        <p><b className="text-ink">At a limit,</b> new plans, answers and drafts pause until it resets. Your missions, saved drafts and scheduled posts are not affected.</p>
        <p>{s.tokensMonth.toLocaleString("en-US")} tokens used this month. The server sets the limits (MARKETER_DAILY_CALLS, MARKETER_MONTHLY_CAP_USD).</p>
      </div>
    </main>
  );
}
