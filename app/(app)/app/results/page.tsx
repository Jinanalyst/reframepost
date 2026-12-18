import Link from "next/link";
import { hasAccess, requireUser } from "@/lib/session";
import { RANGES, type RangeDays } from "@/lib/analytics/core";
import { fmtStat, growthReport } from "@/lib/growth-report";
import Analytics from "@/components/analytics/Analytics";
import Links from "@/components/growth/Links";

export const metadata = { title: "Results — Reframe" };

export default async function Results({ searchParams }: { searchParams: Promise<{ days?: string; record?: string }> }) {
  const u = await requireUser();
  const paid = hasAccess(u);
  const sp = await searchParams;
  const days: RangeDays = (RANGES as readonly number[]).includes(Number(sp.days)) ? (Number(sp.days) as RangeDays) : 30;
  const record = sp.record === "1" && paid;
  const report = await growthReport(u.id, days);
  const { ranked, byFormat, enough } = report;

  // Growth Coach analysis: only the parts the tracked clicks support. Nothing at all when they don't.
  const insights = Object.entries({
    "What worked": enough ? `${ranked[0].title} · ${ranked[0].clicks} clicks` : null,
    "What didn’t work": enough ? `Fewest observed clicks · ${ranked.at(-1)!.title} · ${ranked.at(-1)!.clicks}` : null,
    "Best topics": enough ? ranked[0].title : null,
    "Best formats": enough && byFormat.length > 1 && byFormat[0][1] > byFormat[1][1] ? byFormat.map(([name, n]) => `${name} · ${n} clicks`).join(" / ") : null,
  }).filter((e): e is [string, string] => !!e[1]);

  const recordHref = (on: boolean) => `/app/results?days=${days}${on ? "&record=1" : ""}#tracking-links`;

  return (
    <div className="grid min-w-0 grid-cols-1 content-start gap-10 pb-12 [overflow-wrap:anywhere]">
      {paid ? <Analytics userId={u.id} initialRange={days} /> : (
        <section className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-[34px] leading-tight">Results</h1>
            <div className="flex rounded-full border border-line bg-white p-1">
              {RANGES.map((n) => (
                <Link key={n} href={`/app/results?days=${n}`} aria-current={days === n ? "page" : undefined}
                  className="rounded-full px-4 py-2 text-sm aria-[current=page]:bg-ink aria-[current=page]:text-white">{n} days</Link>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {Object.entries(report.current).map(([k, n]) => (
              <div className="card p-5" key={k}>
                <h2 className="text-sm text-muted">{k}</h2>
                <div className="my-2 text-3xl font-semibold">{fmtStat(n, k)}</div>
                <p className="text-xs text-muted">Previous {days} days · {fmtStat(report.prev[k as keyof typeof report.prev], k)}</p>
              </div>
            ))}
          </div>
          <p className="text-sm text-muted">Rolling {days} days · — means unavailable. Conversion analytics, tracked links and recorded events come with lifetime access. <Link className="text-brand" href="/paywall">See plans →</Link></p>
        </section>
      )}

      {insights.length > 0 && (
        <section aria-labelledby="coach" className="grid gap-3">
          <h2 id="coach" className="text-2xl">What&apos;s working <span className="text-base font-normal text-muted">· last {days} days, tracked clicks</span></h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {insights.map(([k, v]) => (
              <section key={k} className="card p-5"><h3 className="mb-2 text-sm text-muted">{k}</h3><p className="font-semibold">{v}</p></section>
            ))}
          </div>
        </section>
      )}

      <section id="tracking-links" aria-label="Tracking links" className="grid scroll-mt-6 gap-4">
        {paid && (
          <div className="flex flex-wrap justify-end gap-2">
            <Link className={record ? "btn btn-dark" : "btn"} href={recordHref(!record)}>{record ? "Done recording" : "Record events"}</Link>
          </div>
        )}
        <Links data={report.data} rows={report.rows} paid={paid} edit={record} />
      </section>
    </div>
  );
}
