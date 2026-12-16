"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Logo from "./Logo";
import { logOut } from "@/app/(app)/actions";

type Item = { href: string; label: string; badge?: number };
type Group = { id: string; title: string; items: Item[] };

const STORE = "rf_sidebar_order_v1";
/** Saved order (hrefs per group) applied to the current items: new items go at the end, removed ones drop out. */
function ordered(g: Group, saved: Record<string, string[]>) {
  const order = saved[g.id];
  if (!order) return g.items;
  const by = new Map(g.items.map((i) => [i.href, i]));
  return [...order.map((h) => by.get(h)).filter((i): i is Item => !!i), ...g.items.filter((i) => !order.includes(i.href))];
}
const move = <T,>(a: T[], from: number, to: number) => { const b = a.slice(); const [x] = b.splice(from, 1); b.splice(to, 0, x); return b; };

/**
 * One reorderable group. Drag an item (mouse, pen or touch) and the others slide out of its way ("push") as it passes their middle.
 * Keyboard: focus an item, Alt+↑ / Alt+↓ moves it. The order is saved in this browser.
 */
function NavGroup({ group, items, onReorder, path, onNavigate }: {
  group: Group; items: Item[]; onReorder: (hrefs: string[]) => void; path: string; onNavigate: () => void;
}) {
  const [list, setList] = useState(items);
  const [dragging, setDragging] = useState<string | null>(null);
  const ul = useRef<HTMLUListElement>(null);
  const refs = useRef(new Map<string, HTMLLIElement>());
  const tops = useRef<Map<string, number> | null>(null); // offsetTop of each item before a reorder, for the push animation
  const st = useRef<{ href: string; startY: number; grab: number; y: number; moved: boolean; pointer: number } | null>(null);
  const suppressClick = useRef(false);
  const listRef = useRef(list);
  listRef.current = list;

  useEffect(() => { if (!st.current) setList(items); }, [items]);

  /** Keeps the dragged item under the pointer. offsetTop ignores transforms, so it is the item's slot in the list. */
  const place = () => {
    const s = st.current, el = s && refs.current.get(s.href), box = ul.current?.getBoundingClientRect();
    if (!s || !s.moved || !el || !box) return;
    el.style.transition = "none";
    el.style.transform = `translateY(${s.y - s.grab - (box.top + el.offsetTop)}px)`;
  };
  const snapshot = () => { tops.current = new Map([...refs.current].map(([h, el]) => [h, el.offsetTop])); };
  // Push: items that changed slot slide over from where they were (FLIP).
  useLayoutEffect(() => {
    const before = tops.current;
    tops.current = null;
    if (before) for (const [h, el] of refs.current) {
      if (h === st.current?.href) continue;
      const d = (before.get(h) ?? el.offsetTop) - el.offsetTop;
      if (!d) continue;
      el.style.transition = "none";
      el.style.transform = `translateY(${d}px)`;
      void el.offsetHeight; // commit the start position before animating
      el.style.transition = "transform 170ms ease";
      el.style.transform = "";
    }
    place();
  }, [list]);

  const onDown = (e: React.PointerEvent, href: string) => {
    if (e.button !== 0 || !ul.current) return;
    const el = refs.current.get(href)!, box = ul.current.getBoundingClientRect();
    st.current = { href, startY: e.clientY, grab: e.clientY - (box.top + el.offsetTop), y: e.clientY, moved: false, pointer: e.pointerId };
  };
  const onMove = (e: React.PointerEvent) => {
    const s = st.current;
    if (!s || e.pointerId !== s.pointer) return;
    if (!s.moved) {
      if (Math.abs(e.clientY - s.startY) < 6) return;
      s.moved = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setDragging(s.href);
    }
    e.preventDefault();
    s.y = e.clientY;
    const cur = listRef.current, i = cur.findIndex((x) => x.href === s.href);
    const el = refs.current.get(s.href)!, box = ul.current!.getBoundingClientRect();
    const mid = s.y - s.grab - box.top + el.offsetHeight / 2; // the dragged item's middle, in list coordinates
    let to = i;
    cur.forEach((x, j) => {
      const o = refs.current.get(x.href)!, m = o.offsetTop + o.offsetHeight / 2;
      if (j < i && mid < m && to === i) to = j;
      if (j > i && mid > m) to = j;
    });
    if (to !== i) { snapshot(); const next = move(cur, i, to); listRef.current = next; setList(next); }
    else place();
  };
  const onUp = (e: React.PointerEvent) => {
    const s = st.current;
    if (!s || e.pointerId !== s.pointer) return;
    st.current = null;
    const el = refs.current.get(s.href);
    if (el && s.moved) { el.style.transition = "transform 170ms ease"; el.style.transform = ""; }
    if (s.moved) {
      suppressClick.current = true;
      setTimeout(() => { suppressClick.current = false; }, 0);
      onReorder(listRef.current.map((x) => x.href));
    }
    setDragging(null);
  };
  const onKey = (e: React.KeyboardEvent, href: string) => {
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const i = list.findIndex((x) => x.href === href), to = e.key === "ArrowUp" ? i - 1 : i + 1;
    if (to < 0 || to >= list.length) return;
    snapshot();
    const next = move(list, i, to);
    setList(next); onReorder(next.map((x) => x.href));
    requestAnimationFrame(() => (refs.current.get(href)?.querySelector("a") as HTMLElement | null)?.focus());
  };

  return (
    <div className="mt-6 first:mt-4">
      <div id={`nav-${group.id}`} className="px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{group.title}</div>
      <ul ref={ul} aria-labelledby={`nav-${group.id}`} className="relative mt-2 space-y-0.5">
        {list.map((it) => {
          // The plain pathname owns the active state for shared query/hash destinations.
          const active = path === it.href.split(/[?#]/)[0] && !/[?#]/.test(it.href);
          const isDrag = dragging === it.href;
          return (
            <li key={it.href} ref={(el) => { if (el) refs.current.set(it.href, el); else refs.current.delete(it.href); }}
              className={isDrag ? "relative z-10 rounded-xl bg-white shadow-lg shadow-black/10" : "relative"}>
              <Link href={it.href} aria-current={active ? "page" : undefined} draggable={false}
                aria-describedby="nav-drag-hint"
                onPointerDown={(e) => onDown(e, it.href)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
                onClick={(e) => { if (suppressClick.current) { e.preventDefault(); return; } onNavigate(); }}
                onKeyDown={(e) => onKey(e, it.href)}
                className={`group flex min-h-[40px] touch-none select-none items-center justify-between gap-1 rounded-xl px-2 text-[14px] text-[#2B2F36] hover:bg-black/[0.04] aria-[current=page]:bg-[#E3EEFA] aria-[current=page]:font-semibold aria-[current=page]:text-brand ${isDrag ? "cursor-grabbing" : "cursor-pointer"}`}>
                <span className="py-1 leading-tight">{it.label}</span>
                <span className="flex items-center gap-1.5">
                  {it.badge ? <span className="rounded-full bg-[#E8F1FB] px-1.5 py-px text-xs font-semibold text-brand" aria-label={`${it.badge} awaiting approval`}>{it.badge}</span> : null}
                  <span aria-hidden="true" className="text-[11px] leading-none tracking-[-2px] text-[#B5B8BD] opacity-0 group-hover:opacity-100">⋮⋮</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Dot({ on, href, label }: { on: boolean; href: string; label: string }) {
  const dot = <span aria-hidden="true" className={`h-2 w-2 rounded-full ${on ? "bg-[#1F8A4C]" : "bg-[#B5B8BD]"}`} />;
  return on
    ? <span className="inline-flex min-h-[36px] items-center gap-1.5 px-1 text-[13px] text-muted">{dot}{label}<span className="sr-only"> connected</span></span>
    : <a href={href} className="inline-flex min-h-[36px] items-center gap-1.5 px-1 text-[13px] text-muted hover:text-ink" title={`Connect ${label}`}>{dot}{label}<span className="sr-only"> not connected, connect now</span></a>;
}

export default function Sidebar({ queued, x, linkedin, admin = false }: { queued: number; x: boolean; linkedin: boolean; admin?: boolean }) {
  const path = usePathname() ?? "";
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<Record<string, string[]>>({});
  useEffect(() => { try { setSaved(JSON.parse(localStorage.getItem(STORE) || "{}")); } catch {} }, []);
  const save = useCallback((id: string, hrefs: string[]) => {
    setSaved((s) => { const n = { ...s, [id]: hrefs }; try { localStorage.setItem(STORE, JSON.stringify(n)); } catch {} return n; });
  }, []);

  const groups: Group[] = [
    { id: "marketer", title: "AI Marketer", items: [
      { href: "/dashboard", label: "Today" },
      { href: "/growth?view=Content%20Strategy", label: "Content strategy" },
      { href: "/dashboard/studio", label: "Content Studio", badge: queued },
      { href: "/dashboard/calendar", label: "Publishing calendar" },
      { href: "/dashboard/analytics", label: "Analytics & conversions" },
    ] },
    { id: "context", title: "Your context", items: [
      { href: "/growth?view=Settings", label: "Business Profile" },
      { href: "/dashboard#voice-panel", label: "Voice DNA" },
      { href: "/growth?view=Conversions", label: "Website tracking" },
      { href: "/dashboard/billing", label: "Usage & limits" },
    ] },
    { id: "more", title: "More", items: [
      { href: "/growth", label: "Growth overview" },
      { href: "/dashboard/hook-lab", label: "Hook Lab" },
      { href: "/dashboard/queue", label: "Queue" },
    ] },
    ...(admin ? [{ id: "admin", title: "Admin", items: [{ href: "/admin/autopilot", label: "X Autopilot" }, { href: "/admin", label: "Admin" }] }] : []),
  ];
  const custom = Object.keys(saved).length > 0;

  return (
    <>
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-white px-4 py-2 lg:hidden">
        <Logo size={22} href="/dashboard" />
        <button className="btn !px-3 !py-2" aria-expanded={open} aria-controls="app-sidebar" onClick={() => setOpen((o) => !o)}>{open ? "Close" : "Menu"}</button>
      </div>
      {open && <div className="fixed inset-0 z-30 bg-black/20 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}
      <aside id="app-sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex w-[240px] flex-col border-r border-line bg-white px-3 py-5 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="px-3"><Logo size={24} href="/dashboard" /></div>
        <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto">
          {groups.map((g) => (
            <NavGroup key={g.id} group={g} items={ordered(g, saved)} path={path} onReorder={(h) => save(g.id, h)} onNavigate={() => setOpen(false)} />
          ))}
          <p id="nav-drag-hint" className="sr-only">Drag to reorder, or press Alt plus Up or Down arrow.</p>
          {custom && (
            <button className="mt-4 px-3 text-xs text-muted hover:text-ink" onClick={() => { localStorage.removeItem(STORE); setSaved({}); }}>Reset menu order</button>
          )}
        </nav>
        <div className="border-t border-line px-2 pt-3">
          <div className="flex flex-wrap items-center gap-2"><Dot on={x} href="/api/x/connect" label="X" /><Dot on={linkedin} href="/api/linkedin/connect" label="LinkedIn" /></div>
          <form action={logOut}><button type="submit" className="mt-1 min-h-[36px] cursor-pointer px-1 text-[13px] text-muted hover:text-ink">Log out</button></form>
        </div>
      </aside>
    </>
  );
}
