"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { PageData } from "@/lib/autopilot/server";
import { KIND_LABELS, parseCsv, parsePasted, postIssues, usd, xLength, type Kind } from "@/lib/autopilot/core";
import { MAX_POST_LEN } from "@/lib/autopilot/config";

type Post = PageData["posts"][number];
type Tab = "review" | "calendar" | "add" | "results" | "project";
type Msg = { t: string; ok?: boolean } | null;
const TABS: [Tab, string][] = [["review", "Review"], ["calendar", "Calendar"], ["add", "Add posts"], ["results", "Results"], ["project", "Project"]];
const STATUS_LABEL: Record<string, string> = {
  draft: "Draft", approved: "Approved", publishing: "Publishing", posted: "Posted", failed: "Failed", needs_check: "Needs check",
};
const STATUS_CLS: Record<string, string> = {
  draft: "bg-[#F0F0EC] text-[#3F444C]", approved: "bg-[#E8F1FB] text-brand", publishing: "bg-amber-100 text-amber-900",
  posted: "bg-green-100 text-green-800", failed: "bg-red-100 text-red-800", needs_check: "bg-orange-100 text-orange-900",
};
const MAX_BYTES = 5 * 1024 * 1024;

async function call(body: object | FormData) {
  const r = await fetch("/api/autopilot", body instanceof FormData ? { method: "POST", body } : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  if (!r?.ok) throw new Error(j.error || "Server error. Please try again.");
  return j;
}
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || t.isContentEditable);

export default function Autopilot({ data, justConnected }: { data: PageData; justConnected: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("review");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<Msg>(justConnected ? { t: "X connected.", ok: true } : null);
  const tz = data.project.timezone;

  /** Runs one API op, shows its error, refreshes the server data. */
  const run = useCallback(async (key: string, body: object | FormData, done?: (j: Record<string, unknown>) => string | void) => {
    setBusy(key); setMsg(null);
    try {
      const j = await call(body);
      const t = done?.(j);
      if (t) setMsg({ t, ok: true });
      router.refresh();
      return j;
    } catch (e) {
      setMsg({ t: (e as Error).message });
      return null;
    } finally { setBusy(""); }
  }, [router]);

  const s = data.settings;
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of data.posts) c[p.status] = (c[p.status] ?? 0) + 1;
    return c;
  }, [data.posts]);

  return (
    <>
      {/* Always visible: test mode, pause switch, spend, X connection. */}
      <div className="sticky top-0 z-20 -mx-6 mt-4 border-b border-line bg-bg/95 px-6 py-3 backdrop-blur">
        {data.dryRun && (
          <div role="status" className="mb-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900">
            <b>Test mode.</b> Nothing is sent to X: due posts are logged and marked &ldquo;posted (test)&rdquo;. Set <code>AUTOPILOT_DRY_RUN=false</code> on the server to post for real.
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="mr-auto text-2xl">X Autopilot</h1>
          {data.projects.length > 1 && (
            <select aria-label="Project" className="rounded-full border border-line bg-white px-3 py-2 text-sm" value={data.project.id}
              onChange={(e) => router.push(`/admin/autopilot?project=${e.target.value}`)}>
              {data.projects.map((p) => <option key={p.id} value={p.id}>{p.name}{p.active ? "" : " (paused)"}</option>)}
            </select>
          )}
          <span className="text-sm text-muted" title="Estimated from X's per-request prices">
            {usd(data.spent)} of {usd(data.cap)} this month{data.dryRun ? ` · test ${usd(data.testSpent)}` : ""}
          </span>
          <button type="button" disabled={busy === "pause"} aria-pressed={s.paused}
            onClick={() => run("pause", { op: "pause", paused: !s.paused })}
            className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full px-5 text-sm font-bold text-white ${s.paused ? "bg-green-700 hover:bg-green-800" : "bg-red-600 hover:bg-red-700"}`}>
            {s.paused ? "▶ Resume posting" : "❚❚ Pause everything"}
          </button>
        </div>
        <div className="mt-2 space-y-1.5 text-sm empty:hidden">
          {s.paused && <p role="alert" className="text-red-700"><b>Paused.</b> {s.pauseReason ?? ""} Nothing posts until you resume.</p>}
          {s.rateLimitedUntil && <p className="text-amber-800">X rate limit: waiting until {new Date(s.rateLimitedUntil).toLocaleString("en-US", { timeZone: tz })} ({tz}).</p>}
          {s.notice && <p role="alert" className="text-red-700">{s.notice} <button type="button" className="underline" onClick={() => run("notice", { op: "clearNotice" })}>Dismiss</button></p>}
          {!data.x && <p className="text-amber-800">X isn&apos;t connected. <a className="font-semibold underline" href="/api/x/connect?next=autopilot">Connect X to allow posting</a></p>}
          {data.x && !data.x.canPost && <p className="text-amber-800">@{data.x.username} is connected read-only. <a className="font-semibold underline" href="/api/x/connect?next=autopilot">Reconnect X to allow posting</a></p>}
          {!data.project.active && <p className="text-amber-800">This project is paused (Project tab), so its posts don&apos;t go out.</p>}
        </div>
      </div>

      <div role="tablist" aria-label="Autopilot" className="mt-5 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`-mb-px inline-flex h-11 items-center border-b-2 px-3.5 text-sm font-semibold ${tab === k ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`}>
            {l}{k === "review" && counts.draft ? <span className="ml-1.5 rounded-full bg-[#E8F1FB] px-1.5 text-xs text-brand">{counts.draft}</span> : null}
          </button>
        ))}
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-4 whitespace-pre-line text-sm ${msg.ok ? "text-green-800" : "text-red-700"}`}>{msg.t}</p>}

      <div className="mt-5">
        {tab === "review" && <Review data={data} counts={counts} busy={busy} run={run} />}
        {tab === "calendar" && <Calendar data={data} busy={busy} run={run} />}
        {tab === "add" && <AddPosts data={data} busy={busy} run={run} setBusy={setBusy} setMsg={setMsg} done={() => setTab("review")} />}
        {tab === "results" && <Results data={data} busy={busy} run={run} />}
        {tab === "project" && <ProjectForm data={data} busy={busy} run={run} />}
      </div>
    </>
  );
}

