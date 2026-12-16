import Link from "next/link";
import { fmtInt, SOURCE_LABEL } from "@/lib/analytics/core";
import { learningLabels, type Lesson } from "@/lib/analytics/learning";

export default function PerformanceLearning({ lesson, days, nextStrategy = false }: { lesson: Lesson | null; days: number; nextStrategy?: boolean }) {
  return (
    <section aria-label="Performance Learning" className="card min-w-0 p-5 sm:p-6">
      <div className="eyebrow">Performance Learning · last {days} days</div>
      <h2 className="mt-2 text-xl">What to try next</h2>
      {lesson ? (
        <>
          <p className="mt-2 text-sm text-muted">{SOURCE_LABEL[lesson.source] ?? lesson.source} · {learningLabels[lesson.metric]} per 1,000 impressions</p>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {[lesson.higher, lesson.comparison].map((r) => (
              <div key={r.id} className="min-w-0 rounded-xl bg-black/5 px-4 py-3">
                <dt className="break-words text-sm font-semibold">{r.title}</dt>
                <dd className="mt-1 text-sm tabular-nums">{r.perThousand.toFixed(1)} / 1,000 <span className="text-xs text-muted">· {fmtInt(r.count)} from {fmtInt(r.impressions)} impressions</span></dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm"><b>Next experiment:</b> {lesson.experiment}</p>
          <p className="mt-2 text-xs text-muted">This is an observed difference between tracked links, not proof that the content caused it. Counts can include manually recorded events.</p>
          {nextStrategy && <Link className="mt-3 inline-block text-sm font-semibold text-brand" href="/growth?view=Content%20Strategy&amp;next=1">Use the signal in next week’s strategy →</Link>}
        </>
      ) : (
        <p className="mt-2 text-sm text-muted">Not enough comparable evidence yet. Use separate tracking links on two posts on the same channel and log at least 100 impressions each. This panel waits for comparable event data rather than guessing a winner.</p>
      )}
    </section>
  );
}
