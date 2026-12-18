// Today's "Yesterday" box: yesterday's numbers, compared with the days before, explained in plain sentences.
// Pure, so it can be tested without a database.

export type DayTweet = { day: string; text: string; impressions: number; engagements: number };
export type DayFacts = { day: string; kind: string; amount: number; value: number | null };

export type Yesterday = {
  day: string;
  x: { posts: number; impressions: number; engagements: number; avgImpressions: number | null; best: { text: string; impressions: number; engagements: number } | null };
  linkedin: number;
  business: { clicks: number; signups: number; purchases: number; revenue: number } | null;
  lines: string[];
};

const fmt = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, one: string, many = one + "s") => `${fmt(n)} ${n === 1 ? one : many}`;
const snippet = (t: string) => {
  const line = t.replace(/\s+/g, " ").trim();
  return line.length > 70 ? line.slice(0, 67).trimEnd() + "…" : line;
};

/** The day before `today` ("YYYY-MM-DD"), as "YYYY-MM-DD". */
export const dayBefore = (today: string, n = 1) => new Date(Date.parse(today + "T00:00:00Z") - n * 864e5).toISOString().slice(0, 10);

/**
 * `today` is the user's local date. `tweets` and `facts` carry their local day. The average covers the
 * 14 days before yesterday, counting only days with at least one X post, so quiet days don't drag it down.
 */
export function explainYesterday({ today, tweets, linkedinPosted, facts, tracking }: {
  today: string; tweets: DayTweet[]; linkedinPosted: number; facts: DayFacts[]; tracking: boolean;
}): Yesterday {
  const day = dayBefore(today);
  const from = dayBefore(today, 15);
  const mine = tweets.filter((t) => t.day === day);
  const impressions = mine.reduce((a, t) => a + t.impressions, 0);
  const engagements = mine.reduce((a, t) => a + t.engagements, 0);
  const before = new Map<string, number>();
  for (const t of tweets) if (t.day >= from && t.day < day) before.set(t.day, (before.get(t.day) ?? 0) + t.impressions);
  const avgImpressions = before.size >= 3 ? Math.round([...before.values()].reduce((a, b) => a + b, 0) / before.size) : null;
  const best = mine.length > 1 ? [...mine].sort((a, b) => b.engagements - a.engagements || b.impressions - a.impressions)[0] : null;

  const sum = (kind: string) => facts.filter((f) => f.day === day && f.kind === kind).reduce((a, f) => a + f.amount, 0);
  const business = tracking ? {
    clicks: sum("Click"),
    signups: sum("Signup"),
    purchases: sum("Purchase"),
    revenue: facts.filter((f) => f.day === day && f.kind === "Purchase").reduce((a, f) => a + (f.value ?? 0), 0),
  } : null;

  const lines: string[] = [];
  if (!mine.length) lines.push("You didn't post on X yesterday.");
  else {
    let s = `You posted ${plural(mine.length, "time")} on X and got ${plural(impressions, "view")} and ${plural(engagements, "reaction")}.`;
    if (avgImpressions) {
      const pct = Math.round(((impressions - avgImpressions) / avgImpressions) * 100);
      s += Math.abs(pct) < 10 ? " That's about your usual day."
        : pct > 0 ? ` That's ${pct}% more views than your usual posting day (${fmt(avgImpressions)}).`
        : ` That's ${-pct}% fewer views than your usual posting day (${fmt(avgImpressions)}).`;
    }
    lines.push(s);
    if (best) lines.push(`Your best one was "${snippet(best.text)}" with ${plural(best.engagements, "reaction")}.`);
  }
  lines.push(linkedinPosted ? `${plural(linkedinPosted, "post")} went out on LinkedIn.` : "Nothing went out on LinkedIn. Today's post below is a good place to start.");
  if (business) {
    const parts = [business.clicks && plural(business.clicks, "click") + " to your site", business.signups && plural(business.signups, "signup"), business.purchases && plural(business.purchases, "sale")].filter(Boolean);
    lines.push(parts.length ? `From your links: ${parts.join(", ")}.` : "No clicks or sales came from your links yesterday.");
  }
  return { day, x: { posts: mine.length, impressions, engagements, avgImpressions, best }, linkedin: linkedinPosted, business, lines };
}