type Run = (key: string, body: object | FormData, done?: (j: Record<string, unknown>) => string | void) => Promise<Record<string, unknown> | null>;

// ---------- Review ----------

function Review({ data, counts, busy, run }: { data: PageData; counts: Record<string, number>; busy: string; run: Run }) {
  const [filter, setFilter] = useState("draft");
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [cur, setCur] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [refused, setRefused] = useState<Record<string, string>>({});
  const shown = data.posts.filter((p) => p.status === filter && !skipped.has(p.id));
  const active = shown[Math.min(cur, shown.length - 1)];
  const approvable = shown.filter((p) => p.status === "draft" && !p.issues.blockers.length && !p.duplicate);
  const total = approvable.reduce((s, p) => s + p.cost, 0);

  const approve = useCallback(async (ids: string[]) => {
    const j = await run(`approve:${ids.length > 1 ? "all" : ids[0]}`, { op: "approve", ids }, (j) => {
      const r = j as { approved: number; refused: { id: string; why: string }[] };
      return `Approved ${r.approved}.${r.refused.length ? ` ${r.refused.length} not approved (see the cards).` : ""}`;
    });
    if (j) setRefused((prev) => ({ ...prev, ...Object.fromEntries((j.refused as { id: string; why: string }[]).map((r) => [r.id, r.why])) }));
  }, [run]);
  const skip = useCallback((id: string) => setSkipped((s) => new Set(s).add(id)), []);

  // Keyboard: A approve, S skip, E edit, ↑/↓ move between cards.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey || !active) return;
      const k = e.key.toLowerCase();
      if (k === "a" && active.status === "draft") { e.preventDefault(); approve([active.id]); }
      else if (k === "s") { e.preventDefault(); skip(active.id); }
      else if (k === "e" && ["draft", "approved", "failed"].includes(active.status)) { e.preventDefault(); setEditing(active.id); }
      else if (k === "arrowdown" || k === "j") { e.preventDefault(); setCur((c) => Math.min(c + 1, shown.length - 1)); }
      else if (k === "arrowup" || k === "k") { e.preventDefault(); setCur((c) => Math.max(c - 1, 0)); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, approve, skip, shown.length]);
  useEffect(() => { document.getElementById(`post-${active?.id}`)?.scrollIntoView({ block: "nearest" }); }, [active?.id]);

  return (
    <section aria-label="Review">
      <div className="flex flex-wrap items-center gap-2">
        {Object.keys(STATUS_LABEL).map((k) => (
          <button key={k} type="button" aria-pressed={filter === k} onClick={() => { setFilter(k); setCur(0); }}
            className={`chip cursor-pointer border ${filter === k ? "border-ink bg-ink text-white" : "border-line bg-white text-ink"}`}>
            {STATUS_LABEL[k]} {counts[k] ?? 0}
          </button>
        ))}
        {skipped.size > 0 && <button type="button" className="text-xs text-muted underline" onClick={() => setSkipped(new Set())}>Show {skipped.size} skipped</button>}
      </div>
      {filter === "draft" && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 text-sm ring-1 ring-line">
          <span className="text-muted">Keys: <b>A</b> approve · <b>S</b> skip · <b>E</b> edit · ↑↓ move. Nothing posts until it is approved.</span>
          <button type="button" className="btn btn-dark ml-auto" disabled={!approvable.length || !!busy}
            onClick={() => { if (confirm(`Approve ${approvable.length} posts?\nEstimated X cost when they post: ${usd(total)}.`)) approve(approvable.map((p) => p.id)); }}>
            {busy === "approve:all" ? "Approving…" : `Approve all shown (${approvable.length}) · est. ${usd(total)}`}
          </button>
        </div>
      )}
      <ol className="mt-4 space-y-3">
        {!shown.length && <li className="rounded-2xl bg-white p-6 text-sm text-muted ring-1 ring-line">Nothing here. {filter === "draft" ? "Add posts in the Add posts tab." : ""}</li>}
        {shown.map((p, i) => (
          <PostCard key={p.id} p={p} tz={data.project.timezone} active={p.id === active?.id} editing={editing === p.id} busy={busy} run={run}
            refused={refused[p.id]} onFocus={() => setCur(i)} onEdit={(on) => setEditing(on ? p.id : null)}
            onApprove={() => approve([p.id])} onSkip={() => skip(p.id)} />
        ))}
      </ol>
    </section>
  );
}

