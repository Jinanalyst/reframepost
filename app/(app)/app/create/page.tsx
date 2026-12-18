import { and, eq } from "drizzle-orm";
import Reframer from "@/components/Reframer";
import { hasAccess, requireUser } from "@/lib/session";
import Demo from "@/components/Demo";
import { db, schema } from "@/lib/db";
import { fmtDay, fmtTime } from "@/lib/slots";
import { nextFreeSlot, utcToLocal } from "@/lib/publish";
import { linkedinStatus } from "@/lib/linkedin";
import { getCount } from "@/lib/usage";
import { MANUAL_SYNCS_PER_DAY, getTweet, recentTweets, stripLinks, topTweets } from "@/lib/x";
import { canUseAutopilot } from "@/lib/autopilot/core";
import { profileOf, savedDestinations } from "@/lib/growth-db";
import { objectiveFor, objectives, type Objective } from "@/lib/growth";
import { getProfile } from "@/lib/voice-dna/server";
import { describeVoice } from "@/lib/voice-dna/describe";

export const metadata = { title: "Create — Reframe" };
const ERRORS: Record<string, string> = { x: "Couldn't connect X. Try again.", x_config: "X isn't configured yet (X_CLIENT_ID missing)." };

const ymd = (d: Date, tz: string) => utcToLocal(d, tz).slice(0, 10);
/** "today 8:44 PM", "yesterday 9:02 AM", else "Mon, Dec 7 8:44 PM". */
function relDay(d: Date, tz: string) {
  const now = new Date();
  const day = ymd(d, tz) === ymd(now, tz) ? "today" : ymd(d, tz) === ymd(new Date(now.getTime() - 864e5), tz) ? "yesterday" : fmtDay(d, tz);
  return `${day} ${fmtTime(d, tz)}`;
}
const weekday = (d: Date, tz: string) => new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(d);
const shortDate = (d: Date, tz: string) => new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric" }).format(d);

export default async function Create({ searchParams }: { searchParams: Promise<{ error?: string; autopilot?: string; idea?: string; objective?: string; tweet?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  if (!hasAccess(u)) return <Demo />; // free plan: the limited demo, as before
  const tz = u.timezone || "UTC";
  const [x, li, n, bp, dna, destinations] = await Promise.all([
    db.select().from(schema.xAccounts).where(eq(schema.xAccounts.userId, u.id)).limit(1).then((r) => r[0]),
    linkedinStatus(u.id),
    nextFreeSlot(u.id, u.slots, tz),
    profileOf(u.id).then((r) => r?.profile).catch(() => undefined),
    getProfile(u.id).catch(() => undefined),
    savedDestinations(u.id),
  ]);
  const [top, recent] = x ? await Promise.all([topTweets(u.id), recentTweets(u.id)]) : [[], []];
  // "Send to LinkedIn" from X Autopilot (admin only): open that X post in the Paste tab.
  const fromAutopilot = sp.autopilot && canUseAutopilot(u) ? (await db.select({ text: schema.autopilotPosts.text }).from(schema.autopilotPosts)
    .where(and(eq(schema.autopilotPosts.id, sp.autopilot), eq(schema.autopilotPosts.userId, u.id))).limit(1))[0]?.text : undefined;
  // "Write the LinkedIn version" on Today: open that tweet and reframe it right away.
  const fromToday = x && sp.tweet && /^\d{1,32}$/.test(sp.tweet) ? await getTweet(u.id, sp.tweet) : undefined;
  const syncsUsed = x ? await getCount(`xsync:${u.id}`) : 0;
  // Within the coming week the weekday is unambiguous ("Tue 8:30 AM"); further out, add the date.
  const nextSlot = n ? `${n.getTime() - Date.now() < 6 * 864e5 ? weekday(n, tz) : fmtDay(n, tz)} ${fmtTime(n, tz)}` : null;
  const toCard = (t: Awaited<ReturnType<typeof recentTweets>>[number]) => ({
    id: t.id, text: t.text, why: t.why, date: shortDate(t.createdAt, tz), photos: t.media ?? [],
    m: { likes: t.likeCount, retweets: t.retweetCount, replies: t.replyCount, quotes: t.quoteCount, bookmarks: t.bookmarkCount, impressions: t.impressionCount },
  });
  return (
    <>
      <h1 className="text-[34px] leading-tight">Create</h1>
      <p className="mt-1.5 text-base text-muted">Turn a post that already worked on X into a LinkedIn post that sounds like you and moves readers toward your offer.</p>
      <ol className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
        <li><b className="text-ink">1.</b> Pick an X post</li>
        <li><b className="text-ink">2.</b> Choose what it should do</li>
        <li><b className="text-ink">3.</b> Edit, then post or schedule</li>
      </ol>
      {sp.error && ERRORS[sp.error] && <p role="alert" className="mt-4 text-sm text-red-700">{ERRORS[sp.error]}</p>}
      <Reframer voice={dna ? describeVoice(dna.profile).headline : null}
        initialTweet={fromToday ? toCard({ ...fromToday, text: stripLinks(fromToday.text), why: "" }) : undefined}
        tz={tz}
        nextSlot={nextSlot}
        nextSlotLocal={n ? utcToLocal(n, tz) : null}
        linkedin={{ connected: li.connected, expired: li.expired, name: li.name }}
        x={x ? {
          username: x.username, error: x.lastError,
          lastSynced: x.lastSyncedAt ? relDay(x.lastSyncedAt, tz) : null,
          syncsLeft: Math.max(0, MANUAL_SYNCS_PER_DAY - syncsUsed),
        } : null}
        top={top.map(toCard)}
        recent={recent.map(toCard)}
        initialPaste={fromAutopilot ?? sp.idea?.slice(0, 1500)}
        initialObjective={(objectives as readonly string[]).includes(sp.objective ?? "") ? sp.objective as Objective : undefined}
        business={bp ? { destinations, fromGoal: objectiveFor(bp), website: bp["Website URL"] ?? "" } : null}
      />
    </>
  );
}
