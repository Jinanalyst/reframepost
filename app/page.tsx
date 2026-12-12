import Link from "next/link";
import Example from "@/components/Example";
import "./landing.css";
import Logo from "@/components/Logo";
import Demo from "@/components/Demo";
import ProcessClip from "@/components/ProcessClip";
import { COMPANY, SUPPORT_EMAIL } from "@/lib/site";

const FOUNDER_X = "https://x.com/chainlabstory";

const perks = ["Unlimited scheduled LinkedIn posts", "50 reframes a day, AI included", "Best tweets from X picked for you", "All future updates", "30-day refund, no questions"];
const faqGroups: [string, [string, string][]][] = [
  ["Before you buy", [
    ["Is it a subscription?", "No. You pay once."],
    ["What if I don't like it?", "Full refund within 30 days, no questions asked."],
    ["Can I try it first?", "Yes. Compare five sample drafts above or paste your own tweet for a free preview of the opening. No login needed."],
  ]],
  ["Setup & safety", [
    ["Will it post without asking me?", "No. You approve every post before it's scheduled."],
    ["Is my LinkedIn account safe?", "Reframe posts through LinkedIn's official API. No auto-DMs, no auto-connects."],
  ]],
  ["Using Reframe", [
    ["Will it sound like AI?", "It starts from your own words, and you can edit every post before it goes out."],
    ["Does it work with threads?", "Yes. Paste the whole thread."],
    ["What if my tweets don't get much engagement?", "You can paste any tweet you want to reuse."],
  ]],
];

function Head({ eyebrow, title, sub, center = false }: { eyebrow?: string; title: string; sub?: string; center?: boolean }) {
  return (
    <div className={center ? "text-center" : ""}>
      {eyebrow && <div className="eyebrow !text-[10px]">{eyebrow}</div>}
      <h2 className={`mt-3 text-4xl ${center ? "mx-auto max-w-2xl" : "max-w-xl"}`}>{title}</h2>
      {sub && <p className={`mt-3 text-sm text-muted ${center ? "mx-auto max-w-lg" : "max-w-lg"}`}>{sub}</p>}
    </div>
  );
}


export default function Home() {
  return (
    <>
      <header className="mast">
        <Logo />
        <nav className="hidden items-center gap-8 text-sm text-muted md:flex">
          <a href="#try">Free demo</a>
          <a href="#how">How it works</a>
          <a href="#pricing">Pricing</a>
          <a href="#faq">FAQ</a>
        </nav>
        <div className="flex items-center gap-3 text-sm sm:gap-6">
          <Link href="/signup?login=1">Log in</Link>
          <Link href="/signup" className="btn btn-dark !px-3 sm:!px-5">Get Reframe</Link>
        </div>
      </header>
      <main>
        <section className="hero">
          <div>
            <div className="eyebrow flex items-center gap-3"><span className="h-0.5 w-8 bg-brand"/>For builders on X</div>
            <h1>Your next <br/><span className="text-brand">LinkedIn post</span> <br/>is already on X.</h1>
            <p className="max-w-md text-lg leading-relaxed text-muted">Reframe finds your best tweets and turns each one into five LinkedIn drafts. Pick your favorite, edit it, and approve it for publishing.</p>
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <a className="btn btn-blue btn-lg" href="#try">Try my tweet free →</a>
              <a href="#pricing" className="text-sm font-semibold hover:underline">$49 lifetime</a>
            </div>
            <p className="mt-4 text-xs text-muted">No login for previews. Nothing posts without your approval.</p>
          </div>
          <Example />
        </section>
        <div className="border-y border-line bg-white"><Demo /></div>
        <section id="how" className="workflow">
          <div>
            <Head eyebrow="How it works" title="From your X feed to your LinkedIn queue" />
            {[
              ["Pick a tweet", "Connect X to see your top posts from the last seven days, or paste a tweet yourself."],
              ["Choose a draft", "Compare five takes on the same idea. Edit the wording and add photos."],
              ["Approve and schedule", "Connect LinkedIn, choose a time, and approve the post. Reframe publishes it through LinkedIn’s official API."],
            ].map(([title,copy],i)=><div key={title} className="mt-6 flex gap-4">
              <span className="font-display font-bold text-brand">0{i+1}</span>
              <div><h3 className="text-lg">{title}</h3><p className="mt-1 text-sm leading-relaxed text-muted">{copy}</p></div>
            </div>)}
          </div>
          <div className="min-w-0"><ProcessClip /></div>
        </section>
        <section id="compare" className="mx-auto max-w-3xl px-6">
          <Head title="What happens after the rewrite?" />
          <p className="mt-4 leading-relaxed text-muted">ChatGPT can help you rewrite a tweet. With Reframe, you can also find the original in your ranked X posts, review drafts side by side, and send the one you approve straight to your LinkedIn queue.</p>
        </section>
        <section id="pricing" className="mx-auto mt-20 max-w-3xl px-5">
          <div className="rounded-3xl bg-ink p-8 text-white sm:p-12">
            <h2 className="text-4xl">$49 for lifetime access</h2>
            <p className="mt-2 text-slate-300">One payment through Polar. No subscription.</p>
            <ul className="my-7 space-y-3 border-t border-white/20 pt-6 text-sm">{perks.map(x=><li key={x}><span className="mr-3 text-blue-300">✓</span>{x}</li>)}</ul>
            <Link href="/signup" className="btn btn-blue btn-lg">Get Reframe for $49 →</Link>
          </div>
        </section>

      <section id="faq" className="mx-auto mt-24 max-w-3xl px-6">
        <Head title="Commonly asked questions" />
        {faqGroups.map(([group, items]) => (
          <div key={group} className="mt-8">
            <div className="eyebrow !text-[10px]">{group}</div>
            <div className="mt-3 divide-y divide-line border-y border-line">
              {items.map(([q, a]) => (
                <details key={q} className="group py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold">{q}<span aria-hidden="true" className="text-muted transition group-open:rotate-45">+</span></summary>
                  <p className="mt-2 text-sm text-muted">{a}</p>
                </details>
              ))}
            </div>
          </div>
        ))}
      </section>


        <div className="mt-12 text-center"><a className="btn btn-blue btn-lg" href="#try">Try my tweet free →</a></div>
      </main>
      <footer className="mx-auto mt-16 max-w-6xl border-t border-line px-6 pt-10 pb-8 text-xs text-muted">
        <div className="grid gap-8 sm:grid-cols-2 md:grid-cols-4">
          <div>
            <Logo />
            <p className="mt-3 max-w-[14rem]">Turn your best tweets into LinkedIn posts.</p>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-ink">Product</div>
            <a href="#features" className="block">Features</a>
            <a href="#how" className="block">How it works</a>
            <a href="#pricing" className="block">Pricing</a>
            <Link href="/signup?login=1" className="block">Log in</Link>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-ink">Free tools &amp; compare</div>
            <Link href="/hook-checker" className="block">Hook Checker</Link>
            <a href="#compare" className="block">Reframe vs ChatGPT</a>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-ink">Company</div>
            <a href={FOUNDER_X || "https://x.com"} className="block" target="_blank" rel="noreferrer">Built in public on X</a>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="block">{SUPPORT_EMAIL}</a>
            <Link href="/privacy" className="block">Privacy</Link>
            <Link href="/terms" className="block">Terms</Link>
          </div>
        </div>
        <div className="mt-10 flex flex-wrap justify-between gap-2 border-t border-line pt-6 text-[11px]">
          <span>© 2026 Reframe · reframepost.site</span>
          <span>{COMPANY}</span>
        </div>
      </footer>
    </>
  );
}