function PostCard({ p, tz, active, editing, busy, run, refused, onFocus, onEdit, onApprove, onSkip }: {
  p: Post; tz: string; active: boolean; editing: boolean; busy: string; run: Run; refused?: string;
  onFocus: () => void; onEdit: (on: boolean) => void; onApprove: () => void; onSkip: () => void;
}) {
  const [text, setText] = useState(p.text);
  const [alt, setAlt] = useState(p.image?.alt ?? "");
  const [url, setUrl] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editing) { setText(p.text); requestAnimationFrame(() => ref.current?.focus()); } }, [editing, p.text]);
  const len = xLength(editing ? text : p.text);
  const issues = editing ? postIssues(text) : p.issues;
  const editable = ["draft", "approved", "failed"].includes(p.status);

  function upload(f: File | undefined) {
    if (fileRef.current) fileRef.current.value = "";
    if (!f) return;
    if (!["image/jpeg", "image/png"].includes(f.type)) return alert("JPG or PNG only.");
    if (f.size > MAX_BYTES) return alert("Max 5 MB.");
    const fd = new FormData();
    fd.append("payload", JSON.stringify({ op: "image", id: p.id, alt, remove: false }));
    fd.append("files", f);
    run(`img:${p.id}`, fd, () => (p.status === "approved" ? "Image added. The post went back to draft: approve it again." : "Image added."));
  }

  return (
    <li id={`post-${p.id}`} onClick={onFocus}
      className={`rounded-2xl bg-white p-4 ring-1 transition ${active ? "ring-2 ring-brand" : "ring-line"}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`chip !py-0.5 ${STATUS_CLS[p.status]}`}>{STATUS_LABEL[p.status]}{p.status === "posted" && p.dryRun ? " (test)" : ""}</span>
        <span className="text-muted">{KIND_LABELS[p.kind as Kind] ?? p.kind}</span>
        {p.at && <span className="text-muted">· {new Date(p.at).toLocaleString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} ({tz})</span>}
        <span className={`ml-auto font-semibold ${len > MAX_POST_LEN ? "text-red-700" : "text-muted"}`}>{len}/{MAX_POST_LEN}</span>
        {["draft", "approved"].includes(p.status) && <span className="text-muted">· est. {usd(p.cost)}</span>}
      </div>

      {editing ? (
        <div className="mt-2">
          <textarea ref={ref} rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-label="Post text"
            onKeyDown={(e) => { if (e.key === "Escape") onEdit(false); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) document.getElementById(`save-${p.id}`)?.click(); }}
            className="w-full resize-y rounded-xl border border-line px-3 py-2 text-[15px] leading-[1.5] outline-none focus:border-brand" />
          {p.status === "approved" && <p className="text-xs text-amber-800">Saving sends this post back to draft. Approve it again afterwards.</p>}
          <div className="mt-2 flex gap-2">
            <button id={`save-${p.id}`} type="button" className="btn btn-dark !py-1.5" disabled={!!busy || !text.trim()}
              onClick={async () => { if (await run(`edit:${p.id}`, { op: "edit", id: p.id, text })) onEdit(false); }}>Save</button>
            <button type="button" className="btn !py-1.5" onClick={() => onEdit(false)}>Cancel</button>
          </div>
        </div>
      ) : <p className="mt-2 whitespace-pre-line break-words text-[15px] leading-[1.5]">{p.text}</p>}

      {(issues.blockers.length > 0 || issues.warnings.length > 0 || p.duplicate || refused || p.error) && (
        <ul className="mt-2 space-y-0.5 text-xs">
          {issues.blockers.map((b) => <li key={b} className="text-red-700">✕ {b}</li>)}
          {p.duplicate && <li className="text-red-700">✕ Too close to an earlier or queued post ({p.duplicate})</li>}
          {issues.warnings.map((w) => <li key={w} className="text-amber-800">! {w}</li>)}
          {refused && <li className="text-red-700">Not approved: {refused}</li>}
          {p.error && <li className={p.status === "failed" || p.status === "needs_check" ? "text-red-700" : "text-muted"}>{p.error}</li>}
        </ul>
      )}

      {/* Image (optional): JPG/PNG up to 5 MB, with alt text. */}
      {editable && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {p.image ? (<>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/autopilot?image=${p.id}&v=${p.image.bytes}`} alt={p.image.alt || "Post image"} className="h-14 w-14 rounded-lg object-cover ring-1 ring-line" />
            <input value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="Alt text (describe the image)" maxLength={1000} aria-label="Alt text"
              className="min-w-[200px] flex-1 rounded-lg border border-line px-2.5 py-1.5" />
            <button type="button" className="btn !px-3 !py-1 !text-xs" disabled={!!busy || alt === p.image.alt}
              onClick={() => { const fd = new FormData(); fd.append("payload", JSON.stringify({ op: "image", id: p.id, alt, remove: false })); run(`alt:${p.id}`, fd); }}>Save alt</button>
            <button type="button" className="btn !px-3 !py-1 !text-xs" disabled={!!busy}
              onClick={() => { const fd = new FormData(); fd.append("payload", JSON.stringify({ op: "image", id: p.id, alt: "", remove: true })); run(`img:${p.id}`, fd); }}>Remove image</button>
          </>) : (<>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
            <button type="button" className="text-muted underline" onClick={() => fileRef.current?.click()}>+ Add image (JPG/PNG, 5 MB)</button>
          </>)}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {p.status === "draft" && !editing && (<>
          <button type="button" className="btn btn-blue !py-1.5" disabled={!!busy || p.issues.blockers.length > 0 || !!p.duplicate} onClick={onApprove}>
            {busy === `approve:${p.id}` ? "Approving…" : "Approve"} <kbd className="text-[10px] opacity-70">A</kbd>
          </button>
          <button type="button" className="btn !py-1.5" onClick={onSkip}>Skip <kbd className="text-[10px] opacity-70">S</kbd></button>
        </>)}
        {editable && !editing && <button type="button" className="btn !py-1.5" onClick={() => onEdit(true)}>Edit <kbd className="text-[10px] opacity-70">E</kbd></button>}
        {p.status === "approved" && <button type="button" className="btn !py-1.5" disabled={!!busy} onClick={() => run(`un:${p.id}`, { op: "unapprove", id: p.id })}>Back to draft</button>}
        {p.status === "failed" && <button type="button" className="btn !py-1.5" disabled={!!busy} onClick={() => run(`re:${p.id}`, { op: "redraft", id: p.id })}>Back to draft</button>}
        {editable && !editing && <button type="button" className="btn !py-1.5 text-red-700" disabled={!!busy}
          onClick={() => { if (confirm("Delete this post?")) run(`del:${p.id}`, { op: "delete", id: p.id }); }}>Delete</button>}
        {p.status === "needs_check" && (
          <div className="flex w-full flex-wrap items-center gap-2 rounded-xl bg-orange-50 p-3 text-sm">
            <span className="w-full text-orange-900">X didn&apos;t confirm this post. It may already be live, so it is never retried automatically. Look on your X profile:</span>
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://x.com/you/status/… (optional)" className="min-w-[240px] flex-1 rounded-lg border border-line px-2.5 py-1.5 text-xs" />
            <button type="button" className="btn !py-1.5" disabled={!!busy} onClick={() => run(`chk:${p.id}`, { op: "check", id: p.id, live: true, url })}>It&apos;s live</button>
            <button type="button" className="btn !py-1.5" disabled={!!busy} onClick={() => run(`chk:${p.id}`, { op: "check", id: p.id, live: false, url: "" })}>Not on X: back to draft</button>
          </div>
        )}
        {p.status === "posted" && (<>
          {p.xUrl && <a className="btn !py-1.5" href={p.xUrl} target="_blank" rel="noreferrer">Open on X</a>}
          <a className="btn !py-1.5" href={`/app/create?autopilot=${p.id}`}>Send to LinkedIn</a>
          {p.metrics && <span className="self-center text-xs text-muted">{p.metrics.likes} likes · {p.metrics.replies} replies · {p.metrics.reposts} reposts · {p.metrics.views} views</span>}
        </>)}
      </div>
    </li>
  );
}

