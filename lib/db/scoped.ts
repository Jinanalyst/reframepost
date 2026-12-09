// Every user-data query goes through here so it is always filtered by user_id.
import { and, desc, eq, asc } from "drizzle-orm";
import { db, schema } from "./index";
const { drafts } = schema;

export function scoped(userId: string) {
  return {
    listByStatus: (status: string) =>
      db.select().from(drafts).where(and(eq(drafts.userId, userId), eq(drafts.status, status)))
        .orderBy(status === "scheduled" ? asc(drafts.scheduledAt) : desc(drafts.createdAt)),
    recentPosted: () =>
      db.select().from(drafts).where(and(eq(drafts.userId, userId)))
        .orderBy(desc(drafts.createdAt)).limit(20),
    get: async (id: string) =>
      (await db.select().from(drafts).where(and(eq(drafts.id, id), eq(drafts.userId, userId))).limit(1))[0],
    update: (id: string, patch: Partial<typeof drafts.$inferInsert>) =>
      db.update(drafts).set(patch).where(and(eq(drafts.id, id), eq(drafts.userId, userId))),
    remove: (id: string) => db.delete(drafts).where(and(eq(drafts.id, id), eq(drafts.userId, userId))),
  };
}
