import type { Metadata } from "next";
import Link from "next/link";
import Logo from "@/components/Logo";
import HookChecker from "@/components/HookChecker";

const title = "Free Tweet Hook Checker – Score Your Tweet's First Line | Reframe";
const description = "Paste a tweet draft. Get a free hook score out of 100, what's holding your first line back, and three stronger first lines. No login.";

export const metadata: Metadata = {
  title, description,
  alternates: { canonical: "/hook-checker" },
  openGraph: { title, description, url: "/hook-checker", type: "website", siteName: "Reframe" },
  twitter: { card: "summary_large_image", title, description },
};

export default function HookCheckerPage() {
  return (
    <>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-6 text-sm text-muted">
          <Link href="/hook-checker" aria-current="page" className="hidden sm:block">Hook Checker</Link>
          <Link href="/signup?login=1">Log in</Link>
          <Link href="/signup" className="btn btn-dark !py-2">Get Reframe</Link>
        </nav>
      </header>

      <main>
        <section className="px-6 pb-8 pt-8 text-center">
          <span className="chip bg-blue-50 text-[11px] text-brand">Free tool · no login</span>
          <h1 className="mt-5 text-4xl sm:text-5xl">Good tweet. Weak hook?</h1>
          <p className="mx-auto mt-4 max-w-lg text-base text-muted">Paste a draft. Get a hook score, what&apos;s holding it back, and three stronger first lines.</p>
        </section>
        <HookChecker />
      </main>

      <footer className="mx-auto mt-16 flex max-w-6xl justify-between border-t border-line px-6 py-8 text-[11px] text-muted">
        <span>© 2026 Reframe · reframepost.site</span><span>Built in public on <a className="text-brand underline" href="https://x.com">X</a></span>
      </footer>
    </>
  );
}
