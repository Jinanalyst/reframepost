import Link from "next/link";
import Logo from "@/components/Logo";
import { SUPPORT_EMAIL } from "@/lib/site";

export const metadata = {
  title: "Contact Reframe",
  description: "Contact Reframe for product help, billing questions, refunds or privacy requests.",
  alternates: { canonical: "/contact" },
};

export default function Contact() {
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-6 py-12 leading-relaxed">
      <Logo />
      <h1 className="mt-10 text-4xl">Contact Reframe</h1>
      <p>For help with your account, a billing question, a refund or a privacy request, email our support team.</p>
      <a className="text-xl font-semibold underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
      <p>For technical issues, tell us which page you were on and what happened. Please leave out passwords, sign-in codes and payment details.</p>
      <p><Link className="underline" href="/privacy">Privacy policy</Link> · <Link className="underline" href="/terms">Terms of service</Link></p>
    </main>
  );
}
