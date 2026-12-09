import Logo from "./Logo";
import { UPDATED } from "@/lib/site";

export default function Legal({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <Logo />
      <h1 className="mt-8 text-4xl">{title}</h1>
      <p className="mt-2 text-sm text-muted">Last updated: {UPDATED}</p>
      <div className="mt-8 space-y-5 leading-relaxed text-ink/85 [&_h2]:mt-10 [&_h2]:text-xl [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5 [&_a]:text-brand">{children}</div>
    </main>
  );
}
