import Link from "next/link";
import AgentGuide from "@/components/AgentGuide";
import { COMPANY, SITE, SUPPORT_EMAIL } from "@/lib/site";

const FOUNDER_X = "https://x.com/chainlabstory";
const BLUE = "#2E5BFF";
const title = "Reframepost — Turn content into customers";
const description =
  "A customer acquisition system for solo founders. Build a business profile, get a weekly LinkedIn content plan, publish in your voice and track which posts bring visits, signups and sales.";

export const metadata = {
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, type: "website", siteName: "Reframepost" },
  twitter: { card: "summary_large_image", title, description },
};

const publisher = { "@id": SITE + "/#organization" };
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      ...publisher, "@type": "Organization", name: "Chain Labs", legalName: COMPANY,
      alternateName: "체인랩스", url: SITE, email: SUPPORT_EMAIL,
      description: "Chain Labs operates Reframepost, a customer acquisition system for solo founders.",
      founder: { "@type": "Person", name: "@chainlabstory", sameAs: [FOUNDER_X] },
      contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: SUPPORT_EMAIL, url: SITE + "/contact" },
    },
    { "@type": "WebSite", name: "Reframepost", url: SITE, description, publisher },
    {
      "@type": "SoftwareApplication", name: "Reframepost", url: SITE, publisher,
      description, applicationCategory: "BusinessApplication", operatingSystem: "Web",
      offers: [
        { "@type": "Offer", name: "Free growth plan", price: 0, priceCurrency: "USD" },
        { "@type": "Offer", name: "Lifetime access", price: 49, priceCurrency: "USD" },
      ],
    },
  ],
};

const problem: [string, string][] = [
  ["Strategy", "Starts from your business: product, audience, customer pain points and one clear goal."],
  ["Content", "Drafts LinkedIn posts in your voice from your best X posts and your customers’ real problems."],
  ["Traffic", "Puts a tracking link in each post that sends readers to your own product page."],
  ["Measurement", "Tracks clicks, visits, signups, inquiries and purchases for every post."],
  ["Improvement", "Suggests what to test next week based on how your tracked posts performed."],
];

const system: [string, string][] = [
  ["Business Analysis", "Business profile → a 30-day growth plan with one mission a day"],
  ["Content Strategy", "A weekly plan of topics, hooks, formats and CTAs built for your audience"],
  ["Distribution", "Drafts in your Voice DNA. You approve, Reframepost publishes to LinkedIn"],
  ["Customer Acquisition", "A tracking link per post: clicks, visits, signups, trials and purchases"],
  ["Optimization", "Weekly coaching: which tracked post won and two experiments to test next"],
];

const typical = ["Writes a post from your prompt", "Optimizes for posts and impressions", "Done once it’s written", "Starts from scratch every time"];
const ours = [
  "Starts with your business profile and one goal",
  "Optimizes for visits, signups and sales",
  "Tracks conversions per post and shows you the results",
  "Weekly coaching on what to test next, based on your results",
];

function Wordmark() {
  return (
    <Link href="/" className="font-display text-[19px] font-bold tracking-tight">
      reframe<span style={{ color: BLUE }}>post</span>
    </Link>
  );
}

