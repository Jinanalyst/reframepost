import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { links, attachLinks } from "@/lib/growth-db";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentUser, hasAccess } from "@/lib/session";
import { FORMATS, splitPlain } from "@/lib/ai/rewrite";
import { isImageFailure, linkedinStatus } from "@/lib/linkedin";
import { localToUtc, nextFreeSlot, runOne, utcToLocal } from "@/lib/publish";
import { getTweet } from "@/lib/x";
import { ImageInputError, MAX_ALT, MAX_IMAGES } from "@/lib/image-check";
import { deleteImages, prepareImages, saveImages, type PreparedImage } from "@/lib/images";
import { CalendarError, cancel } from "@/lib/calendar/server";
import { maybeLearn, recordEdit } from "@/lib/voice-dna/server";

export const maxDuration = 60; // Post now uploads up to 4 images before creating the post

const { scheduledPosts: sp, drafts } = schema;
const When = z.discriminatedUnion("type", [
  z.object({ type: z.literal("now") }),
  z.object({ type: z.literal("next") }),
  z.object({ type: z.literal("at"), local: z.string() }), // "YYYY-MM-DDTHH:MM" in the user's timezone
]);
const Text = z.string().trim().min(1).max(3000);
type U = NonNullable<Awaited<ReturnType<typeof currentUser>>>;
const err = (error: string, status = 400, extra: object = {}) => NextResponse.json({ error, ...extra }, { status });
/** Error from a post attempt: tells the UI whether to offer Reconnect, or Retry / Post without image. */
const postErr = (msg: string, extra: object = {}) =>
  err(msg, 502, { ...extra, reconnect: msg.includes("Reconnect LinkedIn"), imageFailed: isImageFailure(msg) });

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

// Approve a version and schedule it (or post it now). JSON, or multipart with a "payload" JSON field plus image files.
const Alt = z.string().max(MAX_ALT).optional();
const ImageRef = z.discriminatedUnion("source", [
  z.object({ source: z.literal("upload"), file: z.number().int().min(0).max(MAX_IMAGES - 1), alt: Alt }),
  z.object({ source: z.literal("x"), key: z.string().regex(/^[\w-]{1,64}$/), alt: Alt }),
]);
const Create = z.object({
  sourceText: z.string().max(4000),
  tweetId: z.string().regex(/^\d{1,32}$/).optional(),
  format: z.enum(FORMATS),
  text: Text,
  when: When,
  images: z.array(ImageRef).max(MAX_IMAGES).default([]),
  // Sent only by the "Approve & schedule" / "Approve & post now" buttons. Nothing is queued without it.
  approve: z.literal(true),
  // The AI-generated text before the user's own edits (Voice DNA learns from the difference). Never posted.
  generated: z.string().max(4000).optional(),
});

async function readCreate(req: NextRequest): Promise<{ data: unknown; files: File[] } | null> {
  if (!req.headers.get("content-type")?.includes("multipart/form-data")) return { data: await req.json().catch(() => null), files: [] };
  const form = await req.formData().catch(() => null);
  if (!form) return null;
  const files = form.getAll("files").filter((f): f is File => typeof f !== "string");
  if (files.length > MAX_IMAGES) return null;
  try { return { data: JSON.parse(String(form.get("payload") ?? "")), files }; } catch { return null; }
}

export async function POST(req: NextRequest) {
  const u = await gate();
  if (!u) return err("Unauthorized", 401);
  const raw = await readCreate(req);
  const b = Create.safeParse(raw?.data);
  if (raw && !b.success && (raw.data as { approve?: unknown } | null)?.approve !== true) return err("Approve the post to schedule it.", 409, { needsApproval: true });
  if (!raw || !b.success) return err(`Invalid post (max 3,000 characters, ${MAX_IMAGES} images).`);
  const at = await resolveWhen(u, b.data.when);
  if (at instanceof NextResponse) return at;
  if (b.data.tweetId && !(await getTweet(u.id, b.data.tweetId))) return err("Tweet not found.", 404);

  let images: PreparedImage[];
  try { images = await prepareImages(u.id, b.data.tweetId, b.data.images, raw.files); }
  catch (e) {
    if (e instanceof ImageInputError) return err(e.message, 422);
    console.error("image prepare failed", e);
    return err("Couldn't read the images. Try again.", 502);
  }

  const { hook, body } = splitPlain(b.data.text);
  const draftId = randomUUID(), id = randomUUID();
  // Draft, its image files and the queue row land together or not at all.
  await db.transaction(async (tx) => {
    await tx.insert(drafts).values({
      id: draftId, userId: u.id, tweetId: b.data.tweetId ?? null, format: b.data.format, hook, body,
      status: "scheduled", approvedAt: new Date(), sourceText: b.data.sourceText, finalText: b.data.text,
    });
    await attachLinks(tx,u.id,draftId,b.data.text);
    await saveImages(tx, draftId, u.id, images);
    await tx.insert(sp).values({ id, draftId, userId: u.id, scheduledAt: at });
  });
  // Learn from edits: store what the user changed and, every 5 edits, update their Voice DNA. Runs after the response.
  const generated = b.data.generated;
  if (generated) after(async () => {
    try {
      if (await recordEdit(u.id, { draftId, format: b.data.format, generated, final: b.data.text })) await maybeLearn(u.id);
    } catch (e) { console.error("voice learning failed", e instanceof Error ? e.message : e); }
  });

  if (b.data.when.type !== "now") return NextResponse.json({ ok: true, id, scheduledAt: at.toISOString(), images: images.length });
  const r = await runOne(id);
  if (r?.result === "posted") return NextResponse.json({ ok: true, id, posted: true, urn: r.row.linkedinPostUrn, images: images.length });
  const msg = r?.row.lastError || "Post failed";
  return postErr(r?.result === "retry" ? `${msg} We'll retry automatically.` : msg, { id });
}

