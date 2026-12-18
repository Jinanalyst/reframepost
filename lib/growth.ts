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
/** What each content objective means, what it changes in the post, and how the writer is told to do it. */
export const objectiveInfo: Record<(typeof objectives)[number], {
  meaning: string;
  ending: string;
  link: boolean;
  prompt: string;
  cta: string | null;
}> = {
  "Increase Awareness": {
    meaning: "Reach new people who don't know you yet.",
    ending: "Ends on the takeaway. No sales ask.",
    link: false,
    prompt: "Pick the part of the source the target audience has most likely lived through, and keep its specific details. Do not widen it into general advice. Do not mention or promote the product.",
    cta: null,
  },
  "Build Authority": {
    meaning: "Show you know this topic deeply.",
    ending: "Ends on your point of view. No sales ask.",
    link: false,
    prompt: "Lead with a clear point of view, then show the reasoning, method or trade-off that is in the source: the how and the why. Teach, don't sell. Do not mention or promote the product.",
    cta: null,
  },
  "Drive Traffic": {
    meaning: "Send readers to your website.",
    ending: "Ends with a line pointing to your link.",
    link: true,
    prompt: "Give the key idea, and leave the deeper detail for the website so the reader has a reason to click.",
    cta: "a short line that invites the reader to read more on the website (the link is added separately)",
  },
  "Generate Leads": {
    meaning: "Start conversations with people who could buy.",
    ending: "Ends inviting the right people to message you.",
    link: false,
    prompt: "Mention the audience's problem at most once, only in versions where the source already touches it, using the source's own details. Never add a sentence describing who the product is for.",
    cta: "a short line inviting readers who have this problem to send a direct message",
  },
  "Promote Product": {
    meaning: "Show how your product solves the problem.",
    ending: "Ends with one line about your product and a link.",
    link: true,
    prompt: "Connect the source's point to the problem the product solves, using only the product description in context. Mention the product by name once at most. Never invent features, prices or results.",
    cta: "a short line that names the product and invites the reader to try it (the link is added separately)",
  },
  "Increase Signups": {
    meaning: "Get readers to sign up or start a trial.",
    ending: "Ends with one clear sign-up line and a link.",
    link: true,
    prompt: "Show the outcome a reader gets, then make signing up the single obvious next step.",
    cta: "a short line asking the reader to sign up (the link is added separately)",
  },
};
export type Objective = (typeof objectives)[number];
const plain = (s: string) => s.replace(/\s+/g, " ").trim();
/** Fallback closing line per objective when the model's line is missing or fails the checks. Uses only the Business Profile. */
export function ctaFallback(o: Objective, p?: Partial<Profile> | null) {
  const name = plain(p?.["Business Name"] ?? ""), ask = plain(p?.["Call to Action"] ?? "").replace(/[.!?]+$/, "");
  switch (o) {
    case "Drive Traffic": return "The full breakdown is on our site.";
    case "Generate Leads": return "If you're working through this, send me a message.";
    case "Promote Product": return name ? `This is the problem ${name} is built for.${ask ? " " + ask + "." : ""}` : ask ? ask + "." : "This is the problem our product is built for.";
    case "Increase Signups": return ask ? ask + "." : "You can sign up through the link below.";
    default: return "";
  }
}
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
export function unpackDestination(target: string) {
  const url = new URL(target);
  const campaign = url.searchParams.get("utm_campaign") || "";
  for (const key of ["utm_source", "utm_medium", "utm_campaign", "utm_content"])
    url.searchParams.delete(key);
  return { url: url.href, campaign };
}

export function destination(
  raw: string,
  website: string | string[] | null,
  id: string,
  campaign: string,
) {
  const url = new URL(raw);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    !/^https:\/\//i.test(raw) ||
    (website !== null && ![website].flat().some((site) => new URL(site).origin === url.origin))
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
export const missions = [
  [
    "Business Analysis & Setup",
    "Describe the product",
    "Choose one target segment",
    "List recurring problems",
    "Review alternatives",
    "Choose one conversion goal",
    "Save a writing sample",
    "Pick a posting cadence",
  ],
  [
    "Content Publishing",
    "Select an X post",
    "Draft a practical tip",
    "Review every claim",
    "End with one clear next step",
    "Publish an approved post",
    "Reply to reader questions",
    "Record impressions",
  ],
  [
    "Performance Optimization",
    "Compare posts at equal ages",
    "Review click counts",
    "Identify a topic to retest",
    "Change only the hook",
    "Publish the variation",
    "Record new impressions",
    "Compare formats",
  ],
  [
    "Conversion Analysis & Growth Report",
    "Check visit attribution",
    "Reconcile signup events",
    "Review inquiries",
    "Verify first purchases",
    "Compare calls to action",
    "Identify missing data",
    "Read the weekly report",
    "Choose a new experiment",
    "Plan next month",
  ],
];