function Arrow() {
  return (
    <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}

export default function Home() {
  return (
    <div className="lp" style={{ "--lp-blue": BLUE } as React.CSSProperties}>
      <AgentGuide />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />

      <header className="mx-auto flex h-[88px] max-w-[1200px] items-center justify-between px-6 lg:px-8">
        <Wordmark />
        <nav className="flex items-center gap-5 text-[13px] sm:gap-8">
          <a href="#problem" className="hidden hover:text-[var(--lp-blue)] sm:inline">Problem</a>
          <a href="#system" className="hidden hover:text-[var(--lp-blue)] sm:inline">System</a>
          <a href="#compare" className="hidden hover:text-[var(--lp-blue)] sm:inline">Compare</a>
          <Link href="/signup?login=1" className="hover:text-[var(--lp-blue)]">Log in</Link>
          <Link href="/signup" className="rounded-full bg-ink px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-ink/90">Start free</Link>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-[1200px] px-6 pt-14 pb-24 lg:px-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-xs">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: BLUE }} />
            A customer acquisition system for solo founders
          </div>
          <h1 className="mt-7 text-[clamp(52px,8.4vw,104px)] leading-[0.98] tracking-[-0.04em]">
            Turn Content<br />into <span style={{ color: BLUE }}>Customers.</span>
          </h1>
          <p className="mt-8 max-w-[640px] text-[17px] leading-relaxed text-muted">
            Content shouldn’t just be posts. It should bring in customers. Reframepost isn’t another AI writing tool: it starts with your business, plans your posts, then shows exactly which content brings visits, signups and sales.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className="rounded-xl px-6 py-3.5 text-sm font-semibold text-white hover:opacity-90" style={{ background: BLUE }}>Build my growth plan</Link>
            <a href="#system" className="rounded-xl border border-line bg-white px-6 py-3.5 text-sm font-semibold hover:border-ink/30">See how it works</a>
          </div>
        </section>

        {/* Problem */}
        <section id="problem" className="border-t border-line bg-white">
          <div className="mx-auto max-w-[1200px] px-6 py-24 lg:px-8">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: BLUE }}>The problem</div>
            <h2 className="mt-4 max-w-[760px] text-[clamp(32px,3.6vw,44px)] leading-[1.15] tracking-[-0.03em]">You keep posting. Customers don’t show up.</h2>
            <p className="mt-4 max-w-[720px] text-[15px] leading-relaxed text-muted">
              Most AI tools stop at the writing. Reframepost covers all five steps between a piece of content and a paying customer, from strategy to optimization.
            </p>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {problem.map(([label, copy], i) => (
                <article key={label} className="rounded-2xl bg-bg p-6">
                  <div className="text-xs text-muted">0{i + 1}</div>
                  <h3 className="mt-3 text-xl">{label}</h3>
                  <p className="mt-3 text-[13px] leading-relaxed text-muted">{copy}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* System */}
        <section id="system" className="bg-[#14151b] text-white">
          <div className="mx-auto max-w-[1200px] px-6 py-24 lg:px-8">
            <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#8ea2ff]">The system</div>
            <h2 className="mt-4 text-[clamp(32px,3.6vw,44px)] leading-[1.15] tracking-[-0.03em]">Not one-and-done.<br />A loop that compounds.</h2>
            <p className="mt-4 max-w-[720px] text-[15px] leading-relaxed text-white/70">
              Results feed straight back into your strategy, so every cycle is planned with real numbers instead of guesses.
            </p>
            <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {system.map(([label, copy], i) => (
                <article key={label} className={`rounded-2xl border border-white/10 bg-[#1b1d26] p-6 ${i === 4 ? "sm:col-span-2 lg:col-span-4" : ""}`}>
                  <div className="flex items-center justify-between">
                    <span className="font-display text-3xl font-bold text-[#8ea2ff]">0{i + 1}</span>
                    <span className="text-white/40"><Arrow /></span>
                  </div>
                  <h3 className="mt-5 text-lg">{label}</h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-white/65">{copy}</p>
                </article>
              ))}
            </div>
            <div className="mt-8 flex items-center gap-3 rounded-2xl border border-[#2E5BFF]/40 px-6 py-4 text-sm text-white/85">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v2.6h-2.6" /></svg>
              Your results feed the next cycle: each new weekly plan is generated with your latest tracked numbers.
            </div>
            <p className="mt-10 text-xs text-white/60">
              <span className="font-semibold text-white">Coming soon</span> · One-click Polar, Gumroad and Stripe connections to track purchases without code. Today you can record purchases manually or send them from your server.
            </p>
          </div>
        </section>

        {/* Compare */}
        <section id="compare" className="mx-auto max-w-[1200px] px-6 py-24 lg:px-8">
          <div className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: BLUE }}>Why Reframepost</div>
          <h2 className="mt-4 text-[clamp(32px,3.6vw,44px)] leading-[1.15] tracking-[-0.03em]">How it differs from AI writing tools</h2>
          <div className="mt-12 grid gap-5 md:grid-cols-2">
            <div className="rounded-2xl bg-[#e9e9e4] p-8">
              <div className="text-sm font-semibold text-muted">Typical AI writing tool</div>
              <ul className="mt-5 space-y-4 text-sm text-muted">
                {typical.map((x) => <li key={x} className="flex gap-3"><span aria-hidden="true">—</span>{x}</li>)}
              </ul>
            </div>
            <div className="rounded-2xl border bg-white p-8" style={{ borderColor: BLUE }}>
              <div className="text-sm font-semibold" style={{ color: BLUE }}>Reframepost</div>
              <ul className="mt-5 space-y-4 text-sm">
                {ours.map((x) => <li key={x} className="flex gap-3"><span aria-hidden="true" style={{ color: BLUE }}>✓</span>{x}</li>)}
              </ul>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section id="pricing" className="mx-auto max-w-[1200px] px-6 pb-24 lg:px-8">
          <div className="rounded-3xl px-6 py-20 text-center text-white" style={{ background: BLUE }}>
            <h2 className="text-[clamp(40px,4.8vw,60px)] leading-[1.05] tracking-[-0.03em]">Stop posting.<br />Start acquiring.</h2>
            <p className="mx-auto mt-6 max-w-[520px] text-[15px] leading-relaxed text-white/90">
              Sign up free with Google, fill in your business profile and get your first customer acquisition plan in minutes.
            </p>
            <div className="mx-auto mt-8 flex max-w-[560px] flex-col gap-3 sm:flex-row">
              <div className="flex flex-1 items-center rounded-xl bg-white px-5 py-3.5 text-left text-sm text-muted">Free growth plan · No card needed</div>
              <Link href="/signup" className="rounded-xl bg-ink px-6 py-3.5 text-sm font-semibold text-white hover:bg-ink/90">Get my free plan</Link>
            </div>
            <p className="mt-5 text-xs text-white/80">Upgrade anytime: $49 once for lifetime access. No subscription, 30-day refund.</p>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 border-t border-line px-6 py-8 text-xs text-muted lg:px-8">
        <span>© 2026 Reframepost · Chain Labs</span>
        <nav className="flex flex-wrap gap-5">
          <Link href="/about">About</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <a href={FOUNDER_X} target="_blank" rel="noreferrer">X</a>
        </nav>
        <span>reframepost.net</span>
      </footer>
    </div>
  );
}
