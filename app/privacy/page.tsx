import Logo from "@/components/Logo";
export const metadata = { title: "Privacy — Reframe" };
export default function Privacy() {
  return (<main className="mx-auto max-w-2xl px-6 py-12"><Logo /><h1 className="mt-8 text-4xl">Privacy</h1>
    <div className="mt-6 space-y-4 text-muted"><p>We store your email, the tweets you paste, the posts you create, and your LinkedIn access token (encrypted). We use Polar for payments, Groq to generate text, and Resend for email.</p>
      <p>We never send DMs or connection requests. Contact hello@reframeposts.site to delete your data.</p>
      <p>Placeholder: have this policy reviewed before launch.</p></div></main>);
}
