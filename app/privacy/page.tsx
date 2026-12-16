import Legal from "@/components/Legal";
import { COMPANY, SUPPORT_EMAIL } from "@/lib/site";

export const metadata = { alternates: { canonical: "/privacy" }, title: "Privacy Policy — Reframe" };
export default function Privacy() {
  return (
    <Legal title="Privacy Policy">
      <p>Reframe (&quot;Reframe&quot;, &quot;we&quot;) is operated by {COMPANY}. This policy explains what personal data we collect when you use reframepost.site, why, and the choices you have.</p>

      <h2>What we collect</h2>
      <ul>
        <li><b>Growth tools:</b> We store business profiles, missions, tracked destinations and events. We may use a daily keyed digest of network address and browser information for per-link estimates. We hash pseudonymous website visitor IDs. AI providers may process business context, selected posts and aggregate performance to generate recommendations.</li>
        <li><b>Account data:</b> your email address and name, received from Google when you sign in, or the email you give at checkout.</li>
        <li><b>Content you give us:</b> tweets you paste, optional voice samples and saved writing preferences, and the LinkedIn posts we generate, you edit, schedule or publish.</li>
        <li><b>LinkedIn connection:</b> when you connect LinkedIn we receive your LinkedIn member ID and an access token. The token is stored encrypted (AES-256-GCM).</li>
        <li><b>Purchase data:</b> your order reference, date and amount. Payment card details are handled by Polar and never reach us.</li>
        <li><b>Usage data:</b> schedule settings, manual X sync counts and, for free tools, IP and browser usage counts to enforce free limits.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To provide the service: generate LinkedIn versions of your tweets, and publish posts to LinkedIn <b>only when you post or schedule them</b>.</li>
        <li>To process your purchase, provide support, and send transactional email (e.g. your purchase confirmation).</li>
        <li>To prevent abuse and enforce usage limits.</li>
      </ul>
      <p>We do not sell your data. We do not send LinkedIn messages or connection requests on your behalf, and we post only through LinkedIn&apos;s official API.</p>

      <h2>Who processes your data</h2>
      <ul>
        <li><b>Hostinger</b> — hosting and database.</li>
        <li><b>Anthropic, NVIDIA and Groq</b> — the selected provider receives the source text and any saved writing preferences and samples needed to generate drafts. A backup provider may process the same input if generation fails.</li>
        <li><b>Polar</b> — payments (merchant of record).</li>
        <li><b>Google</b> — sign-in.</li>
        <li><b>LinkedIn</b> — publishing your posts.</li>
        <li><b>Resend</b> — transactional email.</li>
      </ul>
      <p>These providers may process data outside your country, including in the United States.</p>

      <h2>Cookies</h2>
      <p>We use only the cookies needed to keep you signed in and to secure the LinkedIn connection flow. We do not use advertising cookies.</p>

      <h2>Retention and deletion</h2>
      <p>We keep your account and content while your account exists. You can disconnect LinkedIn at any time by revoking Reframe in your LinkedIn settings. To delete your account and data, email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>; we will delete it within 30 days, except records we must keep for tax or legal reasons.</p>

      <h2>Your rights</h2>
      <p>You may request access to, correction of, export of, or deletion of your personal data, and withdraw consent, by contacting us. If you are in the EEA/UK or Korea you may also lodge a complaint with your data protection authority.</p>

      <h2>Security</h2>
      <p>Data is transmitted over HTTPS, LinkedIn tokens are encrypted at rest, and each user&apos;s content is accessible only to that user. No system is perfectly secure; we will notify affected users of a breach as required by law.</p>

      <h2>Children</h2>
      <p>Reframe is not intended for anyone under 16.</p>

      <h2>Changes</h2>
      <p>We may update this policy; the date above shows the latest version. Material changes will be announced by email or in the app.</p>

      <h2>Contact</h2>
      <p>{COMPANY} — <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></p>
    </Legal>
  );
}
