import { requirePaidUser } from "@/lib/session";

export const metadata = { title: "Billing — Reframe" };
export default async function Billing() {
  const u = await requirePaidUser();
  const date = (u.paidAt ?? u.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const portal = process.env.NEXT_PUBLIC_POLAR_PORTAL_URL;
  return (
    <>
      <h1 className="text-4xl">Billing</h1>
      <p className="mt-2 text-lg text-muted">You paid once. There is nothing to cancel and no next charge.</p>
      <div className="mt-8 flex items-center justify-between rounded-3xl border-2 border-ink bg-white p-8">
        <div><div className="text-xs font-semibold uppercase tracking-wider text-muted">Your plan</div><div className="font-display text-4xl font-bold">{u.plan === "lifetime" ? "Lifetime" : "Admin"}</div>
          <p className="mt-3 text-lg text-muted">{u.plan === "lifetime" ? `$49 paid on ${date} · all future updates included` : "Full access via ADMIN_EMAILS · no payment needed"}</p></div>
        <span className="chip bg-green-50 px-4 py-2 text-green-800">Active forever</span>
      </div>
      <div className="card mt-6 p-8">
        <h2 className="text-lg">Unlimited AI writing</h2>
        <p className="mt-2 text-muted">Rewrite, regenerate, check hooks and improve posts as often as you like. No daily AI limit.</p>
        <p className="mt-2 text-sm text-muted">Scheduled LinkedIn posts are unlimited. Manual X syncs are separate and limited to three per day.</p>
      </div>
      <h2 className="mt-8 text-lg">Receipt</h2>
      <div className="card mt-3 flex items-center justify-between px-6 py-5"><div><b>Reframe Lifetime</b><div className="text-muted">{date} · $49.00 · paid via Polar</div></div>
        {portal && <a className="btn" href={portal} target="_blank" rel="noreferrer">Download receipt</a>}</div>
      <p className="mt-4 text-muted">Not happy? Request a full refund within 30 days of purchase — <a className="font-semibold text-brand" href="mailto:support@reframepost.site?subject=Refund%20request">request refund</a>.</p>
    </>
  );
}
