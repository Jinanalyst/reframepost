import Link from "next/link";
import Example from "@/components/Example";
import "./landing.css";
import Logo from "@/components/Logo";
import VoiceGuide from "@/components/VoiceGuide";
import HookExample from "@/components/HookExample";
import Demo from "@/components/Demo";
import SampleWeek from "@/components/SampleWeek";
import AgentGuide from "@/components/AgentGuide";
import { summary } from "@/lib/discovery";
import { COMPANY, SITE, SUPPORT_EMAIL } from "@/lib/site";

const FOUNDER_X = "https://x.com/chainlabstory";
const positioning = "Reframe is your AI growth marketer that discovers what your audience wants, creates content worth sharing, and learns what brings you customers.";

const perks = ["AI content planning, tracking links, analytics and weekly coaching", "Unlimited AI rewrites, Hook Lab and post improvements", "Voice DNA and saved writing preferences", "Anti-Slop Guard and word comparisons", "Unlimited scheduled LinkedIn posts", "Best tweets from X picked for you", "All future updates", "30-day refund, no questions"];
const faqGroups: [string, [string, string][]][] = [
  ["Before you buy", [
    ["Does Reframe guarantee leads?", "No. Results depend on your audience and offer. Clicks and confirmed website events are measured separately."],
    ["Is there a daily AI limit?", "Lifetime members can generate drafts, regenerate, run Hook Lab and check hooks without a daily cap. Manual X syncs are separate and limited to three per day."],
    ["Is it a subscription?", "No. You pay once."],
    ["What if I don't like it?", "Full refund within 30 days, no questions asked."],
    ["Can I try it first?", "Yes. Compare five sample drafts above or paste your own tweet for up to five full drafts a day. No login needed."],
  ]],
  ["Setup & safety", [
    ["Will it post without asking me?", "No. You approve every post before it's scheduled."],
    ["Is my LinkedIn account safe?", "Reframe posts through LinkedIn's official API. No auto-DMs, no auto-connects."],
  ]],
  ["Using Reframe", [
    ["Will it sound like AI?", "Voice DNA uses your writing samples. Anti-Slop Guard checks common clichés and figures, but it can miss errors. Compare the wording and review facts before publishing."],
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


const title = "Reframe — Turn content into customers";
const description = positioning;
export const metadata = { title, description, alternates: { canonical: "/" }, openGraph: { title, description, type: "website", siteName: "Reframe" }, twitter: { card: "summary_large_image", title, description } };

const publisher = { "@id": SITE + "/#organization" };
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      ...publisher, "@type": "Organization", name: "Chain Labs", legalName: COMPANY,
      alternateName: "체인랩스", url: SITE, email: SUPPORT_EMAIL, sameAs: [FOUNDER_X],
      description: "Chain Labs operates Reframe, a customer acquisition system for solo founders.",
      founder: { "@type": "Person", name: "@chainlabstory", sameAs: [FOUNDER_X] },
      contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: SUPPORT_EMAIL, url: SITE + "/contact" },
    },
    { "@type": "WebSite", name: "Reframe", url: SITE, description: summary, publisher },
    {
      "@type": "SoftwareApplication", name: "Reframe", url: SITE, publisher,
      description: summary, applicationCategory: "BusinessApplication", operatingSystem: "Web",
      offers: [
        { "@type": "Offer", name: "Lifetime access", price: 100, priceCurrency: "USD" },
      ],
    },
    {
      "@type": "FAQPage", url: SITE + "/#faq",
      mainEntity: faqGroups.flatMap(([, questions]) => questions.map(([name, text]) => ({
        "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text },
      }))),
    },
  ],
};

