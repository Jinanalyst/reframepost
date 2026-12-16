import type { ContentRow } from "./core.ts";

type LearningMetric = "purchases" | "leads" | "signups" | "clicks";
const priorities: LearningMetric[] = ["purchases", "leads", "signups", "clicks"];
export const learningLabels: Record<LearningMetric, string> = {
  purchases: "Purchases", leads: "Inquiries and demo requests", signups: "Signups", clicks: "Link clicks",
};
type Example = { id: string; title: string; count: number; impressions: number; perThousand: number };
export type Lesson = { source: string; metric: LearningMetric; higher: Example; comparison: Example; experiment: string };

/** Compare distinct tracked drafts on the same channel and outcome. Missing is not zero. */
export function learnFromPerformance(content: ContentRow[]): Lesson | null {
  const groups = new Map<string, ContentRow[]>();
  for (const row of content) {
    if (!row.draftId || row.source === "direct" || (row.impressions ?? 0) < 100) continue;
    const group = groups.get(row.source) ?? [];
    group.push(row);
    groups.set(row.source, group);
  }
  for (const metric of priorities) {
    let best: Lesson | null = null;
    for (const [source, group] of groups) {
      // Clicks default to zero in the report; skip zero here, since it can mean no observations.
      const candidates = group.flatMap((r) => {
        const count = r[metric];
        if (count === null || (metric === "clicks" && count === 0)) return [];
        const impressions = r.impressions!;
        return [{ id: r.id, draftId: r.draftId, title: r.title, count, impressions, perThousand: count * 1000 / impressions }];
      }).sort((a, b) => b.perThousand - a.perThousand || b.impressions - a.impressions || a.id.localeCompare(b.id));
      const higher = candidates.find((a) => a.count >= 3);
      // Use the strongest other observed example, rather than picking the weakest comparison.
      const comparison = candidates.find((b) => b.draftId !== higher?.draftId);
      if (!higher || !comparison || higher.perThousand <= comparison.perThousand) continue;
      const experiment = metric === "clicks"
        ? "Keep the offer and landing page fixed. Test a new opening on this topic against one comparable post. Compare clicks at the same post age."
        : "Keep the audience, format and destination fixed. Test one alternate call to action on the same topic and compare the same outcome at the same post age.";
      if (!best || higher.impressions + comparison.impressions > best.higher.impressions + best.comparison.impressions) {
        best = { source, metric, higher, comparison, experiment };
      }
    }
    if (best) return best;
  }
  return null;
}
