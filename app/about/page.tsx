import Link from "next/link";
import Logo from "@/components/Logo";
import { COMPANY } from "@/lib/site";

export const metadata = {
  title: "About Reframe",
  description: "Learn how Reframe helps founders turn tweets into LinkedIn posts and track signups.",
  alternates: { canonical: "/about" },
};

export default function About() {
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-6 py-12 leading-relaxed">
      <Logo />
      <h1 className="mt-10 text-4xl">About Reframe</h1>
      <p>Reframe helps founders write for LinkedIn using ideas they’ve already shared on X. It’s operated by {COMPANY}.</p>
      <p>Start with a tweet or thread. Add writing samples to guide the tone, compare opening lines and edit the draft before approving it for scheduling.</p>
      <p>Use tracked links to see which posts bring visitors to your site and which lead to signups. Use those results to choose next week’s topics.</p>
      <p><Link className="underline" href="/#try">Try a draft</Link> · <Link className="underline" href="/contact">Contact us</Link></p>
    </main>
  );
}
