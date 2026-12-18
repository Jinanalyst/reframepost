import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.dirname(fileURLToPath(import.meta.url));

/** /growth?view=… → new page. `value` is matched against the decoded query value (whole string). */
const growthViews = [
  ["Overview", "/app"],
  ["Content.Strategy", "/app"],
  ["Growth.Coach", "/app"],
  ["30-Day.Growth.Plan", "/app"],
  ["Analytics", "/app/results"],
  ["Conversions", "/app/settings?tab=tracking"],
  ["Settings", "/app/settings?tab=profile"],
  ["Create", "/app/create"],
  ["Calendar", "/app/schedule?tab=calendar"],
  ["Voice.DNA", "/app/settings?tab=voice"],
];

/** Old dashboard URLs (bookmarks, emails, OAuth apps) keep working. The original query string is carried over. */
const moved = [
  ["/dashboard", "/app/create"],
  ["/dashboard/hook-lab", "/app/create"],
  ["/dashboard/studio", "/app/schedule?tab=drafts"],
  ["/dashboard/calendar", "/app/schedule?tab=calendar"],
  ["/dashboard/queue", "/app/schedule?tab=published"],
  ["/dashboard/analytics", "/app/results"],
  ["/dashboard/voice", "/app/settings?tab=voice"],
  ["/dashboard/billing", "/app/settings?tab=billing"],
];

/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  async redirects() {
    return [
      ...growthViews.map(([value, destination]) => ({ source: "/growth", has: [{ type: "query", key: "view", value }], destination, statusCode: 301 })),
      { source: "/growth", destination: "/app", statusCode: 301 },
      ...moved.map(([source, destination]) => ({ source, destination, statusCode: 301 })),
      { source: "/dashboard/:rest*", destination: "/app", statusCode: 301 },
    ];
  },
  webpack(config) {
    config.resolve.alias["@"] = root;
    return config;
  },
};
