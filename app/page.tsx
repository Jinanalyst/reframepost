import Link from "next/link";
import "./landing.css";
import Logo from "@/components/Logo";
import Demo from "@/components/Demo";
import AgentGuide from "@/components/AgentGuide";
import { summary } from "@/lib/discovery";
import { COMPANY, SITE, SUPPORT_EMAIL } from "@/lib/site";

const FOUNDER_X = "https://x.com/chainlabstory";

/**
 * Built-in-public numbers. Fill these in with real figures from the founder's LinkedIn;
 * the stat cards stay hidden until both follower counts are set, so nothing made up is ever shown.
 */
const FOLLOWERS: { before: number | null; after: number | null; week: number | null } = { before: null, after: null, week: null };

const perks = [
  "Top-tweet picker for your X account",
  "Voice DNA trained on your own posts",
  "Unlimited LinkedIn drafts",
  "Approval queue and LinkedIn scheduling",
  "All future updates",
  "30-day refund, no questions",
];

const faq: [string, string][] = [
  ["Will it post without asking me?", "Never. Every draft waits in your queue until you approve it."],
  ["How is this different from Taplio?", "Taplio helps you write new LinkedIn content. Reframe is for founders who already write on X and want that work to reach LinkedIn too."],
  ["What if the draft doesn't sound like me?", "Edit it. After every five edits you approve, Voice DNA updates wherever your changes agree."],
  ["Is it a subscription?", "No. You pay $100 once. Full refund within 30 days, no questions asked."],
  ["Is my LinkedIn account safe?", "Reframe posts through LinkedIn's official API. No auto-DMs, no auto-connects."],
];

const title = "Reframe — Turn your best tweets into LinkedIn posts";
const description = "For B2B SaaS founders. Reframe finds your best-performing tweets, rewrites them for LinkedIn in your own voice, and queues them for one-click approval.";
export const metadata = { title, description, alternates: { canonical: "/" }, openGraph: { title, description, type: "website", siteName: "Reframe" }, twitter: { card: "summary_large_image", title, description } };

const publisher = { "@id": SITE + "/#organization" };
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      ...publisher, "@type": "Organization", name: "Chain Labs", legalName: COMPANY,
      alternateName: "체인랩스", url: SITE, email: SUPPORT_EMAIL, sameAs: [FOUNDER_X],
      description: "Chain Labs operates Reframe, which turns founders' best tweets into LinkedIn posts.",
      founder: { "@type": "Person", name: "@chainlabstory", sameAs: [FOUNDER_X] },
      contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: SUPPORT_EMAIL, url: SITE + "/contact" },
    },
    { "@type": "WebSite", name: "Reframe", url: SITE, description: summary, publisher },
    {
      "@type": "SoftwareApplication", name: "Reframe", url: SITE, publisher,
      description: summary, applicationCategory: "BusinessApplication", operatingSystem: "Web",
      offers: [{ "@type": "Offer", name: "Lifetime access", price: 100, priceCurrency: "USD" }],
    },
    {
      "@type": "FAQPage", url: SITE + "/#faq",
      mainEntity: faq.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })),
    },
  ],
};

function Head({ eyebrow, title, sub, center = false }: { eyebrow?: string; title: React.ReactNode; sub?: string; center?: boolean }) {
  return (
    <div className={center ? "text-center" : ""}>
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <h2 className={`mt-3 text-4xl leading-tight sm:text-[42px] ${center ? "mx-auto max-w-2xl" : "max-w-2xl"}`}>{title}</h2>
      {sub && <p className={`mt-4 text-base text-muted ${center ? "mx-auto max-w-lg" : "max-w-lg"}`}>{sub}</p>}
    </div>
  );
}

