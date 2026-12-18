import { notFound } from "next/navigation";
import Link from "next/link";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { currentUser, hasAccess, isAdmin, isAdminEmail } from "@/lib/session";
import { postText } from "@/lib/publish";
import { X_COST_PER_READ } from "@/lib/x";
import Logo from "@/components/Logo";
import { retryPost } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin — Reframe", robots: { index: false } };

const fmt = (d: Date | null) => (d ? d.toISOString().slice(0, 16).replace("T", " ") + " UTC" : "—");
const short = (t: string) => { const s = t.replace(/\s+/g, " ").trim(); return s.length > 90 ? s.slice(0, 90) + "…" : s; };
const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

export default async function Admin() {
  const me = await currentUser();
  if (!isAdmin(me)) notFound(); // 404 for everyone else, signed in or not

  const { users, xAccounts, linkedinAccounts, scheduledPosts: sp, drafts, apiUsage } = schema;
  const month = new Date().toISOString().slice(0, 7);
  const [allUsers, xs, lis, upcoming, posted, failed, usage] = await Promise.all([
    db.select().from(users).orderBy(desc(users.createdAt)),
    db.select({ userId: xAccounts.userId, username: xAccounts.username }).from(xAccounts),
    db.select({ userId: linkedinAccounts.userId, expiresAt: linkedinAccounts.expiresAt }).from(linkedinAccounts),
    db.select({ post: sp, draft: drafts }).from(sp).innerJoin(drafts, eq(drafts.id, sp.draftId)).where(inArray(sp.status, ["pending", "processing"])).orderBy(sp.scheduledAt).limit(100),
    db.select({ post: sp, draft: drafts }).from(sp).innerJoin(drafts, eq(drafts.id, sp.draftId)).where(eq(sp.status, "posted")).orderBy(desc(sp.postedAt)).limit(50),
    db.select({ post: sp, draft: drafts }).from(sp).innerJoin(drafts, eq(drafts.id, sp.draftId)).where(eq(sp.status, "failed")).orderBy(desc(sp.scheduledAt)).limit(100),
    db.select({ userId: apiUsage.userId, reads: apiUsage.xTweetsRead }).from(apiUsage).where(eq(apiUsage.month, month)).orderBy(desc(apiUsage.xTweetsRead)),
  ]);
  const email = new Map(allUsers.map((u) => [u.id, u.email]));
  const xBy = new Map(xs.map((x) => [x.userId, x.username]));
  const liBy = new Map(lis.map((l) => [l.userId, l.expiresAt]));
  const totalReads = usage.reduce((s, u) => s + u.reads, 0);
  const allTime = (await db.select({ n: sql<number>`COALESCE(SUM(${apiUsage.xTweetsRead}), 0)` }).from(apiUsage))[0]?.n ?? 0;

  const th = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wider text-muted";
  const td = "px-3 py-2 align-top";
  const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section className="mt-10"><h2 className="text-xl">{title}</h2><div className="card mt-3 overflow-x-auto">{children}</div></section>
  );
  const PostRows = ({ rows, kind }: { rows: typeof failed; kind: "upcoming" | "posted" | "failed" }) => (
    <table className="w-full min-w-[720px] text-sm">
      <thead><tr className="border-b border-line"><th className={th}>User</th><th className={th}>{kind === "posted" ? "Posted" : "Scheduled"}</th><th className={th}>Post</th><th className={th}>{kind === "failed" ? "Error" : "Status"}</th>{kind === "failed" && <th className={th} />}</tr></thead>
      <tbody>
        {!rows.length && <tr><td className={`${td} text-muted`} colSpan={5}>None.</td></tr>}
        {rows.map(({ post, draft }) => (
          <tr key={post.id} className="border-b border-line last:border-0">
            <td className={td}>{email.get(post.userId) ?? post.userId}</td>
            <td className={`${td} whitespace-nowrap`}>{fmt(kind === "posted" ? post.postedAt : post.scheduledAt)}</td>
            <td className={`${td} max-w-xs`}>{short(postText(draft))}</td>
            <td className={`${td} ${kind === "failed" ? "text-red-700" : ""}`}>
              {kind === "failed" ? `${post.lastError ?? "Unknown error"} (${post.attempts} ${post.attempts === 1 ? "try" : "tries"})`
                : kind === "posted" ? (post.linkedinPostUrn ? <a className="text-brand underline" href={`https://www.linkedin.com/feed/update/${post.linkedinPostUrn}`} target="_blank" rel="noreferrer">View</a> : "Posted")
                : `${post.status}${post.attempts ? ` · retry ${post.attempts}/3: ${post.lastError ?? ""}` : ""}`}
            </td>
            {kind === "failed" && <td className={td}><form action={retryPost}><input type="hidden" name="id" value={post.id} /><button className="btn !py-1.5 !text-xs">Retry</button></form></td>}
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      <header className="flex items-center justify-between"><Logo /><nav className="flex gap-4 text-sm text-muted"><Link href="/admin/autopilot" className="hover:underline">X Autopilot</Link><Link href="/admin/references" className="hover:underline">Reference library</Link><Link href="/app" className="hover:underline">← App</Link></nav></header>
      <h1 className="mt-8 text-4xl">Admin</h1>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="card p-5"><div className="text-xs font-semibold uppercase tracking-wider text-muted">Users</div><div className="font-display text-3xl font-bold">{allUsers.length}</div><div className="text-sm text-muted">{allUsers.filter((u) => u.plan === "lifetime").length} paid</div></div>
        <div className="card p-5"><div className="text-xs font-semibold uppercase tracking-wider text-muted">X tweets read · {month}</div><div className="font-display text-3xl font-bold">{totalReads.toLocaleString()}</div><div className="text-sm text-muted">≈ {usd(totalReads * X_COST_PER_READ)} at ${X_COST_PER_READ}/read · all time {Number(allTime).toLocaleString()}</div></div>
        <div className="card p-5"><div className="text-xs font-semibold uppercase tracking-wider text-muted">Posts</div><div className="font-display text-3xl font-bold">{upcoming.length} upcoming</div><div className={`text-sm ${failed.length ? "text-red-700" : "text-muted"}`}>{failed.length} failed</div></div>
      </div>

      <Section title="Users">
        <table className="w-full min-w-[640px] text-sm">
          <thead><tr className="border-b border-line"><th className={th}>Email</th><th className={th}>Paid</th><th className={th}>X</th><th className={th}>LinkedIn</th><th className={th}>Signed up</th></tr></thead>
          <tbody>{allUsers.map((u) => {
            const li = liBy.get(u.id);
            return (
              <tr key={u.id} className="border-b border-line last:border-0">
                <td className={td}>{u.email}{isAdminEmail(u.email) && <span className="chip ml-2 bg-ink !px-2 !py-0 text-[10px] text-white">admin</span>}</td>
                <td className={td}>{u.plan === "lifetime" ? `Yes${u.paidAt ? ` · ${u.paidAt.toISOString().slice(0, 10)}` : ""}` : hasAccess(u) ? "Admin" : "No"}</td>
                <td className={td}>{xBy.has(u.id) ? `@${xBy.get(u.id)}` : "—"}</td>
                <td className={td}>{liBy.has(u.id) ? (li && li.getTime() < Date.now() ? <span className="text-red-700">Expired</span> : `Yes${li ? ` · until ${li.toISOString().slice(0, 10)}` : ""}`) : "—"}</td>
                <td className={td}>{u.createdAt.toISOString().slice(0, 10)}</td>
              </tr>);
          })}</tbody>
        </table>
      </Section>

      <Section title={`Failed (${failed.length})`}><PostRows rows={failed} kind="failed" /></Section>
      <Section title={`Upcoming (${upcoming.length})`}><PostRows rows={upcoming} kind="upcoming" /></Section>
      <Section title="Recently posted"><PostRows rows={posted} kind="posted" /></Section>

      <Section title={`X API usage · ${month}`}>
        <table className="w-full min-w-[480px] text-sm">
          <thead><tr className="border-b border-line"><th className={th}>User</th><th className={th}>Tweets read</th><th className={th}>Est. cost</th></tr></thead>
          <tbody>
            {!usage.length && <tr><td className={`${td} text-muted`} colSpan={3}>No reads this month.</td></tr>}
            {usage.map((r) => <tr key={r.userId} className="border-b border-line last:border-0"><td className={td}>{email.get(r.userId) ?? r.userId}</td><td className={td}>{r.reads.toLocaleString()}</td><td className={td}>{usd(r.reads * X_COST_PER_READ)}</td></tr>)}
          </tbody>
        </table>
      </Section>
    </main>
  );
}
