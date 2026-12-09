// LinkedIn rewrite styles. No server imports: safe for client components.

/** Display order everywhere (tabs, demo, prompt). */
export const FORMATS = ["story", "insight", "list", "contrarian", "short"] as const;
export type Format = (typeof FORMATS)[number];
export const FORMAT_LABELS: Record<Format, string> = { story: "Story", insight: "Insight", list: "List", contrarian: "Contrarian", short: "Short" };
/** LinkedIn's hard limit for a post's commentary. */
export const LINKEDIN_MAX = 3000;
