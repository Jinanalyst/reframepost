export const goals = [
  "Brand Awareness",
  "Personal Branding",
  "Website Traffic",
  "Lead Generation",
  "User Acquisition",
  "Sales",
] as const;
export const objectives = [
  "Increase Awareness",
  "Build Authority",
  "Drive Traffic",
  "Generate Leads",
  "Promote Product",
  "Increase Signups",
] as const;
export const types = [
  "Problem Solving",
  "Educational",
  "Case Study",
  "Build in Public",
  "Personal Story",
  "Product Promotion",
  "Industry Insights",
] as const;
export const events = [
  "Website Visit",
  "Signup",
  "Free Trial",
  "Demo Request",
  "Contact Inquiry",
  "Purchase",
] as const;
export const manual = [...events, "Impressions", "Minutes saved"] as const;
export const fields = [
  "Business Name",
  "Website URL",
  "Industry",
  "Product Description",
  "Target Audience",
  "Customer Pain Points",
  "Main Competitors",
  "Main Business Goal",
  "Call to Action",
  "Weekly Posting Frequency",
] as const;
export type Profile = Record<(typeof fields)[number], string>;
export const objectiveFor = (p: Profile) =>
  objectives[
    [0, 1, 2, 3, 5, 4][
      (goals as readonly string[]).indexOf(p["Main Business Goal"])
    ] ?? 0
  ];
export const week = (time = Date.now()) =>
  Math.floor((time + 3 * 864e5) / (7 * 864e5));
export function ideas(p: Profile, tweets: string[], period: number) {
  const pain = p["Customer Pain Points"].split(/[;\n]/).filter(Boolean);
  const audience = p["Target Audience"],
    goal = p["Main Business Goal"];
  const start =
    [6, 4, 1, 0, 3, 5][(goals as readonly string[]).indexOf(goal)] ?? 0;
  return Array.from(
    { length: Number(p["Weekly Posting Frequency"]) },
    (_, i) => {
      const j = (start + i + (period % 7)) % 7,
        problem = pain[(period + i) % pain.length] || p["Customer Pain Points"];
      const source = tweets[(period + i) % tweets.length]?.slice(0, 850) || "";
      const topic =
        [
          "A workaround for",
          "A beginner’s guide to",
          "A real example to document about",
          "A product decision around",
          "A lesson to share about",
          "A walkthrough addressing",
          "An industry assumption about",
        ][j] +
        " " +
        problem;
      return {
        type: types[j],
        topic,
        audience,
        objective: objectiveFor(p),
        format: [
          "List",
          "Insight",
          "Story",
          "Short",
          "Story",
          "List",
          "Contrarian",
        ][j],
        hook:
          [
            "How would you approach",
            "What should a beginner know about",
            "What evidence would change your mind about",
            "What would you build first to address",
            "What do you wish you knew about",
            "How could " + p["Business Name"] + " help with",
            "What does " + p.Industry + " overlook about",
          ][j] +
          " " +
          problem +
          "?",
        cta:
          j === 5
            ? p["Call to Action"]
            : "Optional · Ask readers how they handle this.",
        reason:
          "Test whether a " +
          types[j].toLowerCase() +
          " post about this audience pain point supports " +
          goal +
          (source
            ? ". Adapt the saved X post below."
            : ". Add firsthand details before publishing."),
        source,
      };
    },
  );
}
export type Idea = ReturnType<typeof ideas>[number];
export const previewAgent = (ua: string) =>
  !ua ||
  /bot|crawler|spider|preview|slurp|facebookexternalhit|headless|unfurl|embedly|curl|wget|python-requests|scanner/i.test(
    ua,
  );
export function destination(
  raw: string,
  website: string,
  id: string,
  campaign: string,
) {
  const url = new URL(raw);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.origin !== new URL(website).origin
  )
    throw Error("Use your business website’s HTTPS origin.");
  for (const [k, v] of Object.entries({
    utm_source: "linkedin",
    utm_medium: "social",
    utm_campaign: campaign,
    utm_content: id,
  }))
    url.searchParams.set(k, v);
  return url.href;
}
export type Fact = {
  kind: string;
  amount: number;
  visitor: string | null;
  linkId: string;
  at: Date;
};
export function stats(rows: Fact[], published: number) {
  const sum = (...keys: string[]) => {
    const matching = rows.filter((r) => keys.includes(r.kind));
    return matching.length ? matching.reduce((a, b) => a + b.amount, 0) : null;
  };
  const distinct = (kind: string) =>
    new Set(
      rows.filter((r) => r.kind === kind && r.visitor).map((r) => r.visitor),
    );
  const visits = distinct("Website Visit"),
    signups = distinct("Signup");
  const reported = rows.filter((r) => r.kind === "Website Visit" && !r.visitor);
  const purchases=rows.filter(r=>r.kind==="Purchase");
  const converted = [...visits].filter((v) => signups.has(v)).length;
  return {
    "Published Posts": published,
    "Total Impressions": sum("Impressions"),
    "Website Visitors":
      visits.size || reported.length
        ? visits.size + reported.reduce((n, r) => n + r.amount, 0)
        : null,
    "Link Clicks": sum("Click"),
    Leads: sum("Demo Request", "Contact Inquiry"),
    Signups: sum("Signup"),
    Customers: purchases.length ? distinct("Purchase").size + purchases.filter(r=>!r.visitor).reduce((n,r)=>n+r.amount,0) : null,
    "Conversion Rate":
      visits.size && signups.size
        ? Math.round((1000 * converted) / visits.size) / 10
        : null,
    "Estimated Time Saved": sum("Minutes saved"),
  };
}
export function periodRows<T extends { at: Date }>(
  rows: T[],
  end: number,
  days: number,
) {
  return rows.filter((r) => +r.at >= end - days * 864e5 && +r.at < end);
}
/** The model receives aggregate counts only, never visitor ids or tracking tokens. */
export function recentResults(rows: Fact[], now: number) {
  function summarize(end: number, days: number) {
    const period = periodRows(rows, end, days);
    if (!period.length) return "no recorded events";
    const { "Published Posts": ignored, ...metrics } = stats(period, 0);
    const counts = Object.fromEntries(events.map(kind => {
      const matching = period.filter(r => r.kind === kind);
      return [kind, matching.length ? matching.reduce((n, r) => n + r.amount, 0) : null];
    }));
    return JSON.stringify({ metrics, events: counts });
  }
  return [7, 30].map(days =>
    "Tracking last " + days + " days: " + summarize(now, days) +
    "\nPrevious " + days + " days: " + summarize(now - days * 864e5, days)
  ).join("\n") + "\nNull means unavailable. Conversion Rate is matched visits to signups (%).";
}

export function growthTarget(view: string | undefined, days?: string, next?: string) {
  const base = "/dashboard/marketer";
  switch (view) {
    case "Settings": return base + "/profile";
    case "Content Strategy": return base + "/strategy" + (next === "1" ? "?next=1" : "");
    case "Create": return base + "/studio";
    case "Calendar": return base + "/studio#calendar";
    case "Conversions":
    case "Analytics":
    case "Growth Coach":
      return base + "/analytics?view=" + encodeURIComponent(view) +
        (days && ["7", "30", "90"].includes(days) ? "&days=" + days : "");
    default: return base;
  }
}
