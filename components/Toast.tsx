"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Shows ?toast=… once for a few seconds, then drops it from the URL so a reload doesn't repeat it. */
export default function Toast() {
  const sp = useSearchParams(), router = useRouter(), path = usePathname();
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    const t = sp.get("toast");
    if (!t) return;
    setText(t);
    const next = new URLSearchParams(sp);
    next.delete("toast");
    router.replace(path + (next.size ? "?" + next : ""), { scroll: false });
  }, [sp, router, path]);
  useEffect(() => {
    if (!text) return;
    const timer = setTimeout(() => setText(null), 5000);
    return () => clearTimeout(timer);
  }, [text]);
  if (!text) return null;
  return (
    <div role="status" className="fixed bottom-6 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white shadow-lg">
      <span>{text}</span>
      <button type="button" aria-label="Dismiss" className="cursor-pointer text-white/70 hover:text-white" onClick={() => setText(null)}>×</button>
    </div>
  );
}
