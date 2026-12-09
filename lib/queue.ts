import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { DEFAULT_SLOTS, nextSlots } from "@/lib/slots";

/** Re-assigns scheduled_at for all queued drafts, in queue order, onto the user's next slots. */
export async function reschedule(userId: string) {
  const user = (await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1))[0];
  const rows = await db.select().from(schema.drafts)
    .where(and(eq(schema.drafts.userId, userId), eq(schema.drafts.status, "scheduled")))
    .orderBy(asc(schema.drafts.scheduledAt), asc(schema.drafts.createdAt));
  const slots = nextSlots(user.slots ?? DEFAULT_SLOTS, user.timezone || "UTC", rows.length);
  await Promise.all(rows.map((r, i) => db.update(schema.drafts).set({ scheduledAt: slots[i] }).where(eq(schema.drafts.id, r.id))));
}
export async function setOrder(userId: string, ids: string[]) {
  // Temporarily spread order via createdAt-independent scheduledAt using existing times sorted.
  const rows = await db.select().from(schema.drafts).where(and(eq(schema.drafts.userId, userId), eq(schema.drafts.status, "scheduled")));
  const times = rows.map((r) => r.scheduledAt!).sort((a, b) => +a - +b);
  await Promise.all(ids.map((id, i) => times[i] && db.update(schema.drafts).set({ scheduledAt: times[i] }).where(and(eq(schema.drafts.id, id), eq(schema.drafts.userId, userId)))));
}