function Hero() {
  return (
    <section className="hero">
      <div>
        <div className="eyebrow flex items-center gap-3"><span className="h-0.5 w-8 bg-brand" />For B2B SaaS founders</div>
        <h1>Your tweets already won. Now let them <span className="text-brand">sell on LinkedIn.</span></h1>
        <p className="max-w-lg text-lg leading-relaxed text-muted">
          Your buyers scroll LinkedIn, not X. Reframe finds your best-performing tweets, rewrites them in your own voice,
          and queues them for one-click approval. No AI slop. No new writing habit.
        </p>
        <div className="mt-8">
          <label htmlFor="hero-tweet" className="text-sm font-semibold">See it on your own posts. No signup.</label>
          <form action="/#try" method="get" className="try-form mt-3">
            <input id="hero-tweet" name="tweet" className="field !rounded-full !py-3" maxLength={500} required minLength={10} placeholder="Paste one of your tweets…" />
            <button className="btn btn-blue btn-lg whitespace-nowrap">Write my LinkedIn post</button>
          </form>
          <p className="mt-3 text-xs text-muted">Up to 5 free drafts a day, no login or card. Nothing gets posted.</p>
        </div>
      </div>

      <div className="stage" aria-label="Example: a tweet rewritten as a LinkedIn draft">
        <div className="post post-x">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="text-base">𝕏</span> On X · @founder
            <span className="tag ml-auto bg-amber-50 text-amber-800">Top 5 this month</span>
          </div>
          <p className="mt-2">We cut onboarding from 9 steps to 3. Activation didn&rsquo;t move. Turns out nobody quit at step 7 — they quit before step 1 because the value wasn&rsquo;t obvious.</p>
        </div>
        <div className="post post-in">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span className="rounded bg-brand px-1 font-sans text-base font-bold leading-5 text-white">in</span>
            LinkedIn draft · Tue 9:00
            <span className="tag ml-auto bg-emerald-50 text-emerald-800">In your voice</span>
          </div>
          <div className="mt-3 space-y-3">
            <p className="text-base font-bold leading-snug">We cut onboarding from 9 steps to 3. Activation stayed flat.</p>
            <p>The lesson: users weren&rsquo;t dropping at step 7. They were leaving before step 1, because they couldn&rsquo;t see why the product mattered to them.</p>
            <p>Shorter flows don&rsquo;t fix a value problem. Clearer promises do.</p>
          </div>
          <div className="mt-5 flex gap-2 border-t border-line pt-4">
            <span className="btn btn-blue !px-4 !py-2 !text-xs">Approve &amp; schedule</span>
            <span className="btn !px-4 !py-2 !text-xs">Edit</span>
            <span className="ml-auto self-center text-[11px] text-muted">Example</span>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <AgentGuide />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
      <header className="mast">
        <Logo />
        <nav className="hidden items-center gap-8 text-sm text-muted md:flex">
          <a href="#how">How it works</a>
          <a href="#why">Why Reframe</a>
          <a href="#pricing">Pricing</a>
        </nav>
        <div className="flex items-center gap-3 text-sm sm:gap-6">
          <Link href="/signup?login=1">Sign in</Link>
          <a href="#try" className="btn btn-dark !px-3 sm:!px-5">Try free demo</a>
        </div>
      </header>

      <main>
        <Hero />

        {/* Problem */}
        <section id="why" className="scroll-mt-6 border-y border-line bg-white">
          <div className="mx-auto max-w-6xl px-6 py-20">
            <Head title={<>You think out loud on X.<br />Your pipeline lives on LinkedIn.</>} />
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {[
                ["No time", "You're shipping, selling and hiring. A second content channel never makes the list."],
                ["Copy-paste flops", "A 280-character tweet looks thin on LinkedIn. The format and the audience are different."],
                ["ChatGPT sounds like ChatGPT", "Buyers spot generic AI posts instantly. That costs you trust, not just reach."],
              ].map(([h, p]) => (
                <article key={h} className="rounded-3xl border border-line bg-bg p-7">
                  <h3 className="text-xl">{h}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-muted">{p}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="mx-auto max-w-6xl scroll-mt-6 px-6 py-20">
          <Head eyebrow="How it works" title="Three steps. About two minutes a week." />
          <ol className="mt-10 grid gap-4 md:grid-cols-3">
            {[
              ["Pick the winners", "Connect X. Reframe ranks your posts by engagement and surfaces the ones your audience already proved they want."],
              ["Write in your voice", "Voice DNA learns how you write: sentence length, the words you use, the words you never use. Every draft starts from you, not a template."],
              ["Approve, then it posts", "Nothing goes live without your OK. Approve, tweak or skip each draft, and Reframe schedules it on LinkedIn."],
            ].map(([h, p], i) => (
              <li key={h} className="card p-7">
                <span className="font-display text-sm font-bold text-brand">0{i + 1}</span>
                <h3 className="mt-6 text-xl">{h}</h3>
                <p className="mt-3 text-sm leading-relaxed text-muted">{p}</p>
              </li>
            ))}
          </ol>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="rounded-3xl border border-line p-7">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">Pasting into ChatGPT</div>
              <p className="mt-3 leading-relaxed text-muted">You pick the tweet. You write the prompt. You fix the tone. You remember to post. Every single week.</p>
            </div>
            <div className="rounded-3xl bg-ink p-7 text-white">
              <div className="text-xs font-semibold uppercase tracking-wider text-blue-300">Reframe</div>
              <p className="mt-3 leading-relaxed text-slate-200">Your best tweets are picked for you, drafted in your voice, and queued. You spend two minutes approving. That&rsquo;s the whole job.</p>
            </div>
          </div>
        </section>

        {/* Live demo (hero form lands here with ?tweet=) */}
        <div className="border-y border-line bg-white"><Demo /></div>

        {/* Built in public */}
        <section className="mx-auto max-w-6xl px-6 py-20">
          <Head eyebrow="Built in public" title="I run my own LinkedIn on Reframe. Here are the numbers." />
          <p className="mt-4 max-w-xl text-muted">
            Every post on my LinkedIn started as a tweet. I share the results weekly on X at{" "}
            <a href={FOUNDER_X} target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">@chainlabstory</a>.
          </p>
          {FOLLOWERS.before !== null && FOLLOWERS.after !== null ? (
            <div className="mt-8 grid max-w-2xl gap-4 sm:grid-cols-2">
              <div className="card p-7">
                <div className="font-display text-5xl font-bold">{FOLLOWERS.before.toLocaleString("en-US")}</div>
                <div className="mt-2 text-sm text-muted">LinkedIn followers, week 0</div>
              </div>
              <div className="card border-brand/40 p-7">
                <div className="font-display text-5xl font-bold text-brand">{FOLLOWERS.after.toLocaleString("en-US")}</div>
                <div className="mt-2 text-sm text-muted">LinkedIn followers{FOLLOWERS.week !== null ? `, week ${FOLLOWERS.week}` : ", today"}</div>
              </div>
            </div>
          ) : (
            <a href={FOUNDER_X} target="_blank" rel="noreferrer" className="btn mt-8">See this week&rsquo;s numbers on X →</a>
          )}
        </section>

        {/* Pricing */}
        <section id="pricing" className="mx-auto max-w-3xl scroll-mt-6 px-5">
          <div className="rounded-3xl bg-ink p-8 text-white sm:p-12">
            <h2 className="text-4xl">Pay once. No subscription to cancel.</h2>
            <div className="mt-6 flex items-end gap-3">
              <span className="font-display text-6xl font-bold">$100</span>
              <span className="pb-2 text-sm text-slate-300">one-time · lifetime access</span>
            </div>
            <ul className="my-8 grid gap-3 border-t border-white/20 pt-6 text-sm sm:grid-cols-2">
              {perks.map((x) => <li key={x}><span className="mr-3 text-blue-300">✓</span>{x}</li>)}
            </ul>
            <div className="flex flex-wrap items-center gap-5">
              <Link href="/signup?paywall=1" className="btn btn-blue btn-lg">Get Reframe for $100 →</Link>
              <a href="#try" className="text-sm font-semibold text-white/90 hover:underline">Try the free demo first</a>
            </div>
            <p className="mt-5 text-xs text-slate-400">Secure checkout by Polar.</p>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto mt-24 max-w-3xl px-6">
          <Head title="Questions" />
          <div className="mt-6 divide-y divide-line border-y border-line">
            {faq.map(([q, a]) => (
              <details key={q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold">{q}<span aria-hidden="true" className="text-muted transition group-open:rotate-45">+</span></summary>
                <p className="mt-2 text-sm text-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer className="mx-auto mt-24 flex max-w-6xl flex-wrap items-center justify-between gap-4 border-t border-line px-6 py-8 text-xs text-muted">
        <span>© 2026 Chain Labs · reframepost.net</span>
        <nav className="flex gap-6">
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/contact">Contact</Link>
        </nav>
      </footer>
    </>
  );
}
