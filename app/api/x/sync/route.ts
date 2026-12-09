import { NextResponse } from "next/server";
import { currentUser, hasAccess } from "@/lib/session";
import { consume, getCount } from "@/lib/usage";
import { MANUAL_SYNCS_PER_DAY, syncX, XError } from "@/lib/x";

export const maxDuration = 60;

// Manual "Sync now": max 3/day per user, because X reads are paid per post.
export async function POST() {
  const u = await currentUser();
  if (!u || !hasAccess(u)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const key = `xsync:${u.id}`;
  if (!(await consume(key, MANUAL_SYNCS_PER_DAY)))
    return NextResponse.json({ error: `You've used all ${MANUAL_SYNCS_PER_DAY} manual syncs today. We also sync automatically once a day.`, left: 0 }, { status: 429 });
  try {
    const { fetched } = await syncX(u.id);
    return NextResponse.json({ ok: true, fetched, left: Math.max(0, MANUAL_SYNCS_PER_DAY - (await getCount(key))) });
  } catch (e) {
    const disconnected = e instanceof XError && e.disconnected;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Sync failed", disconnected }, { status: 502 });
  }
}
