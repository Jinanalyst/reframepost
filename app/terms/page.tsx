import Legal from "@/components/Legal";
import { COMPANY, SUPPORT_EMAIL } from "@/lib/site";

export const metadata = { alternates: { canonical: "/terms" }, title: "Terms of Service — Reframe" };
export default function Terms() {
  return (
    <Legal title="Terms of Service">
      <p>These terms govern your use of Reframe, operated by {COMPANY}. By creating an account or purchasing, you agree to them.</p>

      <h2>The service</h2>
      <p>Reframe helps you turn your own tweets into LinkedIn posts and schedule them. Posts are published to LinkedIn through its official API, only when you publish or schedule them. We do not guarantee any reach, engagement or business result.</p>

      <h2>Lifetime purchase</h2>
      <p>Reframe Lifetime is a one-time payment of $100 (processed by Polar) for access for as long as the service operates, including future updates. It is not a subscription and there are no recurring charges. Lifetime members have unlimited AI rewrites, hook checks, Hook Lab edits and scheduled LinkedIn posts. Manual X syncs are limited to three per day.</p>

      <h2>Refunds</h2>
      <p>You may request a full refund within 30 days of purchase, no questions asked, by emailing <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. A refunded order ends your access.</p>

      <h2>Your content and responsibilities</h2>
      <ul>
        <li>You own your content. You grant us the permission needed to process it and publish it on your behalf as you instruct.</li>
        <li>Only paste content you wrote or have the right to reuse.</li>
        <li>You are responsible for what you publish. Review AI-generated text before posting.</li>
        <li>You must follow LinkedIn&apos;s and X&apos;s terms. Do not use Reframe for spam, harassment, illegal or deceptive content, or to bypass platform limits.</li>
      </ul>

      <h2>Availability and changes</h2>
      <p>The service depends on third parties (LinkedIn, Groq, hosting) and may be interrupted or change. We may modify features, and may suspend accounts that violate these terms.</p>

      <h2>Disclaimer and liability</h2>
      <p>The service is provided &quot;as is&quot; without warranties. To the extent permitted by law, our total liability is limited to the amount you paid us, and we are not liable for indirect or consequential losses, including lost audience or business.</p>

      <h2>Governing law</h2>
      <p>These terms are governed by the laws of the Republic of Korea, without affecting any mandatory consumer rights you have where you live.</p>

      <h2>Contact</h2>
      <p>{COMPANY} — <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p>
    </Legal>
  );
}
