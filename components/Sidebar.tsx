"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Logo from "./Logo";
import { logOut } from "@/app/(app)/actions";

type Item = { href: string; label: string; badge?: number; badgeLabel?: string };

export const NAV: Item[] = [
  { href: "/app", label: "Today" },
  { href: "/app/create", label: "Create" },
  { href: "/app/voice", label: "Voice DNA" },
  { href: "/app/schedule", label: "Schedule" },
  { href: "/app/results", label: "Results" },
  { href: "/app/settings", label: "Settings" },
];
const ADMIN: Item[] = [{ href: "/admin", label: "Admin" }, { href: "/admin/autopilot", label: "X Autopilot" }];

/** "/app" is active only on itself; the others also on their sub-paths. */
const isActive = (path: string, href: string) => href === "/app" ? path === "/app" : path === href || path.startsWith(href + "/");

function Dot({ on, href, label }: { on: boolean; href: string; label: string }) {
  const dot = <span aria-hidden="true" className={`h-2 w-2 rounded-full ${on ? "bg-[#1F8A4C]" : "bg-[#B5B8BD]"}`} />;
  return on
    ? <span className="inline-flex min-h-[36px] items-center gap-1.5 px-1 text-[13px] text-muted">{dot}{label}<span className="sr-only"> connected</span></span>
    : <a href={href} className="inline-flex min-h-[36px] items-center gap-1.5 px-1 text-[13px] text-muted hover:text-ink" title={`Connect ${label}`}>{dot}{label}<span className="sr-only"> not connected, connect now</span></a>;
}

function NavList({ items, path, onNavigate, label }: { items: Item[]; path: string; onNavigate: () => void; label?: string }) {
  return (
    <div className="mt-4">
      {label && <div className="px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</div>}
      <ul className={`${label ? "mt-2 " : ""}space-y-0.5`}>
        {items.map((it) => (
          <li key={it.href}>
            <Link href={it.href} aria-current={isActive(path, it.href) ? "page" : undefined} onClick={onNavigate}
              className="flex min-h-[40px] items-center justify-between gap-1 rounded-xl px-3 text-[14px] text-[#2B2F36] hover:bg-black/[0.04] aria-[current=page]:bg-[#E3EEFA] aria-[current=page]:font-semibold aria-[current=page]:text-brand">
              <span className="py-1 leading-tight">{it.label}</span>
              {it.badge ? <span className="rounded-full bg-[#E8F1FB] px-1.5 py-px text-xs font-semibold text-brand" aria-label={it.badgeLabel}>{it.badge}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Sidebar({ drafts, x, linkedin, admin = false, paid, initialCollapsed, workspace }: {
  paid: boolean; initialCollapsed: boolean; drafts: number; x: boolean; linkedin: boolean; admin?: boolean; workspace: string;
}) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const toggle = () => {
    setCollapsed(!collapsed);
    document.cookie = "rf_sidebar_collapsed=" + (collapsed ? "0" : "1") + "; Path=/; Max-Age=31536000; SameSite=Lax";
  };
  useLayoutEffect(() => {
    // Next may reuse a previously cached layout during client navigation.
    setCollapsed(document.cookie.split("; ").includes("rf_sidebar_collapsed=1"));
    try { localStorage.removeItem("rf_sidebar_order_v1"); } catch {} // the old drag-to-reorder setting
  }, []);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const dismiss = () => { setOpen(false); menu.current?.focus(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") dismiss(); };
    const desktop = matchMedia("(min-width: 64rem)");
    desktop.addEventListener("change", dismiss);
    window.addEventListener("keydown", key);
    return () => {
      desktop.removeEventListener("change", dismiss);
      window.removeEventListener("keydown", key);
    };
  }, [open]);

  const items = NAV.map((it) => it.href === "/app/schedule" && paid && drafts ? { ...it, badge: drafts, badgeLabel: `${drafts} drafts awaiting approval` } : it);
  const icon = (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
      <rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16" />
    </svg>
  );
  const control = "size-10 shrink-0 cursor-pointer place-items-center rounded-xl text-muted hover:bg-black/5 hover:text-ink";
  const done = () => setOpen(false);

  return (
    <>
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-white px-4 py-2 lg:hidden">
        <Logo size={22} href="/app" />
        <button ref={menu} className={control + " grid"} aria-label="Open sidebar" aria-expanded={open} aria-controls="app-sidebar" onClick={() => setOpen(true)}>{icon}</button>
      </div>
      {open && <div className="fixed inset-0 z-30 bg-black/20 lg:hidden" onClick={done} aria-hidden="true" />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-[240px] shrink-0 flex-col overflow-hidden border-r border-line bg-white py-4 transition-[width,translate,visibility] duration-200 motion-reduce:transition-none lg:sticky lg:top-0 lg:visible lg:h-dvh lg:translate-x-0 ${collapsed ? "lg:w-[64px]" : "lg:w-[240px]"} ${open ? "visible translate-x-0" : "invisible -translate-x-full"}`}>
        <div className="flex items-center justify-between px-3">
          <div className={collapsed ? "lg:hidden" : ""} onClick={done}><Logo size={24} href="/app" /></div>
          <button className={control + " hidden lg:grid"} title={collapsed ? "Open sidebar" : "Close sidebar"} aria-label={collapsed ? "Open sidebar" : "Close sidebar"} aria-expanded={!collapsed} aria-controls="app-sidebar" onClick={toggle}>{icon}</button>
          <button ref={close} className={control + " grid lg:hidden"} aria-label="Close sidebar" onClick={() => { setOpen(false); menu.current?.focus(); }}>{icon}</button>
        </div>
        <div id="app-sidebar" className={`flex min-h-0 w-[239px] flex-1 flex-col px-3 ${collapsed ? "lg:hidden" : ""}`}>
          <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto">
            <NavList items={items} path={path} onNavigate={done} />
            {admin && <NavList label="Admin" items={ADMIN} path={path} onNavigate={done} />}
          </nav>
          <details className="group border-t border-line px-1 pt-3">
            <summary className="flex min-h-[40px] cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-2 text-[13px] text-muted hover:bg-black/[0.04] [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 py-1 leading-snug">Workspace: <span className="font-semibold text-ink">{workspace}</span></span>
              <span aria-hidden="true" className="transition group-open:rotate-180">⌃</span>
            </summary>
            <div className="mt-1 px-1">
              {paid
                ? <div className="flex flex-wrap items-center gap-2"><Dot on={x} href="/api/x/connect" label="X" /><Dot on={linkedin} href="/api/linkedin/connect" label="LinkedIn" /></div>
                : <Link href="/paywall" onClick={done} className="block py-2 text-sm text-brand">Explore lifetime access →</Link>}
              <Link href="/app/settings?tab=accounts" onClick={done} className="block min-h-[36px] px-1 py-2 text-[13px] text-muted hover:text-ink">Account settings</Link>
              <form action={logOut}><button type="submit" className="min-h-[36px] cursor-pointer px-1 text-[13px] text-muted hover:text-ink">Log out</button></form>
            </div>
          </details>
        </div>
      </aside>
    </>
  );
}
