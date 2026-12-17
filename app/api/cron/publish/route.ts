import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { runDue } from "@/lib/publish";
import { autoSyncDue } from "@/lib/x";
import { cleanupImages } from "@/lib/images";
import { autopilotTick } from "@/lib/autopilot/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Called every minute by Hostinger hPanel cron:
//   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://reframepost.site/api/cron/publish
// (an "x-cron-secret: $CRON_SECRET" header also works)
function authorized(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = req.headers.get("x-cron-secret") ?? req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const a = Buffer.from(got), b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function handle(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const publish = await runDue(10);
  // New X posts are fetched when the user opens the app (once a day, see syncOnVisit), so X reads are spent only on
  // active users. X_CRON_SYNC=true brings back the daily sync of every account from cron. Never blocks publishing.
  const sync = process.env.X_CLIENT_ID && process.env.X_CRON_SYNC === "true" ? await autoSyncDue(3).catch((e) => { console.error("auto sync failed", e); return null; }) : null;
  // Image files: deleted 7 days after posting (cancelled posts delete theirs right away).
  const images = await cleanupImages().catch((e) => { console.error("image cleanup failed", e); return null; });
  // X Autopilot (admin only): due approved X posts. Separate from LinkedIn; a failure here never blocks it.
  const autopilot = await autopilotTick().catch((e) => { console.error("autopilot tick failed", e instanceof Error ? e.message : e); return null; });
  return NextResponse.json({ publish, sync, images, autopilot });
}
export const GET = handle;
export const POST = handle;
