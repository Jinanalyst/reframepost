"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "./Logo";
import { logOut } from "@/app/(app)/actions";

type Conn = { connected: boolean; href: string; label: string };

function Dot({ c }: { c: Conn }) {
  const dot = <span aria-hidden="true" className={`h-2 w-2 rounded-full ${c.connected ? "bg-[#1F8A4C]" : "bg-[#B5B8BD]"}`} />;
  // Green = connected (just a status). Gray = a link that starts that OAuth.
  return c.connected ? (
    <span className="inline-flex min-h-[44px] items-center gap-1.5 px-1.5 text-[13px] text-muted" title={`${c.label} connected`}>
      {dot}{c.label}<span className="sr-only"> connected</span>
    </span>
  ) : (
    <a href={c.href} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-1.5 text-[13px] text-muted hover:text-ink" title={`Connect ${c.label}`}>
      {dot}{c.label}<span className="sr-only"> not connected, connect now</span>
    </a>
  );
}

export default function AppHeader({ queued, x, linkedin, admin = false }: { queued: number; x: boolean; linkedin: boolean; admin?: boolean }) {
  const p = usePathname();
  const items: [string, string, number?][] = [
    ["Overview", "/growth"], ["Create", "/dashboard"], ["Marketer", "/dashboard/marketer"], ["Hook Lab", "/dashboard/hook-lab"], ["Queue", "/dashboard/queue", queued], ["Calendar", "/dashboard/calendar"], ["Settings", "/dashboard/billing"],
    ...(admin ? [["Autopilot", "/admin/autopilot"] as [string, string], ["Admin", "/admin"] as [string, string]] : []),
  ];
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-6 py-2.5">
        <Logo size={22} href="/growth" />
        <nav aria-label="Main" className="order-3 flex w-full gap-1 overflow-x-auto sm:order-none sm:w-auto">
          {items.map(([l, h, n]) => (
            <Link key={h} href={h} aria-current={p === h ? "page" : undefined}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg px-2 sm:px-3.5 text-[15px] font-medium text-[#3F444C] hover:bg-[#F0F0EC] aria-[current=page]:bg-[#F0F0EC] aria-[current=page]:font-semibold aria-[current=page]:text-ink">
              {l}
              {n ? <span className="rounded-full bg-[#E8F1FB] px-1.5 py-px text-xs font-semibold text-brand" aria-label={`${n} scheduled`}>{n}</span> : null}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <Dot c={{ connected: x, href: "/api/x/connect", label: "X" }} />
          <Dot c={{ connected: linkedin, href: "/api/linkedin/connect", label: "LinkedIn" }} />
          <form action={logOut} className="ml-2 border-l border-line pl-3">
            <button type="submit" className="inline-flex min-h-[44px] cursor-pointer items-center rounded-lg px-1.5 text-[13px] text-muted hover:text-ink">Log out</button>
          </form>
        </div>
      </div>
    </header>
  );
}
