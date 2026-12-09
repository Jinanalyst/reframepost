import Link from "next/link";
import Logo from "@/components/Logo";
import Demo from "@/components/Demo";

const steps = [
  ["01", "Connect X and LinkedIn", "Sign in with both. Reframe only reads your own posts on X."],
  ["02", "Pick a proven tweet", "We surface your top posts by likes, reposts and replies from the last 7 days."],
  ["03", "Approve and schedule", "Choose a version, tweak a word, and it goes out on your next slot."],
];
const rows = [
  ["Starts from", "A blank page", "Tweets that already worked"],
  ["Price", "$39+ every month", "$49 once"],
  ["AI writing", "Credits, higher plans", "Included"],
  ["Auto DMs and connection requests", "Yes", "Never — official API only"],
  ["Subscription", "Yes, cancel to stop", "None — pay once, keep it"],
];
export default function Home() {
  return (
    <>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-6 text-sm">
          <a href="#how" className="hidden sm:block">How it works</a>
          <a href="#pricing" className="hidden sm:block">Pricing</a>
          <Link href="/signup?login=1">Log in</Link>
          <Link href="/signup" className="btn btn-dark !py-2">Get Reframe</Link>
        </nav>
      </header>
      <section className="px-6 pb-12 pt-10 text-center">
        <span className="chip border border-line text-muted">Try it below · no login</span>
        <h1 className="mt-5 text-5xl sm:text-7xl">Same idea. <span className="text-brand">LinkedIn frame.</span></h1>
        <p className="mx-auto mt-6 max-w-xl text-lg text-muted">Paste a tweet that already worked. Get three LinkedIn-ready versions in your voice — then schedule them without writing a word.</p>
      </section>
      <Demo />

      <section id="how" className="mx-auto mt-28 max-w-6xl px-6">
        <h2 className="text-center text-4xl">How it works</h2>
        <div className="mt-8 grid gap-8 md:grid-cols-3">
          {steps.map(([n, t, d]) => (
            <div key={n} className="border-t-2 border-ink pt-4"><div className="text-xs text-muted">{n}</div><h3 className="mt-3 text-xl">{t}</h3><p className="mt-2 text-sm text-muted">{d}</p></div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-28 max-w-6xl px-6">
        <h2 className="text-center text-4xl">Not another LinkedIn suite</h2>
        <div className="card mt-8 overflow-hidden text-sm">
          <div className="grid grid-cols-3 bg-black/[.03] px-5 py-3 font-semibold"><span /><span>Typical LinkedIn suite</span><span className="text-brand">Reframe</span></div>
          {rows.map(([a, b, c]) => (<div key={a} className="grid grid-cols-3 border-t border-line px-5 py-4"><span className="font-medium">{a}</span><span className="text-muted">{b}</span><span className="font-semibold">{c}</span></div>))}
        </div>
      </section>

      <section id="pricing" className="mx-auto mt-28 max-w-6xl px-6">
        <h2 className="text-center text-4xl">Pay once. Use it forever.</h2>
        <div className="mx-auto mt-8 max-w-lg rounded-3xl border-2 border-ink bg-white p-8">
          <div className="flex items-center justify-between"><b>Lifetime</b><span className="chip bg-blue-50 text-brand">No subscription</span></div>
          <div className="mt-5 flex items-end gap-2"><span className="font-display text-6xl font-bold">$49</span><span className="pb-2 text-muted">one-time</span></div>
          <ul className="mt-6 space-y-2 text-sm text-muted">
            {["Unlimited scheduled LinkedIn posts", "50 reframes a day, AI included", "Auto-picks your best tweets from X", "Every future update", "30-day refund, no questions asked"].map((x) => <li key={x}>• {x}</li>)}
          </ul>
          <Link href="/signup" className="btn btn-dark btn-lg mt-8 w-full">Get lifetime access — $49</Link>
        </div>
      </section>

      <footer className="mx-auto mt-28 flex max-w-6xl justify-between border-t border-line px-6 py-8 text-xs text-muted">
        <span>© 2026 Reframe · reframepost.site</span><span>Built in public on X</span>
      </footer>
    </>
  );
}
