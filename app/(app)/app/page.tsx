import Link from "next/link";
import { eq } from "drizzle-orm";
import { hasAccess, requireUser } from "@/lib/session";
import { db, schema } from "@/lib/db";
import { profileOf, records } from "@/lib/growth-db";
import { week } from "@/lib/growth";
import { linkedinStatus } from "@/lib/linkedin";
import { buildReport } from "@/lib/analytics/core";
import { learnFromPerformance } from "@/lib/analytics/learning";
import { utcToLocal } from "@/lib/publish";
import { dailyMissions, fmtStat, growthReport, planDay } from "@/lib/growth-report";
import Strategy, { weekly } from "@/components/growth/Strategy";
import { complete } from "@/components/growth/actions";

export const metadata = { title: "Today — Reframe" };
export const maxDuration = 90;

const KPIS = ["Published Posts", "Link Clicks", "Signups"] as const;

function Mission({ day, task, done, today }: { day: number; task: string; done: boolean; today?: boolean }) {
  return (
    <form action={complete}>
      <button name="day" value={day} aria-pressed={done}
        className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-black/[0.04] ${today ? "bg-blue-50 font-semibold" : ""}`}>
        <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full border text-xs ${done ? "border-brand bg-brand text-white" : "border-line"}`}>{done ? "✓" : ""}</span>
        <span>Day {day} · {task}</span>
      </button>
    </form>
  );
}

export default async function Today({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const u = await requireUser();
  const paid = hasAccess(u);
  const next = (await searchParams).next === "1";
  const row = await profileOf(u.id);
  const p = row?.profile;

  const [xCount, li] = paid
    ? await Promise.all([db.$count(schema.xAccounts, eq(schema.xAccounts.userId, u.id)), linkedinStatus(u.id)])
    : [0, null];
  const needsAccounts = paid && (!xCount || !li?.connected);

  if (!p) {
    return (
      <div className="grid gap-6 pb-12">
        <h1 className="text-[34px] leading-tight">Today</h1>
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-ink p-7 text-white">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-blue-200">Step 1</div>
            <h2 className="my-2 text-2xl">Tell Reframe about your business</h2>
            <p className="text-sm text-white/80">Your audience, their problems and your goal shape every recommendation and draft.</p>
          </div>
          <Link className="btn btn-blue" href="/app/settings?tab=profile">Set up Business Profile →</Link>
        </section>
        {needsAccounts && <ConnectCard x={!!xCount} linkedin={!!li?.connected} />}
      </div>
    );
  }

  const report = await growthReport(u.id, 7);
  const history = next && paid ? await records(u.id, 90) : null;
  const lesson = history ? learnFromPerformance(buildReport({
    rows: history.events, links: history.urls, posts: history.posts, days: 90, now: Date.now(),
    dayOf: (date) => utcToLocal(date, u.timezone || "UTC").slice(0, 10), profile: null,
  }).content) : null;
  // Next week's action plan, only when the tracked clicks actually separate the posts.
  const advice = paid && report.enough ? await weekly(u.id, p, week(), report.performance, paid, true) : null;
  const today = planDay(row.started);
  const mission = dailyMissions[today - 1];

  return (
    <div className="grid min-w-0 grid-cols-1 content-start gap-8 pb-12 [overflow-wrap:anywhere]">
      <h1 className="text-[34px] leading-tight">Today</h1>

      {needsAccounts && <ConnectCard x={!!xCount} linkedin={!!li?.connected} />}

      <section aria-labelledby="today-mission" className="rounded-3xl bg-ink p-6 text-white sm:p-7">
        <div className="text-xs font-semibold uppercase tracking-wider text-blue-200">Today&apos;s task · Day {today} of 30 · {p["Main Business Goal"]}</div>
        <form action={complete} className="mt-3">
          <button name="day" value={mission.day} aria-pressed={row.completed.includes(mission.day)}
            className="flex cursor-pointer items-center gap-3 text-left">
            <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full border-2 ${row.completed.includes(mission.day) ? "border-white bg-white text-ink" : "border-white/60"}`}>{row.completed.includes(mission.day) ? "✓" : ""}</span>
            <h2 id="today-mission" className={`text-2xl ${row.completed.includes(mission.day) ? "line-through opacity-70" : ""}`}>{mission.task}</h2>
          </button>
        </form>
        <details className="group mt-4">
          <summary className="cursor-pointer list-none text-sm text-white/80 underline [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">See all 30 days · {row.completed.length}/30 done</span>
            <span className="hidden group-open:inline">Hide the 30-day plan</span>
          </summary>
          <div className="mt-4 grid gap-4 rounded-2xl bg-white p-4 text-ink sm:grid-cols-2">
            {[1, 2, 3, 4].map((w) => {
              const days = dailyMissions.filter((m) => m.week === w);
              const done = days.filter((m) => row.completed.includes(m.day)).length;
              return (
                <div key={w}>
                  <h3 className="px-3 text-sm font-semibold">Week {w} · {days[0].weekTitle} <span className="font-normal text-muted">· {done}/{days.length}</span></h3>
                  <div className="mt-1">{days.map((m) => <Mission key={m.day} day={m.day} task={m.task} done={row.completed.includes(m.day)} today={m.day === today} />)}</div>
                </div>
              );
            })}
          </div>
        </details>
      </section>

      <section aria-labelledby="today-posts" className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="today-posts" className="text-xl">{next ? "Next week's recommended posts" : "This week's recommended posts"}</h2>
          <Link className="text-sm font-semibold text-brand" href={next ? "/app" : "/app?next=1"}>{next ? "← This week" : "Plan next week →"}</Link>
        </div>
        <Strategy id={u.id} p={p} paid={paid} next={next} performance={report.performance} lesson={lesson} />
      </section>

      {!needsAccounts && (
        <section aria-labelledby="today-kpis" className="grid gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="today-kpis" className="text-xl">Last 7 days</h2>
            <Link className="text-sm font-semibold text-brand" href="/app/results">All results →</Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {KPIS.map((k) => (
              <div className="card p-5" key={k}>
                <h3 className="text-sm text-muted">{k}</h3>
                <div className="my-2 text-3xl font-semibold">{fmtStat(report.current[k], k)}</div>
                <p className="text-xs text-muted">Previous 7 days · {fmtStat(report.prev[k], k)}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {advice && advice.length > 0 && (
        <p className="rounded-2xl border border-line bg-white px-5 py-4 text-sm"><b>Next week:</b> {advice.join(" ")}</p>
      )}
    </div>
  );
}

function ConnectCard({ x, linkedin }: { x: boolean; linkedin: boolean }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-brand bg-[#F2F7FD] p-6">
      <div>
        <h2 className="text-xl">Connect X &amp; LinkedIn</h2>
        <p className="mt-1 text-sm text-muted">
          {!x && !linkedin ? "Connect X so Reframe can learn from your posts, and LinkedIn so it can publish for you."
            : !x ? "Connect X so Reframe can learn from your posts." : "Connect LinkedIn so Reframe can publish for you."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {!x && <a className="btn btn-dark" href="/api/x/connect">Connect X</a>}
        {!linkedin && <a className="btn btn-blue" href="/api/linkedin/connect">Connect LinkedIn</a>}
      </div>
    </section>
  );
}
