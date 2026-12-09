import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db, schema } from "@/lib/db";
import { sendMail } from "@/lib/mail";

// Standard Webhooks verification (Polar). Key = secret's UTF-8 bytes.
function verify(body: string, h: Headers) {
  const secret = process.env.POLAR_WEBHOOK_SECRET;
  const id = h.get("webhook-id"), ts = h.get("webhook-timestamp"), sig = h.get("webhook-signature");
  if (!secret || !id || !ts || !sig) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const expected = createHmac("sha256", Buffer.from(secret, "utf8")).update(`${id}.${ts}.${body}`).digest();
  return sig.split(" ").some((s) => {
    const [, v] = s.split(",");
    const got = Buffer.from(v ?? "", "base64");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

export async function POST(req: NextRequest) {
  const body = await req.text();
  if (!verify(body, req.headers)) return NextResponse.json({ error: "Bad signature" }, { status: 401 });
  const eventId = req.headers.get("webhook-id")!;
  try { await db.insert(schema.webhookEvents).values({ id: eventId }); }
  catch { return NextResponse.json({ ok: true, duplicate: true }); } // idempotent

  const evt = JSON.parse(body);
  const email: string | undefined = evt.data?.customer?.email?.toLowerCase() ?? evt.data?.user?.email?.toLowerCase();
  if (!email) return NextResponse.json({ ok: true });

  if (evt.type === "order.paid") {
    const existing = (await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1))[0];
    if (existing) await db.update(schema.users).set({ plan: "lifetime", paidAt: new Date(), polarOrderId: evt.data.id }).where(eq(schema.users.id, existing.id));
    else await db.insert(schema.users).values({ id: randomUUID(), email, plan: "lifetime", paidAt: new Date(), polarOrderId: evt.data.id });
    await sendMail(email, "Welcome to Reframe — you're in for life",
      `Thanks for buying Reframe Lifetime.\n\nSign in with this email to get started: ${process.env.NEXT_PUBLIC_SITE_URL}/onboarding\n\nNot happy? Reply within 30 days for a full refund.`);
  } else if (evt.type === "order.refunded") {
    await db.update(schema.users).set({ plan: null }).where(eq(schema.users.email, email));
  }
  return NextResponse.json({ ok: true });
}
