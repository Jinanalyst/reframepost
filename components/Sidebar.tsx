"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Logo from "./Logo";

export default function Sidebar({ queued, left, total, admin = false }: { queued: number; left: number; total: number; admin?: boolean }) {
  const p = usePathname();
  const items: [string, string, number?][] = [["Reframe", "/dashboard"], ["Queue", "/dashboard/queue", queued], ["Billing", "/dashboard/billing"], ...(admin ? [["Admin", "/admin"] as [string, string]] : [])];
  return (
    <aside className="flex shrink-0 flex-col border-b border-line bg-white/60 p-6 md:min-h-screen md:w-72 md:border-b-0 md:border-r">
      <Logo />
      <nav className="mt-8 flex gap-1 md:flex-col">
        {items.map(([l, h, n]) => (
          <Link key={h} href={h} aria-current={p === h ? "page" : undefined} className="side-link"><span>{l}</span>{n ? <span className="text-sm text-muted">{n}</span> : null}</Link>))}
        <form action="/api/auth/signout" method="POST" className="hidden" />
      </nav>
      <div className="mt-auto hidden border-t border-line pt-5 text-sm text-muted md:block">
        {admin ? "Admin" : "Lifetime"} · {left} of {total} reframes left today
        <div className="mt-3 h-2 rounded-full bg-black/10"><div className="h-2 rounded-full bg-ink" style={{ width: `${(left / total) * 100}%` }} /></div>
        <div className="mt-3">Resets at midnight</div>
      </div>
    </aside>
  );
}
