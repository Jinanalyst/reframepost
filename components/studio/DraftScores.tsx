import { scoreDraft, type ScoreContext } from "@/lib/studio/scores";

export default function DraftScores({ text, context }: { text: string; context: ScoreContext }) {
  const scores = scoreDraft(text, context);
  if (!scores) return null;
  return (
    <section aria-label="Draft scores" className="mt-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          { title: "Viral Score", purpose: "How easy the draft is to read and worth passing on", score: scores.viral },
          { title: "Conversion Score", purpose: "How clear and measurable the next step is", score: scores.conversion },
        ].map(({ title, purpose, score }) => (
          <div key={title} className="min-w-0 rounded-xl border border-line px-4 py-3">
            <h3 className="flex flex-wrap justify-between gap-1 font-sans text-sm font-semibold">
              {title} <span className="text-brand tabular-nums">{score.value}/100</span>
            </h3>
            <p className="mt-1 text-xs text-muted">{purpose}</p>
            <details className="mt-2 text-xs">
              <summary className="cursor-pointer font-semibold text-brand">See checks and suggestions</summary>
              <ul className="mt-2 space-y-2">
                {score.checks.map((c) => <li key={c.label}>
                  <b>{c.label}</b> · {c.passed ? c.points : 0}/{c.points}
                  {!c.passed && <p className="text-muted">{c.suggestion}</p>}
                </li>)}
              </ul>
            </details>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">Editing checks, not predictions of shares or sales. A post written just for awareness may not need a call to action. See observed results in Analytics.</p>
    </section>
  );
}
