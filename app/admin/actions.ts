"use server";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentUser, isAdmin } from "@/lib/session";
import { runOne } from "@/lib/publish";

/** Admin: put a failed post back in the queue and try it immediately. */
export async function retryPost(form: FormData) {
  if (!isAdmin(await currentUser())) notFound();
  const id = String(form.get("id") || "");
  const sp = schema.scheduledPosts;
  const row = (await db.select().from(sp).where(eq(sp.id, id)).limit(1))[0];
  if (!row || row.status !== "failed") return;
  await db.update(sp).set({ status: "pending", attempts: 0, nextAttemptAt: null, lastError: null, scheduledAt: new Date() })
    .where(and(eq(sp.id, id), eq(sp.status, "failed")));
  await db.update(schema.drafts).set({ status: "scheduled" }).where(eq(schema.drafts.id, row.draftId));
  await runOne(id);
  revalidatePath("/admin");
}
