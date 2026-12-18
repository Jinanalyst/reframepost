import Link from "next/link";
import { and, eq, gte } from "drizzle-orm";
import { hasAccess, requireUser } from "@/lib/session";
import { db, schema } from "@/lib/db";
import { profileOf } from "@/lib/growth-db";
import { linkedinStatus } from "@/lib/linkedin";
import { utcToLocal } from "@/lib/publish";
import { topTweets } from "@/lib/x";
import { explainYesterday } from "@/lib/today";
import Strategy from "@/components/growth/Strategy";

export const metadata = { title: "Today — Reframe" };
export const maxDuration = 90;

type Counts = { likeCount: number; retweetCount: number; replyCount: number; quoteCount: number; bookmarkCount: number; impressionCount: number };
const reactions = (t: Counts) => t.likeCount + t.retweetCount + t.replyCount + t.quoteCount + t.bookmarkCount;
const num = (v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v));
const metrics = (t: Counts) => `${num(t.impressionCount)} views · ${num(reactions(t))} reactions`;

export default async function Today() {
  const u = await requireUser();
  const paid = hasAccess(u);
  const tz = u.timezone || "UTC";
  const day = (d: Date) => utcToLocal(d, tz).slice(0, 10);
  const since = new Date(Date.now() - 17 * 864e5);

  const [row, xCount, li] = await Promise.all([
    profileOf(u.id),
    paid ? db.$count(schema.xAccounts, eq(schema.xAccounts.userId, u.id)) : 0,
    paid ? linkedinStatus(u.id) : null,
  ]);
  const p = row?.profile;
  const needsAccounts = paid && (!xCount || !li?.connected);

  const [picks, tweets, posted, facts, links] = paid ? await Promise.all([
    xCount ? topTweets(u.id, 3) : [],
    db.select().from(schema.tweets).where(and(eq(schema.tweets.userId, u.id), gte(schema.tweets.createdAt, since))),
    db.select({ at: schema.scheduledPosts.postedAt }).from(schema.scheduledPosts)
      .where(and(eq(schema.scheduledPosts.userId, u.id), eq(schema.scheduledPosts.status, "posted"), gte(schema.scheduledPosts.postedAt, since))),
    db.select().from(schema.growthEvents).where(and(eq(schema.growthEvents.userId, u.id), gte(schema.growthEvents.at, since))),
    db.$count(schema.growthLinks, eq(schema.growthLinks.userId, u.id)),
  ]) : [[], [], [], [], 0];

  const today = day(new Date());
  const y = explainYesterday({
    today,
    tweets: tweets.map((t) => ({ day: day(t.createdAt), text: t.text, impressions: t.impressionCount, engagements: reactions(t) })),
    linkedinPosted: posted.filter((r) => r.at && day(r.at) === day(new Date(Date.now() - 864e5))).length,
    facts: facts.map((f) => ({ day: day(f.at), kind: f.kind, amount: f.amount, value: f.value })),
    tracking: links > 0,
  });
  const [pick, ...more] = picks;
  const goal = p?.["Main Business Goal"]?.trim();

  return (
    <div className="grid min-w-0 grid-cols-1 content-start gap-8 pb-12 [overflow-wrap:anywhere]">
      <div>
        <h1 className="text-[34px] leading-tight">Today</h1>
        <p className="mt-1.5 text-base text-muted">What to post today, and how yesterday went.</p>
      </div>

      {needsAccounts && <ConnectCard x={!!xCount} linkedin={!!li?.connected} />}

      <section aria-labelledby="today-post" className="grid gap-3">
        <h2 id="today-post" className="text-xl">Post this today</h2>
        {pick ? (
          <>
            <article className="rounded-3xl bg-ink p-6 text-white sm:p-7">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-200">
                <span>Your best X post not yet on LinkedIn</span>
                {pick.why && <span className="rounded-full bg-white/10 px-2.5 py-0.5 normal-case tracking-normal text-white">{pick.why}</span>}
              </div>
              <p className="mt-3 line-clamp-6 whitespace-pre-line text-lg leading-relaxed">{pick.text}</p>
              <p className="mt-3 text-sm text-white/70">On X: {metrics(pick)}</p>
              <p className="mt-4 text-sm text-white/80">
                It already worked on X. Reframe rewrites it for LinkedIn in your voice{goal ? <> and points it to your goal: <b>{goal}</b></> : null}.
              </p>
              <Link className="btn btn-blue mt-5" href={`/app/create?tweet=${pick.id}`}>Write the LinkedIn version →</Link>
            </article>
            {more.length > 0 && (
              <div className="grid gap-3 md:grid-cols-2">
                {more.map((t) => (
                  <article key={t.id} className="card flex flex-col gap-2 p-5">
                    <div className="eyebrow">Or this one{t.why ? ` · ${t.why}` : ""}</div>
                    <p className="line-clamp-3 whitespace-pre-line text-sm">{t.text}</p>
                    <p className="text-xs text-muted">On X: {metrics(t)}</p>
                    <Link className="mt-auto self-start text-sm font-semibold text-brand" href={`/app/create?tweet=${t.id}`}>Write this one →</Link>
                  </article>
                ))}
              </div>
            )}
            {!p && (
              <p className="text-sm text-muted">Want these posts to bring in customers? <Link className="font-semibold text-brand" href="/app/settings?tab=profile">Add your business</Link> and every post will point to your offer.</p>
            )}
          </>
        ) : p ? (
          <Strategy id={u.id} p={p} paid={paid} next={false} performance={null} lesson={null} />
        ) : (
          <div className="card flex flex-wrap items-center justify-between gap-4 p-6">
            <p className="max-w-xl text-sm text-muted">{paid
              ? "Connect X and Reframe will pick your best post to bring to LinkedIn. Or tell it about your business and it will suggest posts that lead to sales."
              : "Tell Reframe about your business and it will suggest posts that lead to sales."}</p>
            <Link className="btn btn-blue" href="/app/settings?tab=profile">Set up Business Profile →</Link>
          </div>
        )}
      </section>

      {paid && (
        <section aria-labelledby="today-yesterday" className="grid gap-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="today-yesterday" className="text-xl">Yesterday</h2>
            <Link className="text-sm font-semibold text-brand" href="/app/results">All results →</Link>
          </div>
          <div className="card grid gap-5 p-6">
            <div className={`grid grid-cols-2 gap-3 ${y.business ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
              <Stat label="X views" value={y.x.impressions} />
              <Stat label="X reactions" value={y.x.engagements} />
              <Stat label="LinkedIn posts" value={y.linkedin} />
              {y.business && <Stat label="Clicks · sales" value={`${y.business.clicks} · ${y.business.purchases}`} />}
            </div>
            <ul className="grid gap-1.5 text-[15px] leading-relaxed">
              {y.lines.map((l) => <li key={l}>{l}</li>)}
            </ul>
            <p className="text-xs text-muted">X numbers are from the last sync. Posts keep collecting views for a day or two.</p>
          </div>
        </section>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-2xl bg-black/[0.03] p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{typeof value === "number" ? value.toLocaleString("en-US") : value}</div>
    </div>
  );
}

function ConnectCard({ x, linkedin }: { x: boolean; linkedin: boolean }) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-brand bg-[#F2F7FD] p-6">
      <div>
        <h2 className="text-xl">Connect X &amp; LinkedIn</h2>
        <p className="mt-1 text-sm text-muted">
          {!x && !linkedin ? "Connect X so Reframe can find your best posts, and LinkedIn so it can publish for you."
            : !x ? "Connect X so Reframe can find your best posts." : "Connect LinkedIn so Reframe can publish for you."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {!x && <a className="btn btn-dark" href="/api/x/connect">Connect X</a>}
        {!linkedin && <a className="btn btn-blue" href="/api/linkedin/connect">Connect LinkedIn</a>}
      </div>
    </section>
  );
}