// ---------- Calendar ----------

function Calendar({ data, busy, run }: { data: PageData; busy: string; run: Run }) {
  const tz = data.project.timezone;
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const onCal = data.posts.filter((p) => p.local && p.status !== "failed");
  const unscheduled = data.posts.filter((p) => p.status === "approved" && (!p.at || new Date(p.at).getTime() < Date.now()));
  const draftsTimed = onCal.filter((p) => p.status === "draft").length;
  // Days: every day with a slot in the next 14 days, plus any day that has a post on it (from today).
  const today = new Date().toLocaleDateString("en-CA", { timeZone: tz });
  const days = [...new Set([...data.slotsAhead.map((s) => s.local.slice(0, 10)), ...onCal.map((p) => p.local!.slice(0, 10)).filter((d) => d >= today)])].sort();
  const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
  const time12 = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
  const drop = (local: string) => { if (drag) run(`move:${drag}`, { op: "move", id: drag, local }); setDrag(null); setOver(null); };

  const Chip = ({ p }: { p: Post }) => {
    const movable = p.status === "approved" || p.status === "draft";
    return (
      <div draggable={movable} onDragStart={(e) => { setDrag(p.id); e.dataTransfer.setData("text/plain", p.id); }} onDragEnd={() => setDrag(null)}
        className={`rounded-xl border bg-white p-2.5 text-sm ${movable ? "cursor-grab border-line" : "border-transparent bg-[#FAFAF8]"} ${drag === p.id ? "opacity-50" : ""}`}>
        <div className="flex items-center gap-2 text-[11px]">
          <span className={`chip !px-2 !py-0 ${STATUS_CLS[p.status]}`}>{STATUS_LABEL[p.status]}{p.dryRun ? " (test)" : ""}</span>
          {p.status === "draft" && <span className="text-amber-800">needs approval</span>}
          {p.image && <span className="text-muted">🖼 image</span>}
        </div>
        <p className="mt-1 line-clamp-2 break-words">{p.text}</p>
        {movable && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
            <label className="sr-only" htmlFor={`t-${p.id}`}>Time</label>
            <input id={`t-${p.id}`} type="datetime-local" defaultValue={p.local ?? ""} className="rounded-lg border border-line px-2 py-1"
              onBlur={(e) => { if (e.target.value && e.target.value !== p.local) run(`move:${p.id}`, { op: "move", id: p.id, local: e.target.value }); }} />
            {p.at && <button type="button" className="text-muted underline" onClick={() => run(`move:${p.id}`, { op: "move", id: p.id, local: null })}>Unschedule</button>}
          </div>
        )}
        {p.status === "posted" && p.xUrl && <a className="text-xs text-brand underline" href={p.xUrl} target="_blank" rel="noreferrer">Open on X</a>}
      </div>
    );
  };

  return (
    <section aria-label="Calendar">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 text-sm ring-1 ring-line">
        <span>Times are in <b>{tz}</b> (stored as UTC). Slots: {data.project.postTimes.map(time12).join(", ")} · {data.project.postsPerDay}/day.</span>
        <button type="button" className="btn btn-dark ml-auto" disabled={!!busy || !unscheduled.length}
          onClick={() => run("fill", { op: "fill", projectId: data.project.id }, (j) => `Put ${j.filled} approved posts on the calendar.`)}>
          {busy === "fill" ? "Filling…" : `Fill calendar (${unscheduled.length} approved waiting)`}
        </button>
      </div>
      {draftsTimed > 0 && <p className="mt-2 text-xs text-amber-800">{draftsTimed} draft{draftsTimed === 1 ? " has" : "s have"} a time but won&apos;t post until approved.</p>}
      {unscheduled.length > 0 && (
        <div className="mt-4">
          <h2 className="text-sm font-semibold">Approved, not on the calendar <span className="font-normal text-muted">(drag onto a slot or use Fill calendar)</span></h2>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{unscheduled.map((p) => <Chip key={p.id} p={p} />)}</div>
        </div>
      )}
      <ol className="mt-5 space-y-4">
        {days.map((d) => {
          const slots = data.slotsAhead.filter((s) => s.local.startsWith(d));
          const extra = onCal.filter((p) => p.local!.startsWith(d) && !slots.some((s) => s.local === p.local));
          const times = [...slots.map((s) => s.local), ...extra.map((p) => p.local!)].filter((v, i, a) => a.indexOf(v) === i).sort();
          return (
            <li key={d}>
              <h3 className="text-sm font-semibold">{d === today ? "Today · " : ""}{dayLabel(d)}</h3>
              <div className="mt-1.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {times.map((local) => {
                  const here = onCal.filter((p) => p.local === local);
                  return (
                    <div key={local} onDragOver={(e) => { e.preventDefault(); setOver(local); }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); drop(local); }}
                      className={`min-h-[84px] rounded-2xl border-2 border-dashed p-2 ${over === local ? "border-brand bg-[#F5F9FE]" : "border-line"}`}>
                      <div className="mb-1 text-xs font-semibold text-muted">{time12(local.slice(11))}</div>
                      {here.length ? <div className="space-y-2">{here.map((p) => <Chip key={p.id} p={p} />)}</div> : <p className="text-xs text-[#A3A7AD]">Free slot</p>}
                    </div>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ---------- Add posts (import / generate) ----------

type Preview = {
  text: string; kind: Kind; image: string | null; at: string | null; error: string | null; cost: number;
  issues: { blockers: string[]; warnings: string[] }; duplicate: { why: string; text: string; inBatch: boolean } | null;
  include: boolean;
};

function AddPosts({ data, busy, run, setBusy, setMsg, done }: {
  data: PageData; busy: string; run: Run; setBusy: (s: string) => void; setMsg: (m: Msg) => void; done: () => void;
}) {
  const [mode, setMode] = useState<"paste" | "csv" | "generate">("paste");
  const [paste, setPaste] = useState("");
  const [csvName, setCsvName] = useState("");
  const [csvText, setCsvText] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [count, setCount] = useState(30);
  const [items, setItems] = useState<Preview[] | null>(null);
  const [note, setNote] = useState("");
  const tz = data.project.timezone;
  const imgByName = useMemo(() => new Map(images.map((f) => [f.name.toLowerCase(), f])), [images]);

  async function preview(body: object, extra = "") {
    setBusy("preview"); setMsg(null); setNote("");
    try {
      const j = await call(body);
      setItems((j.items as Omit<Preview, "include">[]).map((it) => ({ ...it, include: !it.duplicate && !it.error })));
      const bits = [extra, j.dropped ? `${j.dropped} generated posts were dropped (duplicates, links or emoji).` : "", ...(j.errors ?? [])].filter(Boolean);
      setNote(bits.join(" "));
    } catch (e) { setMsg({ t: (e as Error).message }); } finally { setBusy(""); }
  }
  function previewImport() {
    if (mode === "paste") return preview({ op: "preview", projectId: data.project.id, items: parsePasted(paste).map((text) => ({ text })) });
    const rows = parseCsv(csvText);
    return preview({ op: "preview", projectId: data.project.id, items: rows.map((r) => ({ ...r, text: r.text || "" })) });
  }
  async function save() {
    const chosen = (items ?? []).filter((i) => i.include);
    const fd = new FormData();
    const payload = chosen.map((it) => {
      const f = it.image ? imgByName.get(it.image.toLowerCase()) : undefined;
      let file: number | null = null;
      if (f && f.size <= MAX_BYTES) { fd.append("files", f); file = fd.getAll("files").length - 1; }
      return { text: it.text, kind: it.kind, at: it.at, file, alt: "" };
    });
    fd.append("payload", JSON.stringify({ op: "save", projectId: data.project.id, items: payload }));
    const j = await run("save", fd, (j) => {
      const r = j as { saved: number; skipped: string[] };
      return `Saved ${r.saved} drafts.${r.skipped.length ? ` Skipped ${r.skipped.length} duplicates.` : ""} Review and approve them in Review.`;
    });
    if (j) { setItems(null); setPaste(""); setCsvText(""); setCsvName(""); setImages([]); done(); }
  }
  const update = (i: number, patch: Partial<Preview>) => setItems((xs) => xs!.map((x, j) => {
    if (j !== i) return x;
    const next = { ...x, ...patch };
    if (patch.text !== undefined) next.issues = postIssues(next.text, data.project.neverSay);
    return next;
  }));
  const chosen = items?.filter((i) => i.include) ?? [];

  return (
    <section aria-label="Add posts">
      <div className="flex gap-2">
        {([["paste", "Paste posts"], ["csv", "Upload CSV"], ["generate", "Write posts with AI"]] as const).map(([k, l]) => (
          <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}
            className={`chip cursor-pointer border !py-1.5 ${mode === k ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>{l}</button>
        ))}
      </div>

      <div className="card mt-4 p-5">
        {mode === "paste" && (<>
          <label htmlFor="ap-paste" className="text-sm font-semibold">Paste many posts. Put a line with only <code>---</code> between them.</label>
          <textarea id="ap-paste" rows={10} value={paste} onChange={(e) => setPaste(e.target.value)} className="field mt-2 font-mono !text-sm"
            placeholder={"First post\n---\nSecond post\n---\nThird post"} />
          <p className="mt-1 text-xs text-muted">{parsePasted(paste).length} posts found.</p>
        </>)}
        {mode === "csv" && (<>
          <p className="text-sm font-semibold">CSV columns: text, date, time, image filename</p>
          <p className="mt-1 text-xs text-muted">Date YYYY-MM-DD and time HH:MM in {tz}. Date, time and image are optional. A header row is optional.</p>
          <div className="mt-3 flex flex-wrap gap-4 text-sm">
            <label className="flex flex-col gap-1">CSV file
              <input type="file" accept=".csv,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setCsvName(f.name); setCsvText(await f.text()); } }} />
            </label>
            <label className="flex flex-col gap-1">Images named in the CSV (JPG/PNG, 5 MB each)
              <input type="file" accept="image/jpeg,image/png" multiple onChange={(e) => setImages([...(e.target.files ?? [])])} />
            </label>
          </div>
          {csvName && <p className="mt-2 text-xs text-muted">{csvName}: {parseCsv(csvText).length} rows · {images.length} images chosen</p>}
        </>)}
        {mode === "generate" && (<>
          <p className="text-sm">Writes drafts from the project&apos;s brief and status note. Mix: 40% build in public, 25% useful explanations, 20% questions, 15% product. Max 280 characters, no hashtags, no links. Anything the brief doesn&apos;t say becomes a <code>[FILL IN]</code> blank, and posts with a blank can&apos;t be approved until you fill it.</p>
          <label className="mt-3 flex items-center gap-2 text-sm">How many
            <input type="number" min={1} max={40} value={count} onChange={(e) => setCount(Math.max(1, Math.min(40, Number(e.target.value) || 1)))} className="w-20 rounded-lg border border-line px-2 py-1" />
          </label>
        </>)}
        <button type="button" className="btn btn-dark mt-4" disabled={!!busy || (mode === "paste" ? !paste.trim() : mode === "csv" ? !csvText : false)}
          onClick={() => mode === "generate" ? preview({ op: "generate", projectId: data.project.id, count }) : previewImport()}>
          {busy === "preview" ? (mode === "generate" ? "Writing…" : "Checking…") : mode === "generate" ? `Write ${count} posts` : "Preview"}
        </button>
      </div>

      {items && (
        <div className="mt-6">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg">Preview · {items.length} posts</h2>
            {note && <p className="text-xs text-muted">{note}</p>}
            <button type="button" className="btn btn-blue ml-auto" disabled={!!busy || !chosen.length} onClick={save}>
              {busy === "save" ? "Saving…" : `Save ${chosen.length} as drafts`}
            </button>
          </div>
          <p className="mt-1 text-xs text-muted">Saved posts are drafts. Nothing posts until you approve it in Review.</p>
          <ol className="mt-3 space-y-2">
            {items.map((it, i) => {
              const len = xLength(it.text);
              const imgOk = it.image ? imgByName.has(it.image.toLowerCase()) : null;
              return (
                <li key={i} className={`rounded-2xl bg-white p-3 ring-1 ${it.include ? "ring-line" : "opacity-60 ring-line"}`}>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label className="flex items-center gap-1.5 font-semibold"><input type="checkbox" checked={it.include} onChange={(e) => update(i, { include: e.target.checked })} /> Save</label>
                    <span className="text-muted">{KIND_LABELS[it.kind]}</span>
                    {it.at && <span className="text-muted">· {new Date(it.at).toLocaleString("en-US", { timeZone: tz, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} ({tz})</span>}
                    {it.image && <span className={imgOk ? "text-green-800" : "text-red-700"}>· image {it.image} {imgOk ? "✓" : "not chosen"}</span>}
                    <span className={`ml-auto font-semibold ${len > MAX_POST_LEN ? "text-red-700" : "text-muted"}`}>{len}/{MAX_POST_LEN} · est. {usd(it.cost)}</span>
                  </div>
                  <textarea rows={3} value={it.text} onChange={(e) => update(i, { text: e.target.value })} aria-label={`Post ${i + 1}`}
                    className="mt-1.5 w-full resize-y rounded-xl border border-line px-3 py-2 text-sm outline-none focus:border-brand" />
                  <ul className="text-xs">
                    {it.error && <li className="text-red-700">✕ {it.error}</li>}
                    {it.duplicate && <li className="text-red-700">✕ {it.duplicate.inBatch ? "Repeats an earlier post in this batch" : "Repeats a saved or earlier post"} ({it.duplicate.why}): &ldquo;{it.duplicate.text}&rdquo;</li>}
                    {it.issues.blockers.map((b) => <li key={b} className="text-red-700">✕ {b} (can be saved; can&apos;t be approved until fixed)</li>)}
                    {it.issues.warnings.map((w) => <li key={w} className="text-amber-800">! {w}</li>)}
                  </ul>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}

// ---------- Results ----------

function Results({ data, busy, run }: { data: PageData; busy: string; run: Run }) {
  const r = data.results, tz = data.project.timezone;
  const byId = new Map(data.posts.map((p) => [p.id, p]));
  const time12 = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
  return (
    <section aria-label="Results">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 text-sm ring-1 ring-line">
        <span>Likes, replies, reposts and views for your last {r.readable || 30} posts. X charges per post read, so this only runs when you click.{r.lastSync ? ` Last refreshed ${new Date(r.lastSync).toLocaleString("en-US", { timeZone: tz })}.` : ""}</span>
        <button type="button" className="btn btn-dark ml-auto" disabled={!!busy || data.dryRun || !r.readable}
          title={data.dryRun ? "Test-mode posts aren't on X" : undefined}
          onClick={() => run("results", { op: "results" }, (j) => `Updated ${j.updated} posts (about ${usd(Number(j.cost))}).`)}>
          {busy === "results" ? "Reading…" : `Refresh results · est. ${usd(r.readCost)}`}
        </button>
      </div>
      {data.dryRun && <p className="mt-2 text-xs text-muted">Test mode is on: there is nothing on X to read yet.</p>}
      <div className="mt-5 grid gap-5 lg:grid-cols-[2fr_1fr]">
        <div>
          <h2 className="text-lg">Top 5</h2>
          <ol className="mt-2 space-y-2">
            {!r.top.length && <li className="text-sm text-muted">No results yet.</li>}
            {r.top.map((id, i) => {
              const p = byId.get(id)!;
              return (
                <li key={id} className="rounded-2xl bg-white p-3 ring-1 ring-line">
                  <div className="text-xs text-muted">#{i + 1} · {p.metrics!.likes} likes · {p.metrics!.replies} replies · {p.metrics!.reposts} reposts · {p.metrics!.views} views</div>
                  <p className="mt-1 whitespace-pre-line text-sm">{p.text}</p>
                  <div className="mt-2 flex gap-2">
                    {p.xUrl && <a className="btn !py-1 !text-xs" href={p.xUrl} target="_blank" rel="noreferrer">Open on X</a>}
                    <a className="btn !py-1 !text-xs" href={`/app/create?autopilot=${p.id}`}>Send to LinkedIn</a>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
        <div>
          <h2 className="text-lg">Best posting time</h2>
          {!r.bestTimes.length ? <p className="mt-2 text-sm text-muted">No results yet.</p> : (<>
            <p className="mt-2 text-2xl font-semibold">{time12(r.bestTimes[0].time)} <span className="text-sm font-normal text-muted">({tz})</span></p>
            <table className="mt-3 w-full text-sm">
              <thead><tr className="text-left text-xs text-muted"><th>Time</th><th>Posts</th><th>Avg. engagement</th></tr></thead>
              <tbody>{r.bestTimes.map((b) => <tr key={b.time}><td>{time12(b.time)}</td><td>{b.posts}</td><td>{b.avg.toFixed(1)}</td></tr>)}</tbody>
            </table>
            <p className="mt-2 text-xs text-muted">Engagement = likes + 2 × replies + 2 × reposts.</p>
          </>)}
        </div>
      </div>
      {data.posts.some((p) => p.status === "posted" && p.dryRun) && (
        <div className="mt-8 rounded-2xl bg-white p-4 text-sm ring-1 ring-line">
          <p>Posts &ldquo;published&rdquo; in test mode never reached X. Put them back as approved (without a slot) to post them for real after you turn test mode off.</p>
          <button type="button" className="btn mt-2" disabled={!!busy}
            onClick={() => { if (confirm("Put all test-mode posts back to approved?")) run("reset", { op: "resetTest", projectId: data.project.id }, (j) => `${j.reset} posts are approved again. Use Fill calendar to schedule them.`); }}>
            Put test posts back in the queue
          </button>
        </div>
      )}
    </section>
  );
}

// ---------- Project ----------

const TZS = ["Asia/Seoul", "Asia/Tokyo", "Asia/Singapore", "Europe/London", "Europe/Berlin", "America/New_York", "America/Chicago", "America/Los_Angeles", "UTC"];

function ProjectForm({ data, busy, run }: { data: PageData; busy: string; run: Run }) {
  const router = useRouter();
  const pr = data.project;
  const blank = { name: "", website: "", brief: "", audience: "", tone: "", neverSay: [] as string[], statusNote: "", timezone: "Asia/Seoul", postTimes: ["22:00", "02:00"], postsPerDay: 2, active: true };
  const fromPr = { name: pr.name, website: pr.website, brief: pr.brief, audience: pr.audience, tone: pr.tone, neverSay: pr.neverSay, statusNote: pr.statusNote, timezone: pr.timezone, postTimes: pr.postTimes, postsPerDay: pr.postsPerDay, active: pr.active };
  const [isNew, setIsNew] = useState(false);
  const [f, setF] = useState(fromPr);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const times = Array.from({ length: f.postsPerDay }, (_, i) => f.postTimes[i] ?? "12:00");
  const row = "grid gap-1.5 text-sm";
  return (
    <section aria-label="Project" className="card max-w-3xl space-y-4 p-6">
      <div className="flex items-center gap-3">
        <h2 className="text-lg">{isNew ? "New project" : pr.name}</h2>
        <button type="button" className="ml-auto text-sm text-muted underline" onClick={() => { setIsNew(!isNew); setF(isNew ? fromPr : blank); }}>{isNew ? "Cancel" : "+ New project"}</button>
      </div>
      <label className={row}>Name<input className="field" value={f.name} onChange={(e) => set("name", e.target.value)} /></label>
      <label className={row}>Website <span className="text-xs text-muted">Goes in the X bio, never in posts.</span><input className="field" value={f.website} onChange={(e) => set("website", e.target.value)} /></label>
      <label className={row}>Brief (facts: the only things posts may claim)<textarea rows={5} className="field" value={f.brief} onChange={(e) => set("brief", e.target.value)} /></label>
      <label className={row}>Status note (what is true right now)<textarea rows={2} className="field" value={f.statusNote} onChange={(e) => set("statusNote", e.target.value)} /></label>
      <label className={row}>Audience<input className="field" value={f.audience} onChange={(e) => set("audience", e.target.value)} /></label>
      <label className={row}>Tone<input className="field" value={f.tone} onChange={(e) => set("tone", e.target.value)} /></label>
      <label className={row}>Never say (one per line)<textarea rows={4} className="field" value={f.neverSay.join("\n")} onChange={(e) => set("neverSay", e.target.value.split("\n"))} /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={row}>Timezone
          <input className="field" list="ap-tz" value={f.timezone} onChange={(e) => set("timezone", e.target.value)} />
          <datalist id="ap-tz">{TZS.map((t) => <option key={t} value={t} />)}</datalist>
        </label>
        <label className={row}>Posts per day
          <select className="field" value={f.postsPerDay} onChange={(e) => set("postsPerDay", Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select>
        </label>
      </div>
      <fieldset className="text-sm"><legend>Posting times ({f.timezone})</legend>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {times.map((t, i) => <input key={i} type="time" aria-label={`Time ${i + 1}`} className="rounded-xl border border-line px-3 py-2" value={t}
            onChange={(e) => { const next = [...times]; next[i] = e.target.value; set("postTimes", next); }} />)}
        </div>
      </fieldset>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} /> Active (uncheck to pause only this project)</label>
      <button type="button" className="btn btn-dark" disabled={!!busy || !f.name.trim() || !f.brief.trim()}
        onClick={async () => {
          const j = await run("project", { op: "project", id: isNew ? null : pr.id, project: { ...f, postTimes: times, neverSay: f.neverSay.filter((s) => s.trim()) } }, () => "Project saved.");
          if (j && isNew) router.push(`/admin/autopilot?project=${j.id}`);
        }}>{busy === "project" ? "Saving…" : "Save project"}</button>
    </section>
  );
}
