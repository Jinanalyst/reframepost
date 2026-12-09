import Link from "next/link";
import Logo from "@/components/Logo";
import Demo from "@/components/Demo";

const steps = [
  ["01", "Connect X and LinkedIn", "Sign in to both. Reframe only reads your own X posts."],
  ["02", "Pick a proven tweet", "Your top posts from the last 7 days, ranked by likes, reposts and replies."],
  ["03", "Approve and schedule", "Pick a version, change a word if you want, and it posts in your next free slot."],
];
const rows = [
  ["Starting point", "A blank page", "Tweets that already worked"],
  ["Price", "$39+ every month", "$49 once"],
  ["AI writing", "Credits or higher plans", "Included"],
  ["Auto DMs & connection requests", "Yes", "Never — official API only"],
  ["Subscription", "Yes, cancel to stop", "None. Pay once"],
];
const perks = ["Unlimited scheduled LinkedIn posts", "50 reframes a day, AI included", "Best tweets from X picked for you", "All future updates", "30-day refund, no questions"];

export default function Home() {
  return (
    <>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-6 text-sm text-muted">
          <Link href="/hook-checker" className="hidden sm:block">Hook Checker</Link>
          <a href="#how" className="hidden sm:block">How it works</a>
          <a href="#pricing" className="hidden sm:block">Pricing</a>
          <Link href="/signup?login=1">Log in</Link>
          <Link href="/signup" className="btn btn-dark !py-2">Get Reframe</Link>
        </nav>
      </header>

      <section className="px-6 pb-10 pt-10 text-center">
        <span className="chip gap-2 bg-blue-50 text-[11px] text-brand"><i className="h-1.5 w-1.5 rounded-full bg-brand" />Try it below · no login</span>
        <h1 className="mt-5 text-5xl sm:text-6xl">Same idea. LinkedIn frame.</h1>
        <p className="mx-auto mt-5 max-w-lg text-base text-muted">Your tweet already proved the idea works. Reframe rewrites it three ways for LinkedIn, in your voice, ready to schedule.</p>
      </section>
      <Demo />

      <section id="how" className="mx-auto mt-24 max-w-6xl px-6">
        <div className="eyebrow !text-[10px]">How it works</div>
        <h2 className="mt-3 max-w-md text-4xl">Stop starting from a blank page. Start from what already worked.</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {steps.map(([n, t, d]) => (
            <div key={n} className="card !rounded-2xl p-5"><div className="text-[11px] font-semibold text-brand">{n}</div><h3 className="mt-4 text-lg">{t}</h3><p className="mt-2 text-xs leading-relaxed text-muted">{d}</p></div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-24 max-w-6xl px-6">
        <div className="eyebrow !text-[10px]">Why Reframe</div>
        <h2 className="mt-3 text-4xl">Not another LinkedIn suite.</h2>
        <div className="card !rounded-2xl mt-8 overflow-hidden text-xs">
          <div className="grid grid-cols-3 border-b border-line font-semibold text-muted"><span className="px-5 py-3" /><span className="px-5 py-3">Typical LinkedIn suite</span><span className="bg-blue-50/70 px-5 py-3 text-brand">Reframe</span></div>
          {rows.map(([a, b, c], i) => (
            <div key={a} className={`grid grid-cols-3 ${i ? "border-t border-line" : ""}`}><span className="px-5 py-4 font-semibold">{a}</span><span className="px-5 py-4 text-muted">{b}</span><span className="bg-blue-50/70 px-5 py-4 font-semibold">{c}</span></div>
          ))}
        </div>
      </section>

      <section id="pricing" className="mt-24 border-y border-line bg-white py-16">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 md:grid-cols-2">
          <div>
            <div className="eyebrow !text-[10px]">Pricing</div>
            <h2 className="mt-3 text-5xl">Pay once.<br />Use it forever.</h2>
            <p className="mt-5 max-w-xs text-sm text-muted">One plan, one payment. If it doesn&apos;t earn its place in 30 days, you get your money back.</p>
          </div>
          <div className="rounded-3xl border-2 border-ink bg-white p-6">
            <div className="flex items-center justify-between text-sm"><b>Lifetime</b><span className="chip bg-ink !px-2.5 !py-0.5 text-[9px] uppercase text-white">No subscription</span></div>
            <div className="mt-5 flex items-end gap-2"><span className="font-display text-5xl font-bold">$49</span><span className="pb-1.5 text-xs text-muted">one-time</span></div>
            <ul className="mt-5 space-y-2 text-xs text-muted">{perks.map((x) => <li key={x}>• {x}</li>)}</ul>
            <Link href="/signup" className="btn btn-blue btn-lg mt-6 w-full !text-sm">Get lifetime access — $49</Link>
          </div>
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-6xl px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-ink px-8 py-12 text-white sm:flex-row sm:items-center sm:px-10">
          <h2 className="max-w-sm text-3xl">You already wrote this week&apos;s LinkedIn post. It&apos;s on X.</h2>
          <a href="#try" className="btn shrink-0 !text-xs !text-ink">Reframe one now ↑</a>
        </div>
      </section>

      <footer className="mx-auto mt-16 flex max-w-6xl justify-between border-t border-line px-6 py-8 text-[11px] text-muted">
        <span>© 2026 Reframe · reframepost.site</span><span>Built in public on <a className="text-brand underline" href="https://x.com">X</a></span>
      </footer>
    </>
  );
}
