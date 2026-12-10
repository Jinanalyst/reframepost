import { notFound } from "next/navigation";
import Link from "next/link";
import { currentUser } from "@/lib/session";
import { canUseAutopilot } from "@/lib/autopilot/core";
import { pageData } from "@/lib/autopilot/server";
import Logo from "@/components/Logo";
import Autopilot from "@/components/autopilot/Autopilot";

export const dynamic = "force-dynamic";
export const metadata = { title: "X Autopilot — Reframe", robots: { index: false } };

export default async function AutopilotPage({ searchParams }: { searchParams: Promise<{ project?: string; connected?: string }> }) {
  const me = await currentUser();
  if (!canUseAutopilot(me)) notFound(); // 404 for everyone else, signed in or not
  const sp = await searchParams;
  const data = await pageData(me!.id, sp.project);
  return (
    <main className="mx-auto max-w-6xl px-6 pb-16 pt-6">
      <header className="flex items-center justify-between">
        <Logo />
        <nav className="flex gap-4 text-sm text-muted"><Link href="/admin" className="hover:underline">Admin</Link><Link href="/dashboard" className="hover:underline">← Dashboard</Link></nav>
      </header>
      <Autopilot data={data} justConnected={sp.connected === "x"} />
    </main>
  );
}
