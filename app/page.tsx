import Link from "next/link";
import Script from "next/script";
import Logo from "@/components/Logo";
import Demo from "@/components/Demo";
import ProcessClip from "@/components/ProcessClip";
import { COMPANY, SUPPORT_EMAIL } from "@/lib/site";

// ---- Content still to be filled in. A section (or block) whose content is empty is not rendered. ----
/** Optional real screen recording (mp4/webm, silent). Empty = the drawn ProcessClip plays instead. */
const VIDEO_URL = "";
/** 2-3 real customer posts on X, as full post URLs (https://x.com/<user>/status/<id>). */
const CUSTOMER_POSTS: string[] = [];
/** 3 real tweets and the real Reframe output for each. */
const GALLERY: { x: string; linkedin: string }[] = [];
/** Public changelog. Newest first. Fill with real releases: { date: "Dec 9, 2026", tag: "v0.4", title: "..." } */
const CHANGELOG: { date: string; tag: string; title: string }[] = [];
/** Founder's X profile URL. Without it the name shows without a link. */
const FOUNDER_X = "https://x.com/chainlabstory";

// ---- Copy ----
const ASK_PROMPT = encodeURIComponent(
  "What is Reframe (reframepost.site)? It turns your best tweets into LinkedIn posts and schedules them. Is it worth $49 one-time for someone who builds in public on X?",
);
const askAi: [string, string][] = [
  ["ChatGPT", `https://chatgpt.com/?q=${ASK_PROMPT}`],
  ["Claude", `https://claude.ai/new?q=${ASK_PROMPT}`],
  ["Perplexity", `https://www.perplexity.ai/search?q=${ASK_PROMPT}`],
  ["Grok", `https://grok.com/?q=${ASK_PROMPT}`],
];
const trust = ["Official LinkedIn API", "Nothing posts without your OK", "Pay once, no subscription", "30-day refund"];
const why = [
  ["Your best ideas die on X", "A tweet that did well gets a day of attention. Then it's buried, and LinkedIn never sees it."],
  ["Rewriting feels like starting over", "Different audience, different length, different hook. So most people just don't do it."],
  ["The tools want a subscription", "Monthly plans full of features you'll never touch, just to repost what you already wrote."],
];
const what = [
  ["You post on X", "Keep building in public where you already are. Nothing changes there."],
  ["Reframe picks and rewrites", "Your top tweets from the last 7 days, ranked, then reframed for LinkedIn in your own words."],
  ["LinkedIn runs on schedule", "Approve the draft and it goes out at the right time. Your LinkedIn grows while you build."],
];
const features = [
  ["Top tweets, auto-picked", "Reframe ranks your recent posts so you start from what already worked."],
  ["Five LinkedIn formats", "Story, Insight, List, Contrarian, Short. Pick the one that fits the idea."],
  ["Approval-first scheduling", "Every post waits for your OK, then publishes from a queue you control."],
  ["Hook Checker", "Score the first lines before “…see more” cuts them off. Free to use."],
];
const steps = [
  ["01", "Connect your accounts", "One-time setup", ["Link X and LinkedIn", "Reframe only reads your own posts"]],
  ["02", "Pick a proven tweet", "Every day", ["Top posts from the last 7 days", "Already ranked for you"]],
  ["03", "Approve and schedule", "Before it posts", ["Edit anything you like", "Nothing goes out until you approve"]],
] as const;
const withChatGpt = ["Find a good tweet.", "Write a prompt.", "Fix the tone.", "Open LinkedIn.", "Paste.", "Remember to post at the right time."];
const withReframe = ["Pick a tweet.", "Approve it.", "It goes out on schedule."];
const perks = ["Unlimited scheduled LinkedIn posts", "50 reframes a day, AI included", "Best tweets from X picked for you", "All future updates", "30-day refund, no questions"];
const guarantees = [
  ["Official API", "Posts through LinkedIn's official API."],
  ["Approval first", "No auto-DMs, no auto-connects."],
  ["Future updates", "Every new feature, included."],
  ["30-day refund", "Full refund, no questions asked."],
];
const faqGroups: [string, [string, string][]][] = [
  ["Before you buy", [
    ["Is it a subscription?", "No. You pay once."],
    ["What if I don't like it?", "Full refund within 30 days, no questions asked."],
    ["Can I try it first?", "Yes. Paste a tweet in the demo above. No login needed."],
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

function TryButton({ dark = false }: { dark?: boolean }) {
  return <a href="#try" className={`btn btn-lg ${dark ? "!text-ink" : "btn-dark"}`}>Try it on your tweet</a>;
}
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
      {/* Promo bar */}
      <div className="bg-ink px-6 py-2 text-center text-xs text-white">
        Lifetime deal: <b>$49 one-time</b>, no subscription. <a href="#pricing" className="underline underline-offset-2">See what&apos;s included →</a>
      </div>

      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-6 text-sm text-muted">
          <a href="#features" className="hidden md:block">Features</a>
          <a href="#how" className="hidden md:block">How it works</a>
          <Link href="/hook-checker" className="hidden sm:block">Hook Checker</Link>
          <a href="#pricing" className="hidden sm:block">Pricing</a>
          <Link href="/signup?login=1">Log in</Link>
          <Link href="/signup" className="btn btn-dark !py-2">Get Reframe</Link>
        </nav>
      </header>

      {/* 1. Hero: headline, two CTAs, Ask AI row, then the product itself as the visual */}
      <section className="px-6 pb-10 pt-10 text-center">
        <div className="chip border border-line bg-white text-muted">Built in public, for people who build in public</div>
        <h1 className="mx-auto mt-5 max-w-3xl text-5xl sm:text-6xl">Turn your best tweets into LinkedIn posts</h1>
        <p className="mx-auto mt-5 max-w-lg text-base text-muted">Your ideas already worked on X. Reframe rewrites them for LinkedIn. You approve, it posts on schedule.</p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <TryButton />
          <Link href="/signup" className="btn btn-lg">Get lifetime — $49</Link>
        </div>
        <p className="mt-3 text-xs text-muted">No login needed to try. Nothing posts without your OK.</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-muted">
          <span>Ask AI about Reframe:</span>
          {askAi.map(([name, href]) => (
            <a key={name} href={href} target="_blank" rel="noreferrer" className="chip border border-line bg-white !font-medium text-ink hover:border-ink/30">{name}</a>
          ))}
        </div>
      </section>
      <Demo />

      {/* 2. Trust strip (facts only) */}
      <section className="mx-auto mt-12 max-w-6xl px-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {trust.map((t) => (
            <div key={t} className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-white px-4 py-3 text-xs font-semibold">
              <span className="text-brand">✓</span>{t}
            </div>
          ))}
        </div>
      </section>

      {/* 3. Why Reframe exists */}
      <section className="mx-auto mt-24 max-w-6xl px-6">
        <Head eyebrow="Why Reframe" title="Your LinkedIn is empty because your X is working" />
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {why.map(([t, d]) => (
            <div key={t} className="card !rounded-2xl p-6"><h3 className="text-lg">{t}</h3><p className="mt-2 text-sm leading-relaxed text-muted">{d}</p></div>
          ))}
        </div>
      </section>

      {/* 4. What Reframe does */}
      <section className="mx-auto mt-24 max-w-6xl px-6">
        <Head eyebrow="What it does" title="One idea, two audiences" sub="You keep posting on X. Reframe turns the winners into LinkedIn posts." />
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {what.map(([t, d], i) => (
            <div key={t} className={`card !rounded-2xl p-6 ${i === 1 ? "border-brand/40 bg-blue-50/50" : ""}`}>
              <div className="text-[11px] font-semibold text-brand">{["X", "Reframe", "LinkedIn"][i]}</div>
              <h3 className="mt-3 text-lg">{t}</h3><p className="mt-2 text-sm leading-relaxed text-muted">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Features */}
      <section id="features" className="mx-auto mt-24 max-w-6xl px-6">
        <Head eyebrow="Features" title="Everything after the rewrite, handled" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(([t, d]) => (
            <div key={t} className="card !rounded-2xl p-5"><h3 className="text-base">{t}</h3><p className="mt-2 text-xs leading-relaxed text-muted">{d}</p></div>
          ))}
        </div>
        <div className="mt-4 text-sm"><Link href="/hook-checker" className="font-semibold text-brand underline">Try the free Hook Checker →</Link></div>
      </section>

      {/* 6. How it works */}
      <section id="how" className="mx-auto mt-24 max-w-6xl px-6">
        <Head eyebrow="How it works" title="From tweet to LinkedIn in three steps" />
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {steps.map(([n, t, when, bullets]) => (
            <div key={n} className="card !rounded-2xl p-6">
              <div className="flex items-center justify-between">
                <span className="font-display text-3xl font-bold text-brand">{n}</span>
                <span className="chip bg-black/5 !px-2.5 !py-0.5 text-[10px] text-muted">{when}</span>
              </div>
              <h3 className="mt-4 text-lg">{t}</h3>
              <ul className="mt-3 space-y-1.5 text-xs text-muted">{bullets.map((b) => <li key={b}>• {b}</li>)}</ul>
            </div>
          ))}
        </div>
      </section>

      {/* 7. Video: the whole flow in one silent, looping clip. A real recording in VIDEO_URL replaces it. */}
      <section className="mx-auto mt-24 max-w-4xl px-6">
        <Head center title="Watch a tweet become a LinkedIn post" sub="Pick a tweet, approve the rewrite, and it posts on schedule." />
        <div className="mt-8">
          {VIDEO_URL ? <video className="w-full rounded-[28px] border border-line" src={VIDEO_URL} autoPlay muted loop playsInline preload="metadata" /> : <ProcessClip />}
        </div>
      </section>

      {/* 8. Gallery (hidden until there are real examples) */}
      {GALLERY.length > 0 && (
        <section className="mx-auto mt-24 max-w-6xl px-6">
          <Head title="Same idea. LinkedIn frame." sub="Real tweets on the left. What Reframe made on the right." />
          <div className="mt-8 space-y-4">
            {GALLERY.map((g, i) => (
              <div key={i} className="card grid gap-0 overflow-hidden !rounded-2xl md:grid-cols-2">
                <div className="border-b border-line p-5 md:border-b-0 md:border-r"><div className="text-[11px] font-semibold uppercase tracking-wider text-muted">On X</div><p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{g.x}</p></div>
                <div className="bg-blue-50/50 p-5"><div className="text-[11px] font-semibold uppercase tracking-wider text-brand">On LinkedIn</div><p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{g.linkedin}</p></div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 9. Compare */}
      <section id="compare" className="mx-auto mt-24 max-w-6xl px-6">
        <Head eyebrow="Compare" title="Why not just use ChatGPT?" sub="You can. Here's what you'd do every time." />
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <div className="card !rounded-2xl p-6">
            <h3 className="text-lg">With ChatGPT</h3>
            <ol className="mt-4 space-y-2 text-sm text-muted">{withChatGpt.map((x, i) => <li key={x} className="flex gap-3"><span className="w-4 shrink-0 font-semibold">{i + 1}</span>{x}</li>)}</ol>
          </div>
          <div className="card !rounded-2xl border-brand/40 bg-blue-50/50 p-6">
            <h3 className="text-lg text-brand">With Reframe</h3>
            <ol className="mt-4 space-y-2 text-sm font-semibold">{withReframe.map((x, i) => <li key={x} className="flex gap-3"><span className="w-4 shrink-0 text-brand">{i + 1}</span>{x}</li>)}</ol>
          </div>
        </div>
        <p className="mt-6 text-base font-semibold">The rewriting is the easy part. Reframe handles the rest.</p>
      </section>

      {/* 10. Changelog (hidden until filled with real releases) */}
      {CHANGELOG.length > 0 && (
        <section id="updates" className="mx-auto mt-24 max-w-6xl px-6">
          <Head eyebrow="Built in public" title={`${CHANGELOG.length} updates shipped so far`} sub="Lifetime means every one of these, and every one after." />
          <div className="card mt-8 divide-y divide-line !rounded-2xl">
            {CHANGELOG.map((c) => (
              <div key={c.tag + c.title} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <span className="w-24 shrink-0 text-xs text-muted">{c.date}</span>
                <span className="chip bg-blue-50 !px-2 !py-0.5 text-[10px] text-brand">{c.tag}</span>
                <span>{c.title}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 11. Pricing */}
      <section id="pricing" className="mt-24 border-y border-line bg-white py-16">
        <div className="mx-auto max-w-6xl px-6">
          <Head center eyebrow="Pricing" title="Pay once. Use it forever." sub="One plan, one payment. If it doesn't earn its place in 30 days, you get your money back." />
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {["Lifetime access", "No subscription", "Secure checkout"].map((b) => <span key={b} className="chip border border-line bg-bg text-muted">{b}</span>)}
          </div>
          <div className="mx-auto mt-8 max-w-md rounded-3xl border-2 border-ink bg-white p-6">
            <div className="flex items-center justify-between text-sm"><b>Lifetime</b><span className="chip bg-ink !px-2.5 !py-0.5 text-[9px] uppercase text-white">No subscription</span></div>
            <div className="mt-5 flex items-end gap-2"><span className="font-display text-5xl font-bold">$49</span><span className="pb-1.5 text-xs text-muted">one-time</span></div>
            <ul className="mt-5 space-y-2 text-xs text-muted">{perks.map((x) => <li key={x}>• {x}</li>)}</ul>
            <Link href="/signup" className="btn btn-blue btn-lg mt-6 w-full !text-sm">Get lifetime access — $49</Link>
          </div>
          <div className="mx-auto mt-8 grid max-w-4xl grid-cols-2 gap-3 md:grid-cols-4">
            {guarantees.map(([t, d]) => (
              <div key={t} className="rounded-2xl border border-line bg-bg p-4 text-center"><div className="text-sm font-semibold">{t}</div><p className="mt-1 text-[11px] text-muted">{d}</p></div>
            ))}
          </div>
          <p className="mt-6 text-center text-[11px] text-muted">Payments handled securely by Polar, merchant of record.</p>
        </div>
      </section>

      {/* 12. Founder note + real customer posts */}
      <section className="mx-auto mt-24 max-w-3xl px-6">
        <Head title="Why I made Reframe" />
        <blockquote className="mt-6 text-lg leading-relaxed text-[#3F444C]">
          &ldquo;I build in public on X. The posts that did well there never made it to LinkedIn, because rewriting them felt like starting over. The tools I found wanted a monthly subscription for features I&apos;d never use. So I made the one I wanted: take what already worked, reframe it, schedule it, move on.&rdquo;
        </blockquote>
        <p className="mt-4 text-sm font-semibold">
          {FOUNDER_X ? <a className="text-brand underline" href={FOUNDER_X} target="_blank" rel="noreferrer">Jinwoo</a> : "Jinwoo"}, <span className="font-normal text-muted">maker of Reframe</span>
        </p>
      </section>
      {CUSTOMER_POSTS.length > 0 && (
        <section className="mx-auto mt-12 max-w-6xl px-6">
          <div className="grid gap-4 md:grid-cols-3">
            {CUSTOMER_POSTS.map((url) => <blockquote key={url} className="twitter-tweet"><a href={url}>{url}</a></blockquote>)}
          </div>
          <Script src="https://platform.twitter.com/widgets.js" strategy="lazyOnload" />
        </section>
      )}

      {/* 13. FAQ, grouped */}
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

      {/* 14. Closing CTA */}
      <section className="mx-auto mt-16 max-w-6xl px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-ink px-8 py-12 text-white sm:flex-row sm:items-center sm:px-10">
          <div>
            <h2 className="max-w-sm text-3xl">Your next LinkedIn post is already on X</h2>
            <p className="mt-2 text-sm text-white/60">$49 once. 30-day refund.</p>
          </div>
          <TryButton dark />
        </div>
      </section>

      {/* 15. Footer with link columns */}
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
