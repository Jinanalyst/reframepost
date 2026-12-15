import Logo from "@/components/Logo";
import { signIn } from "@/auth";

export const metadata = { title: "Create your account — Reframe" };

export default async function Signup({ searchParams }: { searchParams: Promise<{ login?: string; paywall?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="mx-auto grid min-h-screen max-w-6xl items-center gap-12 px-6 py-12 md:grid-cols-2">
      <div>
        <Logo />
        <h1 className="mt-8 text-5xl leading-[1.05] sm:text-6xl">Your best tweets deserve a second audience.</h1>
        <p className="mt-6 text-lg text-muted">Start your 30-day growth plan free with Google. Optional upgrade for $49. Lifetime access, no subscription. 30-day refund.</p>
        <div className="card mt-8 flex gap-3 p-5 text-sm text-muted">
          <span className="text-brand">⛨</span>
          <span>We post only through LinkedIn&apos;s official API. No auto-DMs, no auto-connects — your account stays safe.</span>
        </div>
      </div>
      <div className="card p-8">
        <h2 className="text-2xl">{sp.login ? "Log in" : "Create your account"}</h2>
        {sp.paywall && <p className="mt-2 text-sm text-muted">Finish checkout to unlock your dashboard.</p>}
        <form className="mt-5" action={async () => { "use server"; await signIn("google", { redirectTo: sp.paywall ? "/paywall" : "/growth" }); }}>
          <button className="btn w-full !py-3.5 text-base">Continue with Google</button>
        </form>
        <div className="my-5 flex items-center gap-3 text-sm text-muted"><span className="h-px flex-1 bg-line" />or buy lifetime access<span className="h-px flex-1 bg-line" /></div>
        <form action="/api/checkout" method="GET">
          <label className="text-sm font-medium" htmlFor="email">Work email</label>
          <input id="email" name="email" type="email" required placeholder="you@startup.com" className="field mt-2" />
          <button className="btn btn-dark btn-lg mt-4 w-full">Continue to checkout</button>
        </form>
        <p className="mt-4 text-sm text-muted">Paid checkout is handled by Polar. By continuing you agree to the <a className="text-brand" href="/terms">Terms</a> and <a className="text-brand" href="/privacy">Privacy Policy</a>.</p>
      </div>
    </main>
  );
}
