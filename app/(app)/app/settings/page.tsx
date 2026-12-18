import Link from "next/link";
import { eq } from "drizzle-orm";
import { hasAccess, isAdmin, requireUser, type User } from "@/lib/session";
import { db, schema } from "@/lib/db";
import { profileOf } from "@/lib/growth-db";
import { linkedinStatus } from "@/lib/linkedin";
import { linkedinError } from "@/lib/linkedin-errors";
import { growthReport } from "@/lib/growth-report";
import { getHistory, getProfile, pendingEdits } from "@/lib/voice-dna/server";
import ProfileSteps from "@/components/growth/ProfileSteps";
import LinkEditor from "@/components/growth/LinkEditor";
import { unpackDestination } from "@/lib/growth";
import Links from "@/components/growth/Links";
import VoiceSettings from "@/components/voice/VoiceSettings";
import Toast from "@/components/Toast";

export const metadata = { title: "Settings — Reframe" };

const TABS = [["accounts", "Accounts"], ["profile", "Business Profile"], ["voice", "Voice DNA"], ["tracking", "Website tracking"], ["billing", "Billing & usage"]] as const;
type Tab = (typeof TABS)[number][0];
type Params = { q?: string; tab?: string; connected?: string; error?: string; reason?: string };

export default async function Settings({ searchParams }: { searchParams: Promise<Params> }) {
  const u = await requireUser();
  const paid = hasAccess(u);
  const sp = await searchParams;
  const tab: Tab = TABS.some(([k]) => k === sp.tab) ? (sp.tab as Tab) : "accounts";
  // The free plan keeps its Business Profile; the other tabs need lifetime access.
  const locked = !paid && tab !== "profile";

  return (
    <>
      <h1 className="text-[34px] leading-tight">Settings</h1>
      <nav aria-label="Settings" className="mt-5 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/app/settings?tab=${k}`} aria-current={tab === k ? "page" : undefined}
            className="-mb-px inline-flex h-11 shrink-0 items-center border-b-2 border-transparent px-4 text-sm font-semibold text-muted hover:text-ink aria-[current=page]:border-ink aria-[current=page]:text-ink">{l}</Link>
        ))}
      </nav>
      <div className="mt-6">
        {locked ? (
          <div className="card p-8">
            <h2 className="text-xl">Lifetime access</h2>
            <p className="mt-2 text-muted">Connecting accounts, Voice DNA, website tracking and billing come with lifetime access. Your Business Profile works on the free plan.</p>
            <Link className="btn btn-blue mt-4" href="/paywall">See lifetime access →</Link>
          </div>
        ) : (
          <>
            {tab === "accounts" && <Accounts user={u} sp={sp} />}
            {tab === "profile" && <Profile userId={u.id} />}
            {tab === "voice" && <Voice user={u} />}
            {tab === "tracking" && <Tracking query={sp.q || ""} userId={u.id} />}
            {tab === "billing" && <Billing user={u} />}
          </>
        )}
      </div>
      <Toast />
    </>
  );
}

