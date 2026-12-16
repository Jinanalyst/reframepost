"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "@/components/Logo";
import { logOut } from "@/app/(app)/actions";

const BASE = "/dashboard/marketer";
type Item = [label: string, href: string, needsProfile?: boolean];
const GROUPS: [string, Item[]][] = [
  ["Workspace", [["Today", BASE, true], ["Strategy", `${BASE}/strategy`, true], ["Studio", `${BASE}/studio`, true], ["Analytics", `${BASE}/analytics`], ["Profile", `${BASE}/profile`]]],
];

export type SidebarUsage = { usdMonth: number; monthlyUsd: number; callsToday: number; dailyCalls: number };

export default function Sidebar({ usage, profileReady }: { usage: SidebarUsage | null; profileReady: boolean }) {
  const path = usePathname();
  const pct = !usage ? 0 : Math.min(100, usage.monthlyUsd > 0 ? (usage.usdMonth / usage.monthlyUsd) * 100 : 100);
  const link = ([label, href, needs]: Item) => {
    const locked = needs && !profileReady;
    const active = href === BASE ? path === BASE : path.startsWith(href);
    return locked ? (
      <span key={href} title="Fill in your Business Profile first" className="flex min-h-[44px] cursor-not-allowed items-center whitespace-nowrap rounded-xl px-4 text-[15px] text-muted/60">{label}</span>
    ) : (
      <Link key={href} href={href} aria-current={active ? "page" : undefined}
        className="flex min-h-[44px] items-center whitespace-nowrap rounded-xl px-4 text-[15px] text-[#2B2F36] hover:bg-[#F0F0EC] aria-[current=page]:bg-[#E8F1FB] aria-[current=page]:font-semibold aria-[current=page]:text-brand">
        {label}
      </Link>
    );
  };
  return (
    <aside className="border-b border-line bg-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between px-6 pb-2 pt-6 lg:pb-6"><Logo size={22} href={BASE} /></div>
      <nav aria-label="AI Marketer" className="flex gap-1 overflow-x-auto px-3 pb-3 [scrollbar-width:none] lg:block lg:space-y-6 lg:overflow-visible lg:pb-6">
        {GROUPS.map(([title, items]) => (
          <div key={title} className="flex gap-1 lg:block lg:space-y-0.5">
            <div className="hidden px-4 pb-2 text-xs font-semibold uppercase tracking-[0.12em] text-muted lg:block">{title}</div>
            {items.map(link)}
          </div>
        ))}
      </nav>
      <div className="mt-auto hidden space-y-3 p-4 lg:block">
        {usage ? <div className="rounded-2xl border border-line bg-bg p-4">
          <div className="text-sm text-muted">AI usage this month</div>
          <div className="mt-1 font-semibold">${usage.usdMonth.toFixed(2)} of ${usage.monthlyUsd.toFixed(2)} limit</div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/10"><div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} /></div>
          <p className="mt-2 text-xs leading-relaxed text-muted">{usage.callsToday} of {usage.dailyCalls} requests today. Drafts pause at the limit. <Link href={`${BASE}/usage`} className="underline">Details</Link></p>
        </div> : <Link href="/paywall" className="btn">Explore lifetime access</Link>}
        <form action={logOut}><button type="submit" className="px-4 text-sm text-muted hover:text-ink">Log out</button></form>
      </div>
    </aside>
  );
}