export default function Home() {
  return (
    <>
      <AgentGuide />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
      <header className="mast">
        <Logo />
        <nav className="hidden items-center gap-8 text-sm text-muted md:flex">
          <a href="#voice">Voice DNA</a>
          <a href="#try">Demo</a>
          <a href="#hook-lab">Hook Lab</a>
          <a href="#why">Why Reframe?</a>
          <a href="#how">How it works</a>
          <a href="#pricing">Pricing</a>
          <a href="#faq">FAQ</a>
        </nav>
        <div className="flex items-center gap-3 text-sm sm:gap-6">
          <Link href="/signup?login=1">Log in</Link>
          <Link href="/signup?paywall=1" className="btn btn-dark !px-3 sm:!px-5">Get Reframe</Link>
        </div>
      </header>
      <main>
        <section className="hero">
          <div>
            <div className="eyebrow flex items-center gap-3"><span className="h-0.5 w-8 bg-brand"/>A customer acquisition system for solo founders</div>
            <h1>Turn Content into <span className="text-brand">Customers.</span></h1>
            <p className="max-w-md text-lg leading-relaxed text-muted">{positioning}</p>
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <a className="btn btn-blue btn-lg" href="/signup?paywall=1">Get Reframe for $100</a>
              <a href="#how" className="text-sm font-semibold hover:underline">See how it works ↓</a>
            </div>
            <p className="mt-4 text-xs text-muted">One payment · Lifetime access · 30-day refund</p>
          </div>
          <Example />
        </section>

        <section id="compare" className="mx-auto max-w-5xl px-5">
          <Head title="Posting isn’t the goal. Customers are." />
          <div className="mt-6 divide-y divide-line border-y border-line">
            {[
              ["“What should I post?”", "Start from your business profile and the tweets people already responded to. Reframe turns them into a weekly plan of topics, hooks and formats."],
              ["“It doesn’t sound like me.”", "Use Voice DNA to set your tone from recent tweets. Reframe can remember repeated edits with your permission."],
              ["“Are my posts bringing customers?”", "Give each post a tracking link. See clicks, visits, signups and purchases per post, then get weekly coaching on what to test next."],
            ].map(([q,a])=><div key={q} className="grid gap-2 py-5 sm:grid-cols-[2fr_3fr]">
              <h3 className="text-lg">{q}</h3><p className="text-sm leading-relaxed text-muted">{a}</p>
            </div>)}
          </div>
        </section>
        <section id="why" className="mx-auto my-20 max-w-5xl scroll-mt-20 px-5">
          <Head eyebrow="Why Reframe?" title="Know what to post today, and what to change next." sub="Start with your audience and what you sell. Use what people actually clicked, signed up for or bought to plan the next post." />
          <ol className="mt-6 grid gap-2 border-y border-line py-5 text-sm sm:grid-cols-2">
            {[
              "Get a LinkedIn post idea you can use today.",
              "See why it fits your audience and business goal.",
              "Sharpen the opening and give readers something worth sharing.",
              "See which tracked posts led to inquiries, signups or purchases.",
              "Turn those results into one thing to test next.",
            ].map((step,i) => <li className="flex gap-3 py-1" key={step}><span className="font-semibold text-brand">0{i + 1}</span>{step}</li>)}
          </ol>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              ["Viral Score", "Get editing suggestions for your hook, audience fit and readability before you post. It’s not a reach forecast."],
              ["Conversion Score", "Check whether your draft sends the right reader to one clear, trackable next step."],
              ["Performance Learning", "Compare observed results from your own tracked posts and get a next experiment when there’s enough data."],
            ].map(([name, copy]) => <article key={name} className="card p-5">
              <h3 className="text-lg">{name}</h3><p className="mt-2 text-sm leading-relaxed text-muted">{copy}</p>
            </article>)}
          </div>
        </section>
        <SampleWeek />
        <div className="border-y border-line bg-white"><Demo /></div>
        <section id="how" className="mx-auto my-20 max-w-6xl scroll-mt-20 px-6">
        <Head eyebrow="The growth system" title="Five steps from a post to a paying customer" sub="Results from each cycle go back into your next strategy, so the loop gets sharper every week." />
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {[
         ["Business Analysis","Describe your product, audience, customer pain points and competitors in a short Business Profile. Choose one business goal."],
         ["Content Strategy","Get a weekly plan of topics, hooks, formats and CTAs that address your customers’ problems, built from your profile and best X posts."],
         ["Distribution","Draft each post in your Voice DNA. You approve it, and Reframe publishes it to LinkedIn through the official API."],
         ["Customer Acquisition","Each post gets a tracking link to your product page. Track clicks, visits, signups, inquiries and purchases per post."],
         ["Optimization","Weekly coaching shows which tracked post won this week and suggests two experiments to test next. Compare results over 7, 30 or 90 days in Analytics."],
         ["Repeat the loop","Your tracked numbers feed next week’s plan. The 30-day growth plan gives you one mission a day to keep it going."]
        ].map(([label,copy],i)=><article key={label} className="card p-7"><span className="eyebrow">0{i+1}</span><h3 className="mt-6 text-xl">{label}</h3><p className="mt-3 text-sm leading-relaxed text-muted">{copy}</p></article>)}
        </div></section>
        <VoiceGuide /><HookExample />
        <section id="pricing" className="mx-auto mt-20 max-w-3xl px-5">
          <div className="rounded-3xl bg-ink p-8 text-white sm:p-12">
            <h2 className="text-4xl">$100 for lifetime access</h2>
            <p className="mt-2 text-slate-300">One payment through Polar. No subscription.</p>
            <ul className="my-7 space-y-3 border-t border-white/20 pt-6 text-sm">{perks.map(x=><li key={x}><span className="mr-3 text-blue-300">✓</span>{x}</li>)}</ul>
            <Link href="/signup?paywall=1" className="btn btn-blue btn-lg">Get Reframe for $100 →</Link>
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


        <div className="mt-12 text-center"><a className="btn btn-blue btn-lg" href="/signup?paywall=1">Get Reframe for $100</a></div>
      </main>
      <footer className="mx-auto mt-16 max-w-6xl border-t border-line px-6 pt-10 pb-8 text-xs text-muted">
        <div className="grid gap-8 sm:grid-cols-2 md:grid-cols-4">
          <div>
            <Logo />
            <p className="mt-3 max-w-[14rem]">Turn content into customers.</p>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-ink">Product</div>
            <a href="#voice" className="block">Voice DNA guide</a>
            <a href="#how" className="block">How it works</a>
            <a href="#pricing" className="block">Pricing</a>
            <Link href="/signup?login=1" className="block">Log in</Link>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-ink">Resources</div>
            <Link href="/hook-checker" className="block">Hook Checker</Link>
            <a href="#compare" className="block">What Reframe handles</a>
          </div>
          <div className="space-y-2">
            <div className="font-semibold text-ink">Company</div>
            <Link href="/about" className="block">About</Link>
            <Link href="/contact" className="block">Contact</Link>
            <a href={FOUNDER_X || "https://x.com"} className="block" target="_blank" rel="noreferrer">Built in public on X</a>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="block">{SUPPORT_EMAIL}</a>
            <Link href="/privacy" className="block">Privacy</Link>
            <Link href="/terms" className="block">Terms</Link>
          </div>
        </div>
        <div className="mt-10 flex flex-wrap justify-between gap-2 border-t border-line pt-6 text-[11px]">
          <span>© 2026 Reframe · reframepost.net</span>
          <span>{COMPANY}</span>
        </div>
      </footer>
    </>
  );
}
