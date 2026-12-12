import Link from "next/link";
import { redirect } from "next/navigation";
import Logo from "@/components/Logo";
import { signOut } from "@/auth";
import { currentUser, hasAccess } from "@/lib/session";
import { SUPPORT_EMAIL } from "@/lib/site";

export const metadata = { title: "Unlock Reframe — $49 lifetime" };
export const dynamic = "force-dynamic";

const perks = ["Unlimited scheduled LinkedIn posts", "Unlimited AI rewrites, Hook Lab and post improvements", "Best tweets from X picked for you", "All future updates", "30-day refund, no questions"];

export default async function Paywall({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const u = await currentUser();
  if (hasAccess(u)) redirect("/dashboard");
  const ready = !!process.env.POLAR_CHECKOUT_URL;

  return (
    <main className="mx-auto max-w-6xl px-6 py-6">
      <header className="flex items-center justify-between">
        <Logo />
        {u && (
          <form action={async () => { "use server"; await signOut({ redirectTo: "/" }); }} className="flex items-center gap-3 text-sm text-muted">
            <span className="hidden sm:inline">{u.email}</span>
            <button className="underline-offset-4 hover:underline">Sign out</button>
          </form>
        )}
      </header>

      <div className="grid items-center gap-12 py-16 md:grid-cols-2">
        <div>
          <div className="eyebrow !text-[10px]">One last step</div>
          <h1 className="mt-3 text-5xl leading-[1.05]">Unlock Reframe.<br />Pay once, keep it.</h1>
          <p className="mt-5 max-w-sm text-muted">
            {u ? "You're signed in. " : ""}Get lifetime access to turn your best tweets into scheduled LinkedIn posts. No subscription, and a full refund within 30 days if it doesn&apos;t earn its place.
          </p>
          <div className="card mt-8 flex max-w-sm gap-3 !rounded-2xl p-4 text-xs text-muted">
            <span className="text-brand">⛨</span>
            <span>We post only through LinkedIn&apos;s official API. No auto-DMs, no auto-connects.</span>
          </div>
        </div>

        <div className="rounded-3xl border-2 border-ink bg-white p-7">
          <div className="flex items-center justify-between text-sm"><b>Lifetime</b><span className="chip bg-ink !px-2.5 !py-0.5 text-[9px] uppercase text-white">No subscription</span></div>
          <div className="mt-5 flex items-end gap-2"><span className="font-display text-6xl font-bold">$49</span><span className="pb-2 text-xs text-muted">one-time</span></div>
          <ul className="mt-6 space-y-2.5 text-sm text-muted">{perks.map((x) => <li key={x} className="flex gap-2"><span className="text-brand">✓</span>{x}</li>)}</ul>
          {ready ? (
            <a href="/api/checkout" className="btn btn-blue btn-lg mt-7 w-full">Get lifetime access — $49</a>
          ) : (
            <button disabled className="btn btn-blue btn-lg mt-7 w-full">Checkout opens soon</button>
          )}
          {(!ready || sp.error) && (
            <p className="mt-3 text-center text-xs text-muted">
              Checkout isn&apos;t available right now. Email <a className="text-brand" href={`mailto:${SUPPORT_EMAIL}?subject=Reframe%20lifetime%20access`}>{SUPPORT_EMAIL}</a> and we&apos;ll sort it out.
            </p>
          )}
          <p className="mt-4 text-center text-xs text-muted">Secure checkout by Polar · 30-day refund</p>
        </div>
      </div>
      <p className="text-center text-xs text-muted"><Link href="/" className="hover:underline">← Back to the free demo</Link></p>
    </main>
  );
}