// Approve, edit, reschedule, or retry. Rules:
// - Any change to what would be posted (text, dropping images) sends the post back to draft and clears its approval.
// - Only `approve: true` (the "Approve & schedule" click) puts a draft back in the queue.
// - dropImages + retry is the "Post without image" click on a failed post: an explicit OK for the image-less version.
const EDITABLE = ["draft", "pending", "failed"];
const Patch = z.object({
  id: z.string(), text: Text.optional(), when: When.optional(), retry: z.boolean().optional(), dropImages: z.boolean().optional(),
  approve: z.literal(true).optional(),
});
class Gone extends Error {}
const affected = (r: unknown) => ((r as [{ affectedRows?: number }])[0]?.affectedRows ?? 0);

export async function PATCH(req: NextRequest) {
  const u = await gate();
  if (!u) return err("Unauthorized", 401);
  const b = Patch.safeParse(await req.json().catch(() => null));
  if (!b.success) return err("Invalid request.");
  const row = (await db.select().from(sp).where(and(eq(sp.id, b.data.id), eq(sp.userId, u.id))).limit(1))[0];
  if (!row) return err("Not found.", 404);
  const busyErr = () => err(row.status === "processing" ? "This post is being sent right now." : row.status === "cancelled" ? "This post was cancelled. Schedule it again from the Calendar." : "Already posted.", 409);
  if (!EDITABLE.includes(row.status)) return busyErr();
  const { text, retry, dropImages } = b.data;
  const approve = !!b.data.approve || (!!retry && !!dropImages);
  const mine = and(eq(sp.id, row.id), eq(sp.userId, u.id), inArray(sp.status, EDITABLE));
  const myDraft = and(eq(drafts.id, row.draftId), eq(drafts.userId, u.id));
  let status = row.status;

  if (text || dropImages) {
    // Flip the queue row first: it locks the row, so the worker can't claim it halfway through the edit.
    try {
      await db.transaction(async (tx) => {
        if (!affected(await tx.update(sp).set({ status: "draft", nextAttemptAt: null }).where(mine))) throw new Gone();
        if(text){
          await tx.update(links).set({draftId:null}).where(and(eq(links.userId,u.id),eq(links.draftId,row.draftId)));
          await attachLinks(tx,u.id,row.draftId,text);
        }
        await tx.update(drafts).set({ status: "draft", approvedAt: null, ...(text ? { ...splitPlain(text), finalText: text } : {}) }).where(myDraft);
      });
    } catch (e) { if (e instanceof Gone) return busyErr(); throw e; }
    if (dropImages) await deleteImages(row.draftId, u.id);
    status = "draft";
  }

  if (!approve && !b.data.when && !retry) return NextResponse.json({ ok: true, status });
  if (status === "draft" && !approve)
    return err("This post is a draft. Approve it to schedule it.", 409, { needsApproval: true });

  // Approving without a new time keeps the old one if it's still ahead, else takes the next free slot.
  const when = b.data.when ?? (approve && !retry
    ? (row.scheduledAt.getTime() > Date.now() + 60e3 ? { type: "at" as const, local: utcToLocal(row.scheduledAt, u.timezone || "UTC") } : { type: "next" as const })
    : undefined);
  const at = when ? await resolveWhen(u, when) : null;
  if (at instanceof NextResponse) return at;
  if (retry) {
    const li = await linkedinStatus(u.id);
    if (!li.connected || li.expired) return err("Reconnect LinkedIn first.", 409, { reconnect: true });
  }
  const scheduledAt = at ?? new Date();
  try {
    await db.transaction(async (tx) => {
      await tx.update(drafts).set({ status: "scheduled", ...(approve ? { approvedAt: new Date() } : {}) }).where(myDraft);
      // Only rows still draft/pending/failed are touched, so a row the worker just claimed is never changed.
      if (!affected(await tx.update(sp).set({
        status: "pending", nextAttemptAt: null, scheduledAt, lastError: retry || approve ? null : row.lastError,
        ...(status !== "pending" ? { attempts: 0 } : {}),
      }).where(mine))) throw new Gone();
    });
  } catch (e) { if (e instanceof Gone) return busyErr(); throw e; }

  if (when?.type === "now" || retry) {
    const r = await runOne(row.id);
    if (r && r.result !== "posted") return postErr(r.row.lastError || "Post failed", { id: row.id });
    if (r) return NextResponse.json({ ok: true, posted: true });
  }
  return NextResponse.json({ ok: true, status: "pending", scheduledAt: scheduledAt.toISOString() });
}

// Cancel / Remove: takes it out of the queue; the draft row stays, unapproved.
export async function DELETE(req: NextRequest) {
  const u = await gate();
  if (!u) return err("Unauthorized", 401);
  const id = req.nextUrl.searchParams.get("id");
  if (!id) return err("Missing id");
  // Same as the calendar's Cancel: the row is kept as "cancelled" (it shows on the calendar), approval and image files go.
  try { await cancel(u.id, id); }
  catch (e) { if (e instanceof CalendarError) return err(e.message, e.status); throw e; }
  return NextResponse.json({ ok: true });
}
