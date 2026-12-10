// X Autopilot settings. Prices come from https://docs.x.com/x-api/getting-started/pricing (read 2026-12-10).
// X changes them from time to time: the developer console is the source of truth, so update these numbers here.
// No imports: the tests load this file directly with Node.

export const AUTOPILOT_PRICES = {
  post: 0.015, // "Post: Create", per request
  postWithLink: 0.2, // "Post: Create (with URL)", per request
  altText: 0.005, // "Media Metadata", per request (alt text on an image)
  mediaUpload: 0, // no line on the pricing page; set it here if X starts charging for uploads
  read: 0.005, // "Post: Read", per post returned (Refresh results)
} as const;

/**
 * Who may use Autopilot. Every X post costs API money and customers pay $49 once, so it is admin-only for now.
 * "own_keys" is the switch for later: customers would bring their own X API keys (not built yet).
 */
export const AUTOPILOT_ACCESS: "admin" | "own_keys" = "admin";

export const MAX_POST_LEN = 280;
export const MAX_POSTS_PER_DAY = 4;
export const DEFAULT_TIMEZONE = "Asia/Seoul";
/** A slot missed by more than this is moved to the next free slot instead of posting late in a burst. */
export const MISSED_GRACE_MS = 2 * 3600e3;
/** A post left in "publishing" this long (process killed mid-post) goes to needs_check, never retried. */
export const STUCK_MS = 10 * 60e3;
/** X calls that take longer than this count as "unknown result". */
export const X_TIMEOUT_MS = 20_000;
/** Posts handled per cron tick. */
export const POSTS_PER_TICK = 3;
export const RESULTS_LIMIT = 30;

/** Test mode is ON unless AUTOPILOT_DRY_RUN is exactly "false". */
export const isDryRun = (env: Record<string, string | undefined> = process.env) => (env.AUTOPILOT_DRY_RUN ?? "true").trim().toLowerCase() !== "false";
/** Hard monthly spending cap in USD (default $5). */
export function monthlyCap(env: Record<string, string | undefined> = process.env) {
  const n = Number(env.AUTOPILOT_MONTHLY_CAP_USD);
  return Number.isFinite(n) && n >= 0 && env.AUTOPILOT_MONTHLY_CAP_USD?.trim() ? n : 5;
}
