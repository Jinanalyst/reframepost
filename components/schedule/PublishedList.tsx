"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export type PublishedItem = { id: string; text: string; status: string; error: string | null; attempts: number; when: string; url: string; images: number; imageFailed: boolean };
const first = (t: string) => { const s = t.replace(/\s+/g, " ").trim(); return s.length > 110 ? s.slice(0, 110) + "…" : s; };
const imgLabel = (n: number) => `${n} image${n === 1 ? "" : "s"}`;

/** Published and failed posts, newest first. Failed ones can be retried (with or without their images) or removed. */
export default function PublishedList({ items }: { items: PublishedItem[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState<{ t: string; reconnect?: boolean }>({ t: "" });
  async function call(method: string, body?: object, qs = "") {
    setBusy(method + ((body as { id?: string })?.id ?? qs)); setErr({ t: "" });
    const r = await fetch("/api/schedule" + qs, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({})); setBusy("");
    if (!r.ok) setErr({ t: j.error || "Something went wrong.", reconnect: j.reconnect });
    router.refresh();
  }
  if (!items.length) return <div className="card mt-6 p-8 text-center text-muted">Nothing published yet. Posts show up here once they go out.</div>;
  return (
    <>
      {err.t && <p role="alert" className="mt-4 text-sm text-red-700">{err.t} {err.reconnect && <a className="font-semibold underline" href="/api/linkedin/connect">Reconnect LinkedIn</a>}</p>}
      <ul className="mt-6 space-y-3">
        {items.map((r) => r.status === "posted" ? (
          <li key={r.id} className="card flex flex-wrap items-center justify-between gap-2 px-6 py-4 text-sm">
            <span className="min-w-0 break-words"><span className="chip mr-2 bg-green-50 text-green-800">Published</span>&quot;{first(r.text)}&quot;</span>
            <span className="text-muted">{r.when}{r.images > 0 && ` · ${imgLabel(r.images)}`}{r.url && <> · <a className="font-semibold text-brand" href={r.url} target="_blank" rel="noreferrer">View on LinkedIn</a></>}</span>
          </li>
        ) : (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-red-200 bg-red-50/40 px-6 py-4 text-sm text-red-800">
            <div className="min-w-0"><div className="break-words"><span className="chip mr-2 bg-red-100 text-red-800">Failed</span>&quot;{first(r.text)}&quot;</div>
              <div className="mt-1 text-xs">{r.when} · failed after {Math.max(r.attempts, 1)} {r.attempts > 1 ? "tries" : "try"} · {r.error}</div></div>
            <div className="flex shrink-0 flex-wrap gap-2">
              {r.error?.includes("Reconnect LinkedIn") && <a className="btn btn-blue !py-2 !text-xs" href="/api/linkedin/connect">Reconnect LinkedIn</a>}
              <button className="btn !py-2 !text-xs" disabled={!!busy} onClick={() => call("PATCH", { id: r.id, retry: true })}>{busy === `PATCH${r.id}` ? "Retrying…" : "Retry now"}</button>
              {r.imageFailed && r.images > 0 && <button className="btn !py-2 !text-xs" disabled={!!busy} onClick={() => call("PATCH", { id: r.id, retry: true, dropImages: true })}>Post without image</button>}
              <button className="btn !py-2 !text-xs" disabled={!!busy} onClick={() => call("DELETE", undefined, `?id=${r.id}`)}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
