import { NextResponse } from "next/server";
import { z } from "zod";
import { body, fail, route, tzOf } from "@/lib/marketer/http";
import { approveAndSchedule, approveContent, deleteContent, draftContent, saveContent, scheduleContent, updateContent } from "@/lib/marketer/server";
import { CONTENT_KINDS, channelName } from "@/lib/marketer/core";
import { aiConfigured } from "@/lib/ai/provider";

export const maxDuration = 120;
const Kind = z.enum(CONTENT_KINDS);
const Channel = z.string().trim().min(1).max(40).transform(channelName);
const Text = z.string().trim().min(1).max(5000);
const Title = z.string().trim().max(200);
const When = z.discriminatedUnion("type", [z.object({ type: z.literal("next") }), z.object({ type: z.literal("at"), local: z.string().max(20) })]);

// generate: returns a draft, saves nothing. save: adds it to Content Studio as a draft.
// approve / unapprove: only the user's own clicks. schedule: an approved LinkedIn post → the Queue (publishing calendar).
const Post = z.discriminatedUnion("op", [
  z.object({ op: z.literal("generate"), kind: Kind, channel: Channel, brief: z.string().trim().min(3).max(2000), source: z.string().trim().max(4000).optional() }),
  z.object({ op: z.literal("save"), kind: Kind, channel: Channel, title: Title, text: Text, taskId: z.string().max(36).nullish(),
    source: z.enum(["task", "chat", "studio"]).default("studio"), sourceNote: z.string().max(4000).nullish() }),
  // approve and approve_schedule need the "I checked names, claims and context" box ticked.
  z.object({ op: z.literal("approve"), id: z.string().max(36), checked: z.literal(true) }),
  z.object({ op: z.literal("approve_schedule"), id: z.string().max(36), text: Text, checked: z.literal(true), when: When }),
  z.object({ op: z.literal("unapprove"), id: z.string().max(36) }),
  z.object({ op: z.literal("schedule"), id: z.string().max(36), when: When }),
]);

export const POST = route(async (u, req) => {
  const b = Post.safeParse(await body(req));
  if (!b.success) return fail("Invalid request. To approve, tick \"I checked names, claims and context\" first.");
  const d = b.data;
  switch (d.op) {
    case "generate":
      if (!aiConfigured()) return fail("AI is not configured on this server.", 503);
      return NextResponse.json(await draftContent(u.id, tzOf(u), d));
    case "save":
      return NextResponse.json({ id: await saveContent(u.id, d) });
    case "approve":
    case "unapprove":
      await approveContent(u.id, d.id, d.op === "approve");
      return NextResponse.json({ ok: true });
    case "approve_schedule": {
      const r = await approveAndSchedule(u.id, tzOf(u), u.slots, d.id, d.text, d.when);
      return NextResponse.json({ ok: true, scheduledAt: r.scheduledAt.toISOString() });
    }
    case "schedule": {
      const r = await scheduleContent(u.id, tzOf(u), u.slots, d.id, d.when);
      return NextResponse.json({ ok: true, scheduledAt: r.scheduledAt.toISOString() });
    }
  }
});

const Patch = z.object({ id: z.string().max(36), title: Title.optional(), text: Text.optional() });
export const PATCH = route(async (u, req) => {
  const b = Patch.safeParse(await body(req));
  if (!b.success) return fail("Invalid request.");
  await updateContent(u.id, b.data.id, { title: b.data.title, text: b.data.text });
  return NextResponse.json({ ok: true });
});

export const DELETE = route(async (u, req) => {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail("Missing id.");
  await deleteContent(u.id, id);
  return NextResponse.json({ ok: true });
});
