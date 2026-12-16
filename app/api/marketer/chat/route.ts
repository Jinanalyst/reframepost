import { NextResponse } from "next/server";
import { z } from "zod";
import { body, fail, route, tzOf } from "@/lib/marketer/http";
import { chat, clearChat } from "@/lib/marketer/server";

export const maxDuration = 120;
const Msg = z.object({ message: z.string().trim().min(2).max(2000) });

export const POST = route(async (u, req) => {
  const b = Msg.safeParse(await body(req));
  if (!b.success) return fail("Write a message (up to 2,000 characters).");
  return NextResponse.json(await chat(u.id, tzOf(u), b.data.message));
}, { ai: true });

export const DELETE = route(async (u) => {
  await clearChat(u.id);
  return NextResponse.json({ ok: true });
});
