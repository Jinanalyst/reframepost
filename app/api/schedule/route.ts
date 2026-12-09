import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentUser, hasAccess } from "@/lib/session";
import { splitPlain } from "@/lib/ai/rewrite";
import { linkedinStatus } from "@/lib/linkedin";
import { localToUtc, nextFreeSlot, runOne } from "@/lib/publish";
import { getTweet } from "@/lib/x";

const { scheduledPosts: sp, drafts } = schema;
const When = z.discriminatedUnion("type", [
  z.object({ type: z.literal("now") }),
  z.object({ type: z.literal("next") }),
  z.object({ type: z.literal("at"), local: z.string() }), // "YYYY-MM-DDTHH:MM" in the user's timezone
]);
const Text = z.string().trim().min(1).max(3000);
type U = NonNullable<Awaited<ReturnType<typeof currentUser>>>;
const err = (error: string, status = 400, extra: object = {}) => NextResponse.json({ error, ...extra }, { status });

async function gate() {
  const u = await currentUser();
  return hasAccess(u) ? u : null;
}

/** Resolves a "when" to UTC and checks LinkedIn can still post at that time. */
async function resolveWhen(u: U, when: z.infer<typeof When>): Promise<Date | NextResponse> {
  const tz = u.timezone || "UTC";
  let at: Date | null;
  if (when.type === "now") at = new Date();
  else if (when.type === "next") at = await nextFreeSlot(u.id, u.slots, tz);
  else at = localToUtc(when.local, tz);
  if (!at) return err(when.type === "next" ? "No free slot found. Edit your slots." : "Pick a valid date and time.");
  if (when.type === "at" && at.getTime() < Date.now() - 60e3) return err("Pick a time in the future.");
  if (at.getTime() > Date.now() + 365 * 86400e3) return err("Pick a time within the next year.");
  const li = await linkedinStatus(u.id);
  if (!li.connected) return err("Connect LinkedIn first.", 409, { reconnect: true });
  if (li.expired || (li.expiresAt && li.expiresAt <= at))
    return err("Your LinkedIn connection expires before then. Reconnect LinkedIn first.", 409, { reconnect: true });
  return at;
}

// Approve a version and schedule it (or post it now).
const Create = z.object({
  sourceText: z.string().max(4000),
  tweetId: z.string().regex(/^\d{1,32}$/).optional(),
  format: z.enum(["story", "insight", "short"]),
  text: Text,
  when: When,
});
export async function POST(req: NextRequest) {
  const u = await gate();
  if (!u) return err("Unauthorized", 401);
  const b = Create.safeParse(await req.json().catch(() => null));
  if (!b.success) return err("Invalid post (max 3,000 characters).");
  const at = await resolveWhen(u, b.data.when);
  if (at instanceof NextResponse) return at;
  if (b.data.tweetId && !(await getTweet(u.id, b.data.tweetId))) return err("Tweet not found.", 404);

  const { hook, body } = splitPlain(b.data.text);
  const draftId = randomUUID(), id = randomUUID();
  await db.insert(drafts).values({
    id: draftId, userId: u.id, tweetId: b.data.tweetId ?? null, format: b.data.format, hook, body,
    status: "scheduled", sourceText: b.data.sourceText, finalText: b.data.text,
  });
  await db.insert(sp).values({ id, draftId, userId: u.id, scheduledAt: at });

  if (b.data.when.type !== "now") return NextResponse.json({ ok: true, id, scheduledAt: at.toISOString() });
  const r = await runOne(id);
  if (r?.result === "posted") return NextResponse.json({ ok: true, id, posted: true, urn: r.row.linkedinPostUrn });
  const msg = r?.row.lastError || "Post failed";
  return err(r?.result === "retry" ? `${msg} We'll retry automatically.` : msg, 502, { id, reconnect: msg.includes("Reconnect LinkedIn") });
}

// Edit text, reschedule, or retry a failed post.
const Patch = z.object({ id: z.string(), text: Text.optional(), when: When.optional(), retry: z.boolean().optional() });
export async function PATCH(req: NextRequest) {
  const u = await gate();
  if (!u) return err("Unauthorized", 401);
  const b = Patch.safeParse(await req.json().catch(() => null));
  if (!b.success) return err("Invalid request.");
  const row = (await db.select().from(sp).where(and(eq(sp.id, b.data.id), eq(sp.userId, u.id))).limit(1))[0];
  if (!row) return err("Not found.", 404);
  const editable = row.status === "pending" || row.status === "failed";
  if (!editable) return err(row.status === "processing" ? "This post is being sent right now." : "Already posted.", 409);

  if (b.data.text) {
    const { hook, body } = splitPlain(b.data.text);
    await db.update(drafts).set({ hook, body, finalText: b.data.text }).where(and(eq(drafts.id, row.draftId), eq(drafts.userId, u.id)));
  }
  if (b.data.when || b.data.retry) {
    const at = b.data.when ? await resolveWhen(u, b.data.when) : null;
    if (at instanceof NextResponse) return at;
    if (b.data.retry) {
      const li = await linkedinStatus(u.id);
      if (!li.connected || li.expired) return err("Reconnect LinkedIn first.", 409, { reconnect: true });
    }
    // Only flip rows that are still pending/failed, so a row the worker just claimed is never touched.
    await db.update(sp).set({
      status: "pending", nextAttemptAt: null, lastError: b.data.retry ? null : row.lastError,
      ...(at ? { scheduledAt: at } : { scheduledAt: new Date() }),
      ...(row.status === "failed" ? { attempts: 0 } : {}),
    }).where(and(eq(sp.id, row.id), eq(sp.userId, u.id), inArray(sp.status, ["pending", "failed"])));
    await db.update(drafts).set({ status: "scheduled" }).where(eq(drafts.id, row.draftId));
    if (b.data.when?.type === "now" || b.data.retry) {
      const r = await runOne(row.id);
      if (r && r.result !== "posted") return err(r.row.lastError || "Post failed", 502, { reconnect: !!r.row.lastError?.includes("Reconnect LinkedIn") });
    }
  }
  return NextResponse.json({ ok: true });
}

// Cancel: removes it from the queue; the draft stays (status back to approved).
export async function DELETE(req: NextRequest) {
  const u = await gate();
  if (!u) return err("Unauthorized", 401);
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return err("Missing id");
  const row = (await db.select().from(sp).where(and(eq(sp.id, id), eq(sp.userId, u.id))).limit(1))[0];
  if (!row) return err("Not found.", 404);
  const res = await db.delete(sp).where(and(eq(sp.id, id), eq(sp.userId, u.id), inArray(sp.status, ["pending", "failed"])));
  if (!(res[0] as { affectedRows?: number }).affectedRows) return err("This post is being sent or was already posted.", 409);
  await db.update(drafts).set({ status: "approved" }).where(and(eq(drafts.id, row.draftId), eq(drafts.userId, u.id)));
  return NextResponse.json({ ok: true });
}
