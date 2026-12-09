import { eq, and, inArray, desc } from "drizzle-orm";
import { requirePaidUser } from "@/lib/session";
import { db, schema } from "@/lib/db";
import { scoped } from "@/lib/db/scoped";
import { DEFAULT_SLOTS, fmtDay, fmtTime, slotSummary } from "@/lib/slots";
import QueueList from "@/components/QueueList";

export const metadata = { title: "Queue — Reframe" };
export default async function QueuePage() {
  const u = await requirePaidUser();
  const tz = u.timezone || "UTC";
  const slots = u.slots ?? DEFAULT_SLOTS;
  const queued = await scoped(u.id).listByStatus("scheduled");
  const recent = await db.select().from(schema.drafts)
    .where(and(eq(schema.drafts.userId, u.id), inArray(schema.drafts.status, ["posted", "failed"])))
    .orderBy(desc(schema.drafts.createdAt)).limit(10);
  const li = (await db.select().from(schema.linkedinAccounts).where(eq(schema.linkedinAccounts.userId, u.id)).limit(1))[0];
  return (
    <QueueList
      summary={slotSummary(slots, tz)} slots={slots} tz={tz}
      items={queued.map((d) => ({ id: d.id, text: d.finalText ?? "", day: d.scheduledAt ? fmtDay(d.scheduledAt, tz) : "", time: d.scheduledAt ? fmtTime(d.scheduledAt, tz) : "" }))}
      recent={recent.map((d) => ({
        id: d.id, text: d.finalText ?? "", status: d.status, error: d.error, attempts: d.attempts,
        when: d.postedAt ? `${fmtDay(d.postedAt, tz)} ${fmtTime(d.postedAt, tz)}` : "",
        url: d.linkedinPostUrn ? `https://www.linkedin.com/feed/update/${d.linkedinPostUrn}` : "",
      }))}
      linkedinConnected={!!li}
    />
  );
}
