import { eq } from "drizzle-orm";
import Reframer from "@/components/Reframer";
import { requirePaidUser } from "@/lib/session";
import { db, schema } from "@/lib/db";
import { fmtDay, fmtTime } from "@/lib/slots";
import { nextFreeSlot } from "@/lib/publish";
import { linkedinStatus } from "@/lib/linkedin";
import { getCount } from "@/lib/usage";
import { MANUAL_SYNCS_PER_DAY, topTweets } from "@/lib/x";

export const metadata = { title: "Reframe — dashboard" };
const ERRORS: Record<string, string> = { x: "Couldn't connect X. Try again.", x_config: "X isn't configured yet (X_CLIENT_ID missing)." };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const u = await requirePaidUser();
  const sp = await searchParams;
  const tz = u.timezone || "UTC";
  const [x, li, n] = await Promise.all([
    db.select().from(schema.xAccounts).where(eq(schema.xAccounts.userId, u.id)).limit(1).then((r) => r[0]),
    linkedinStatus(u.id),
    nextFreeSlot(u.id, u.slots, tz),
  ]);
  const top = x ? await topTweets(u.id) : [];
  const syncsUsed = x ? await getCount(`xsync:${u.id}`) : 0;
  return (
    <>
      <h1 className="text-4xl">Ready to reframe</h1>
      <p className="mt-2 text-lg text-muted">{x ? "Pick one of your top tweets, or paste any tweet." : "Paste a tweet that did well and pick a LinkedIn version."}</p>
      {sp.error && ERRORS[sp.error] && <p role="alert" className="mt-4 text-sm text-red-700">{ERRORS[sp.error]}</p>}
      <Reframer
        tz={tz}
        nextSlot={n ? `${fmtDay(n, tz)} ${fmtTime(n, tz)}` : null}
        linkedin={{ connected: li.connected, expired: li.expired }}
        x={x ? {
          username: x.username, error: x.lastError,
          lastSynced: x.lastSyncedAt ? `${fmtDay(x.lastSyncedAt, tz)} ${fmtTime(x.lastSyncedAt, tz)}` : null,
          syncsLeft: Math.max(0, MANUAL_SYNCS_PER_DAY - syncsUsed),
        } : null}
        top={top.map((t) => ({
          id: t.id, text: t.text, why: t.why, date: fmtDay(t.createdAt, tz),
          m: { likes: t.likeCount, retweets: t.retweetCount, replies: t.replyCount, quotes: t.quoteCount, bookmarks: t.bookmarkCount, impressions: t.impressionCount },
        }))}
      />
    </>
  );
}
