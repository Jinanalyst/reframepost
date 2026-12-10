import Link from "next/link";
import Script from "next/script";
import Logo from "@/components/Logo";
import Demo from "@/components/Demo";
import ProcessClip from "@/components/ProcessClip";

// ---- Content still to be filled in. A section (or block) whose content is empty is not rendered. ----
/** Optional real screen recording (mp4/webm, silent). Empty = the drawn ProcessClip plays instead. */
const VIDEO_URL = "";
/** 2-3 real customer posts on X, as full post URLs (https://x.com/<user>/status/<id>). */
const CUSTOMER_POSTS: string[] = [];
/** 3 real tweets and the real Reframe output for each. */
const GALLERY: { x: string; linkedin: string }[] = [];
/** Founder's X profile URL. Without it the name shows without a link. */
const FOUNDER_X = "https://x.com/chainlabstory";

const steps = [
  ["01", "Connect your accounts", "Link X and LinkedIn. Reframe only reads your own posts."],
  ["02", "Pick a proven tweet", "Your top posts from the last 7 days, already ranked."],
  ["03", "Approve and schedule", "Edit anything you like. Nothing goes out until you approve it."],
];
const withChatGpt = ["Find a good tweet.", "Write a prompt.", "Fix the tone.", "Open LinkedIn.", "Paste.", "Remember to post at the right time."];
const withReframe = ["Pick a tweet.", "Approve it.", "It goes out on schedule."];
const faq = [
  ["Will it post without asking me?", "No. You approve every post before it's scheduled."],
  ["Is it a subscription?", "No. You pay once."],
  ["Will it sound like AI?", "It starts from your own words, and you can edit every post before it goes out."],
  ["Is my LinkedIn account safe?", "Reframe posts through LinkedIn's official API. No auto-DMs, no auto-connects."],
  ["Does it work with threads?", "Yes. Paste the whole thread."],
  ["What if my tweets don't get much engagement?", "You can paste any tweet you want to reuse."],
  ["What if I don't like it?", "Full refund within 30 days, no questions asked."],
];
const perks = ["Unlimited scheduled LinkedIn posts", "50 reframes a day, AI included", "Best tweets from X picked for you", "All future updates", "30-day refund, no questions"];

function TryButton({ dark = false }: { dark?: boolean }) {
  return <a href="#try" className={`btn btn-lg ${dark ? "!text-ink" : "btn-dark"}`}>Try it on your tweet</a>;
}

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

      {/* 1. Hero */}
      <section className="px-6 pb-10 pt-10 text-center">
        <h1 className="mx-auto max-w-3xl text-5xl sm:text-6xl">Turn your best tweets into LinkedIn posts</h1>
        <p className="mx-auto mt-5 max-w-lg text-base text-muted">Your ideas already worked on X. Reframe rewrites them for LinkedIn. You approve, it posts on schedule.</p>
        <div className="mt-7"><TryButton /></div>
        <p className="mt-3 text-xs text-muted">No login needed to try. Nothing posts without your OK.</p>
      </section>
      <Demo />

      {/* 3. How it works */}
      <section id="how" className="mx-auto mt-24 max-w-6xl px-6">
        <div className="eyebrow !text-[10px]">How it works</div>
        <h2 className="mt-3 max-w-md text-4xl">From tweet to LinkedIn in three steps</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {steps.map(([n, t, d]) => (
            <div key={n} className="card !rounded-2xl p-5"><div className="text-[11px] font-semibold text-brand">{n}</div><h3 className="mt-4 text-lg">{t}</h3><p className="mt-2 text-xs leading-relaxed text-muted">{d}</p></div>
          ))}
        </div>
      </section>

      {/* Video: the whole flow in one silent, looping clip. A real recording in VIDEO_URL replaces it. */}
      <section className="mx-auto mt-24 max-w-4xl px-6">
        <h2 className="text-center text-4xl">Watch a tweet become a LinkedIn post</h2>
        <p className="mt-3 text-center text-sm text-muted">Pick a tweet, approve the rewrite, and it posts on schedule.</p>
        <div className="mt-8">
          {VIDEO_URL ? <video className="w-full rounded-[28px] border border-line" src={VIDEO_URL} autoPlay muted loop playsInline preload="metadata" /> : <ProcessClip />}
        </div>
        {CUSTOMER_POSTS.length > 0 && (<>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {CUSTOMER_POSTS.map((url) => <blockquote key={url} className="twitter-tweet"><a href={url}>{url}</a></blockquote>)}
          </div>
          <Script src="https://platform.twitter.com/widgets.js" strategy="lazyOnload" />
        </>)}
      </section>

      {/* 4. Gallery (hidden until there are real examples) */}
      {GALLERY.length > 0 && (
        <section className="mx-auto mt-24 max-w-6xl px-6">
          <h2 className="text-4xl">Same idea. LinkedIn frame.</h2>
          <p className="mt-3 text-sm text-muted">Real tweets on the left. What Reframe made on the right.</p>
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

      {/* 5. Biggest doubt */}
      <section className="mx-auto mt-24 max-w-6xl px-6">
        <h2 className="text-4xl">Why not just use ChatGPT?</h2>
        <p className="mt-3 text-sm text-muted">You can. Here&apos;s what you&apos;d do every time.</p>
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

      {/* 6. Founder note */}
      <section className="mx-auto mt-24 max-w-3xl px-6">
        <h2 className="text-4xl">Why I made Reframe</h2>
        <blockquote className="mt-6 text-lg leading-relaxed text-[#3F444C]">
          &ldquo;I build in public on X. The posts that did well there never made it to LinkedIn, because rewriting them felt like starting over. The tools I found wanted a monthly subscription for features I&apos;d never use. So I made the one I wanted: take what already worked, reframe it, schedule it, move on.&rdquo;
        </blockquote>
        <p className="mt-4 text-sm font-semibold">
          {FOUNDER_X ? <a className="text-brand underline" href={FOUNDER_X} target="_blank" rel="noreferrer">Jinwoo</a> : "Jinwoo"}, <span className="font-normal text-muted">maker of Reframe</span>
        </p>
      </section>

      {/* 7. Pricing (unchanged) */}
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

      {/* 8. FAQ and closing CTA */}
      <section id="faq" className="mx-auto mt-24 max-w-3xl px-6">
        <h2 className="text-4xl">Questions</h2>
        <div className="mt-8 divide-y divide-line border-y border-line">
          {faq.map(([q, a]) => (
            <details key={q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold">{q}<span aria-hidden="true" className="text-muted transition group-open:rotate-45">+</span></summary>
              <p className="mt-2 text-sm text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-6xl px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-ink px-8 py-12 text-white sm:flex-row sm:items-center sm:px-10">
          <h2 className="max-w-sm text-3xl">Your next LinkedIn post is already on X</h2>
          <TryButton dark />
        </div>
      </section>

      <footer className="mx-auto mt-16 flex max-w-6xl justify-between border-t border-line px-6 py-8 text-[11px] text-muted">
        <span>© 2026 Reframe · reframepost.site</span><span>Built in public on <a className="text-brand underline" href={FOUNDER_X || "https://x.com"}>X</a></span>
      </footer>
    </>
  );
}
