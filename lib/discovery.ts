import { COMPANY, SITE, SUPPORT_EMAIL } from "./site";

export const summary = "Reframe helps founders turn tweets and threads into LinkedIn posts in their own voice, plan a week of content and track visits and signups.";
export const pages = [
  ["Reframe", "/", "Product overview, free demo, pricing and frequently asked questions"],
  ["Hook Checker", "/hook-checker", "Score a tweet’s opening line and get three alternatives without signing in"],
  ["About", "/about", "How Reframe works and who operates it"],
  ["Contact", "/contact", "Product, billing and privacy support"],
  ["Privacy Policy", "/privacy", "How Reframe handles data"],
  ["Terms of Service", "/terms", "Account, payment and refund terms"],
  ["Start free", "/signup", "Create an account or sign in"],
];
const links = pages.map(([name, path, description]) =>
  `- [${name}](${SITE}${path}): ${description}`
).join("\n");

export const overview = `# Reframe

> ${summary}

## Public pages

${links}

## Agent resources

- [Homepage in Markdown](${SITE}/index.md)
- [Sitemap](${SITE}/sitemap.xml)
- [Read-only MCP server card](${SITE}/.well-known/mcp/server-card.json)
`;

export const markdown = `# Reframe

${summary}

## How it works

1. [Try the demo](${SITE}/#try) with a tweet or thread. Voice DNA uses writing samples to match your style.
2. Review the draft, check the facts and compare opening lines in Hook Lab.
3. Approve posts before scheduling. Track visits and confirmed signups separately to plan your next week.

## Plans

- Free growth plan — business profile, weekly topic templates, 30 daily missions and up to five AI drafts per day.
- Lifetime access — $49 once, with unlimited AI rewrites, Hook Lab, scheduling, analytics and a 30-day refund window.

[Compare plans](${SITE}/#pricing) · [Frequently asked questions](${SITE}/#faq)

## Explore Reframe

${links}

Operated by ${COMPANY}. [Email support](mailto:${SUPPORT_EMAIL}).
`;

export const tool = {
  name: "get_reframe_guide",
  description: "Read Reframe’s features, pricing, public page links and support details. No account or input required.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};
export function guide() {
  return { content: [{ type: "text" as const, text: markdown }] };
}
