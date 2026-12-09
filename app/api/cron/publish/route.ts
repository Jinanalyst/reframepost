import { NextRequest, NextResponse } from "next/server";
import { sql, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { postToLinkedIn, LinkedInError } from "@/lib/linkedin";

export const dynamic = "force-dynamic";

// Called every ~5 min by hPanel cron / cron-job.org:
//   curl -s -H "Authorization: Bearer $CRON_SECRET" https://reframeposts.site/api/cron/publish
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Claim due rows atomically so overlapping cron runs never double-post.
  const claimed = await db.transaction(async (tx) => {
    const [rows] = (await tx.execute(sql`SELECT id FROM drafts WHERE status IN ('scheduled') AND scheduled_at <= NOW() ORDER BY scheduled_at LIMIT 20 FOR UPDATE SKIP LOCKED`)) as unknown as [{ id: string }[]];
    if (!rows.length) return [];
    await tx.execute(sql`UPDATE drafts SET status='posting' WHERE id IN (${sql.join(rows.map((r) => sql`${r.id}`), sql`, `)})`);
    return rows.map((r) => r.id);
  });

  let posted = 0, failed = 0, retried = 0;
  for (const id of claimed) {
    const d = (await db.select().from(schema.drafts).where(eq(schema.drafts.id, id)).limit(1))[0];
    try {
      const urn = await postToLinkedIn(d.userId, d.finalText ?? "");
      await db.update(schema.drafts).set({ status: "posted", postedAt: new Date(), linkedinPostUrn: urn }).where(eq(schema.drafts.id, id));
      posted++;
    } catch (e) {
      const attempts = d.attempts + 1;
      const disconnected = e instanceof LinkedInError && e.disconnected;
      const msg = e instanceof Error ? e.message : "error";
      if (attempts >= 3 || disconnected) {
        await db.update(schema.drafts).set({ status: "failed", attempts, error: msg.slice(0, 250) }).where(eq(schema.drafts.id, id));
        failed++;
      } else {
        await db.update(schema.drafts).set({ status: "scheduled", attempts, scheduledAt: new Date(Date.now() + 5 * 60e3) }).where(eq(schema.drafts.id, id));
        retried++;
      }
    }
  }
  return NextResponse.json({ claimed: claimed.length, posted, failed, retried });
}
