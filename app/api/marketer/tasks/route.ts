import { hasAccess } from "@/lib/session";
import { NextResponse } from "next/server";
import { z } from "zod";
import { body, fail, route, tzOf } from "@/lib/marketer/http";
import { addTask, ensureToday, regenerateToday, setTaskStatus } from "@/lib/marketer/server";
import { toTask } from "@/lib/marketer/core";
import { aiConfigured } from "@/lib/ai/provider";

export const maxDuration = 120;

// {op: "today"} generates today's tasks once (repeat calls return the same ones); {op: "add", task} adds one from chat.
const Post = z.discriminatedUnion("op", [
  z.object({ op: z.literal("today") }),
  z.object({ op: z.literal("regenerate") }),
  z.object({ op: z.literal("add"), task: z.record(z.string(), z.unknown()), source: z.enum(["chat", "manual"]).default("chat") }),
]);
export const POST = route(async (u, req) => {
  const b = Post.safeParse(await body(req));
  if (!b.success) return fail("Invalid request.");
  if (b.data.op === "today" || b.data.op === "regenerate") {
    if (!aiConfigured()) return fail("AI is not configured on this server.", 503);
    return NextResponse.json(await (b.data.op === "today" ? ensureToday : regenerateToday)(u.id, tzOf(u)));
  }
  const task = toTask(b.data.task);
  if (!task) return fail("That task has no title.");
  return NextResponse.json({ tasks: await addTask(u.id, tzOf(u), task, b.data.source) });
});

const Patch = z.object({ id: z.string().max(36), status: z.enum(["todo", "done", "skipped"]) });
export const PATCH = route(async (u, req) => {
  const b = Patch.safeParse(await body(req));
  if (!b.success) return fail("Invalid request.");
  await setTaskStatus(u.id, b.data.id, b.data.status, !hasAccess(u));
  return NextResponse.json({ ok: true });
}, { signedIn: true });