function AccountCard({ name, detail, on, warn, href, action }: { name: string; detail: string; on: boolean; warn?: boolean; href: string; action: string }) {
  return (
    <div className="card flex flex-wrap items-center justify-between gap-4 p-6">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${on ? "bg-[#1F8A4C]" : warn ? "bg-amber-500" : "bg-[#B5B8BD]"}`} />
        <div><div className="font-semibold">{name}</div><div className="text-sm text-muted">{detail}</div></div>
      </div>
      <a className={on ? "btn" : "btn btn-blue"} href={href}>{action}</a>
    </div>
  );
}

async function Accounts({ user: u, sp }: { user: User; sp: Params }) {
  const tz = u.timezone || "UTC";
  const [x, li] = await Promise.all([
    db.select().from(schema.xAccounts).where(eq(schema.xAccounts.userId, u.id)).limit(1).then((r) => r[0]),
    linkedinStatus(u.id),
  ]);
  const exp = li.expiresAt?.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: tz });
  const xErr = sp.error === "x_config" ? "X isn't configured yet (X_CLIENT_ID missing)." : sp.error === "x" || sp.error?.startsWith("x_") ? "Couldn't connect X. Try again." : "";
  return (
    <div className="grid max-w-3xl gap-4">
      {sp.connected === "x" && <p role="status" className="text-sm text-green-800">X connected.</p>}
      {sp.connected === "linkedin" && <p role="status" className="text-sm text-green-800">LinkedIn connected.</p>}
      {xErr && <p role="alert" className="text-sm text-red-700">{xErr}</p>}
      {sp.error === "linkedin" && <p role="alert" className="text-sm text-red-700">{linkedinError(sp.reason)}</p>}
      <AccountCard name="X" on={!!x} href="/api/x/connect" action={x ? "Reconnect" : "Connect X"}
        detail={x ? `@${x.username} · read-only, used to learn your voice and pick your best posts${x.lastError ? ` · ${x.lastError}` : ""}` : "Read-only. Reframe learns your voice from your posts."} />
      <AccountCard name="LinkedIn" on={li.connected && !li.expired} warn={li.connected && (li.expired || li.expiringSoon)} href="/api/linkedin/connect"
        action={li.connected ? "Reconnect" : "Connect LinkedIn"}
        detail={!li.connected ? "Reframe publishes approved posts here." : li.expired ? "Connection expired. Scheduled posts won't go out until you reconnect." : `${li.name ?? "Connected"} · expires ${exp}`} />
      <p className="text-sm text-muted">Prefer a guided setup? <Link className="font-semibold text-brand" href="/onboarding">Run the setup steps again</Link> (voice, LinkedIn, posting slots).</p>
    </div>
  );
}

async function Profile({ userId }: { userId: string }) {
  const p = (await profileOf(userId))?.profile;
  return <ProfileSteps initial={p} />;
}

async function Voice({ user: u }: { user: User }) {
  const tz = u.timezone || "UTC";
  const [prof, history, pending, x] = await Promise.all([
    getProfile(u.id), getHistory(u.id), pendingEdits(u.id),
    db.select({ username: schema.xAccounts.username }).from(schema.xAccounts).where(eq(schema.xAccounts.userId, u.id)).limit(1).then((r) => r[0]),
  ]);
  const fmt = (d: Date) => new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(d);
  return (
    <>
      <p className="text-muted">How you write, learned from your posts. Every LinkedIn version is written with it. Edit anything that&apos;s off.</p>
      <VoiceSettings
        profile={prof?.profile ?? null}
        meta={prof ? { source: prof.source, posts: prof.postsAnalyzed, analyzedAt: fmt(prof.analyzedAt) } : null}
        history={history.map((h) => ({ id: h.id, reason: h.reason, summary: h.summary, at: fmt(h.createdAt), canRevert: !!h.beforeProfile && !h.revertedAt, reverted: !!h.revertedAt }))}
        pendingEdits={pending}
        xUsername={x?.username ?? null}
      />
    </>
  );
}

async function Tracking({ userId, query }: { userId: string; query: string }) {
  const [profile, report] = await Promise.all([profileOf(userId).then((r) => r?.profile), growthReport(userId, 90)]);
  return (
    <div className="grid gap-4">
      {profile ? <>
        <p className="text-muted">Track multiple websites and campaigns. Each link has its own clicks and conversions for the last 90 days.</p>
        <LinkEditor url={profile["Website URL"]} suggestions={[...new Set(report.data.urls.map(l => unpackDestination(l.destination).url))]} />
      </> : <p>Set up your <Link className="font-semibold text-brand" href="/app/settings?tab=profile">Business Profile</Link> to create tracking links.</p>}
      {(report.data.urls.length > 1 || query) && (
        <form className="flex flex-wrap items-center gap-2" action="/app/settings">
          <input type="hidden" name="tab" value="tracking" />
          <input name="q" type="search" className="field min-w-0 flex-1" defaultValue={query} aria-label="Search tracking links" placeholder="Search by name, website or campaign" />
          <button className="btn">Search</button>
          {query && <Link className="text-brand" href="/app/settings?tab=tracking">Clear</Link>}
        </form>
      )}
      <Links data={report.data} rows={report.rows} paid edit manage={!!profile} query={query} />
    </div>
  );
}

function Billing({ user: u }: { user: User }) {
  const date = (u.paidAt ?? u.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const portal = process.env.NEXT_PUBLIC_POLAR_PORTAL_URL;
  const lifetime = u.plan === "lifetime";
  return (
    <>
      <p className="text-lg text-muted">You paid once. There is nothing to cancel and no next charge.</p>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border-2 border-ink bg-white p-8">
        <div><div className="text-xs font-semibold uppercase tracking-wider text-muted">Your plan</div><div className="font-display text-4xl font-bold">{lifetime ? "Lifetime" : "Admin"}</div>
          <p className="mt-3 text-lg text-muted">{lifetime ? `Paid on ${date} · all future updates included` : isAdmin(u) ? "Full access via ADMIN_EMAILS · no payment needed" : ""}</p></div>
        <span className="chip bg-green-50 px-4 py-2 text-green-800">Active forever</span>
      </div>
      <div className="card mt-6 p-8">
        <h2 className="text-lg">Unlimited AI writing</h2>
        <p className="mt-2 text-muted">Rewrite, regenerate, check hooks and improve posts as often as you like. No daily AI limit.</p>
        <p className="mt-2 text-sm text-muted">Scheduled LinkedIn posts are unlimited. Manual X syncs are separate and limited to three per day.</p>
      </div>
      <h2 className="mt-8 text-lg">Receipt</h2>
      <div className="card mt-3 flex flex-wrap items-center justify-between gap-3 px-6 py-5"><div><b>Reframe Lifetime</b><div className="text-muted">{date} · one-time payment via Polar</div></div>
        {portal && <a className="btn" href={portal} target="_blank" rel="noreferrer">Download receipt</a>}</div>
      <p className="mt-4 text-muted">Not happy? Request a full refund within 30 days of purchase — <a className="font-semibold text-brand" href="mailto:support@reframepost.site?subject=Refund%20request">request refund</a>.</p>
    </>
  );
}
