"use client";
import { makeLink } from "@/app/growth/actions";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CONTENT_KINDS, draftChecks, type ContentKind } from "@/lib/marketer/core";
import { api, CopyButton, DraftCard, PageHead, Spinner, STUDIO, type Draft } from "./shared";

type Post = { status: string; scheduledAt: string; urn: string | null; error: string | null };
export type Item = {
  id: string; kind: string; channel: string; title: string; text: string; status: string; source: string; sourceNote: string | null;
  taskTitle: string | null; updatedAt: string; post: Post | null;
};
type Day = { day: string; today: boolean; slot: boolean; posts: { status: string; at: string }[] };
type Props = {
  items: Item[]; week: Day[]; tz: string; slotTime: string; selected: string | null; facts: string;
  nextSlot: { label: string; local: string } | null; linkedin: { name: string | null } | null;
};

const fmt = (iso: string, tz: string) => new Date(iso).toLocaleString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const fmtTime = (iso: string, tz: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" });
const schedulable = (c: Pick<Item, "channel" | "kind">) => c.channel === "LinkedIn" && c.kind === "post";

/** What an item's state really is. "Posted" only once the publish worker recorded LinkedIn's post id. */
function stateOf(c: Item, tz: string): { label: string; tone: string; order: number } {
  if (c.status === "draft") return { label: "Awaiting your approval", tone: "text-brand", order: 0 };
  if (c.status === "approved") return { label: schedulable(c) ? "Approved · not scheduled" : "Approved · post it yourself", tone: "text-[#1F7A45]", order: 1 };
  const p = c.post;
  if (!p || p.status === "cancelled") return { label: "Cancelled", tone: "text-muted", order: 4 };
  if (p.status === "posted" && p.urn) return { label: "Posted on LinkedIn", tone: "text-[#1F7A45]", order: 3 };
  if (p.status === "failed") return { label: "Failed · see Queue", tone: "text-red-700", order: 0 };
  if (p.status === "draft") return { label: "Needs approval in Queue", tone: "text-amber-800", order: 0 };
  if (p.status === "processing") return { label: "Publishing now", tone: "text-brand", order: 2 };
  return { label: `Scheduled · ${fmt(p.scheduledAt, tz)}`, tone: "text-brand", order: 2 };
}
const sourceLabel = (c: Pick<Item, "source" | "taskTitle">) => (c.source === "task" ? "from today's mission" : c.source === "chat" ? "saved from chat" : "written in Studio");

export default function Studio(p: Props) {
  const router = useRouter();
  const sorted = [...p.items].sort((a, b) => stateOf(a, p.tz).order - stateOf(b, p.tz).order);
  const [sel, setSel] = useState<string | "new">(p.selected ?? sorted[0]?.id ?? "new");
  useEffect(() => { if (p.selected) setSel(p.selected); }, [p.selected]);
  const current = sel === "new" ? null : p.items.find((i) => i.id === sel) ?? null;
  const pick = (id: string | "new") => { setSel(id); router.replace(id === "new" ? STUDIO : `${STUDIO}?id=${id}`, { scroll: false }); };

  return (
    <main className="px-6 py-10 sm:px-10 lg:px-14">
      <PageHead eyebrow="Content Studio" title="Review, approve, schedule"
        sub="Drafts and replies from your AI Marketer wait here. Nothing is posted or sent without your approval." />
      <div id="calendar">
        <WeekStrip week={p.week} tz={p.tz} slotTime={p.slotTime} />
        <div className="flex flex-wrap gap-5 text-sm underline">
          <a href="/dashboard/queue">Manage scheduled posts</a>
          <a href="/dashboard">Rewrite a tweet</a>
          <a href="/dashboard/marketer/analytics?view=Conversions">Tracking links and events</a>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-start">
        <section aria-labelledby="queue-h">
          <div className="flex items-center justify-between">
            <h2 id="queue-h" className="text-xl">Queue</h2>
            <button className="btn !py-2" onClick={() => pick("new")}>New draft</button>
          </div>
          {!sorted.length && <p className="mt-4 rounded-3xl border border-dashed border-line p-6 text-muted">Nothing here yet. Drafts you save from today&apos;s missions or the chat show up here.</p>}
          <ul className="mt-4 space-y-3">
            {sorted.map((c) => {
              const st = stateOf(c, p.tz);
              return (
                <li key={c.id}>
                  <button onClick={() => pick(c.id)} aria-current={sel === c.id ? "true" : undefined}
                    className="w-full rounded-3xl border border-line bg-white p-5 text-left transition hover:border-ink/30 aria-[current=true]:border-2 aria-[current=true]:border-brand aria-[current=true]:p-[19px]">
                    <div className={`text-sm font-semibold ${st.tone}`}>{st.label}</div>
                    <div className="mt-1 text-[17px] font-semibold leading-snug">{c.title || c.text.slice(0, 60)}</div>
                    <div className="mt-1 text-sm text-muted">{c.channel} · {c.kind} · {sourceLabel(c)}</div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        {sel === "new"
          ? <NewDraft />
          : current ? <Detail key={`${current.id}:${current.status}:${current.updatedAt}`} c={current} {...p} />
          : <p className="rounded-3xl border border-dashed border-line p-6 text-muted">This item no longer exists.</p>}
      </div>
    </main>
  );
}

function WeekStrip({ week, tz, slotTime }: { week: Day[]; tz: string; slotTime: string }) {
  const range = `${new Date(`${week[0].day}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}–${new Date(`${week[6].day}T12:00:00Z`).toLocaleDateString("en-US", { day: "numeric", timeZone: "UTC" })}`;
  const cell = (d: Day) => {
    const has = (s: string) => d.posts.some((x) => x.status === s);
    const first = (s: string) => d.posts.find((x) => x.status === s)!;
    if (has("failed")) return { tone: "bg-[#FDECEC] text-red-800", text: "Failed · retry in Queue" };
    if (has("draft")) return { tone: "bg-[#FFF4DF] text-amber-900", text: "Needs approval" };
    if (has("processing")) return { tone: "bg-[#E8F1FB] text-brand", text: "Publishing now" };
    if (has("pending")) return { tone: "bg-[#E8F1FB] text-brand", text: `Scheduled · ${fmtTime(first("pending").at, tz)}` };
    if (has("posted")) return { tone: "bg-[#E7F5EC] text-[#1F6B3E]", text: "Published · confirmed" };
    if (has("cancelled")) return { tone: "border border-dashed border-line text-muted", text: "Cancelled" };
    return d.slot ? { tone: "border border-dashed border-ink/20 text-muted", text: "Empty slot" } : { tone: "border border-dashed border-line text-muted/70", text: "No slot" };
  };
  return (
    <section aria-label="Publishing calendar, next 7 days" className="card mt-8 p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl">Publishing calendar · {range}</h2>
        <span className="text-sm text-muted">LinkedIn · {slotTime} your time · <a className="underline" href="/dashboard/calendar">Open calendar</a></span>
      </div>
      <ol className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {week.map((d) => {
          const c = cell(d);
          return (
            <li key={d.day} className={`rounded-2xl px-4 py-3.5 ${c.tone}`}>
              <div className="font-semibold">{new Date(`${d.day}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })}{d.today && <span className="font-normal"> · today</span>}</div>
              <div className="mt-0.5 text-sm">{c.text}{d.posts.length > 1 && ` (+${d.posts.length - 1})`}</div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Detail({ c, tz, facts, nextSlot, linkedin }: Props & { c: Item }) {
  const router = useRouter();
  const [text, setText] = useState(c.text);
  const [url, setUrl] = useState("");
  const [campaign, setCampaign] = useState("linkedin");
  async function attachLink() {
    setBusy(true); setErr(""); setNote("");
    try {
      const result = await makeLink(c.title || text.slice(0, 100), url.trim(), campaign.trim());
      if (!result.url) return setErr(result.error || "Unable to create link.");
      setText(value => value.trimEnd() + "\n\n" + result.url);
      setChecked(false);
      setUrl("");
      setNote("Link added. Save your edits or review and approve the post.");
    } catch { setErr("Unable to create link. Check your website and try again."); }
    finally { setBusy(false); }
  }
  const [checked, setChecked] = useState(false);
  const [when, setWhen] = useState<{ type: "next" } | { type: "at"; local: string }>({ type: "next" });
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [note, setNote] = useState("");
  const kind = c.kind as ContentKind;
  const dirty = text !== c.text;
  const locked = c.status === "scheduled";
  const checks = draftChecks(text, c.channel, kind, `${facts}\n${c.sourceNote ?? ""}`);
  const blocking = checks.some((x) => x.blocking && !x.ok);
  const allOk = checks.every((x) => x.ok);
  const st = stateOf(c, tz);
  const max = c.channel === "X" && kind !== "thread" ? 280 : c.channel === "LinkedIn" ? 3000 : 0;

  async function run(steps: (() => Promise<{ error?: string } & Record<string, unknown>>)[], done?: (r: Record<string, unknown>) => void) {
    setBusy(true); setErr(""); setNote("");
    let last: Record<string, unknown> = {};
    for (const s of steps) {
      const r = await s();
      if (r.error) { setBusy(false); setErr(r.error); router.refresh(); return; }
      last = r;
    }
    setBusy(false); done?.(last); router.refresh();
  }
  const saveStep = () => api("content", "PATCH", { id: c.id, text });
  const save = () => run([saveStep], () => setNote(c.status === "approved" ? "Saved. Editing cleared the approval: approve it again." : "Saved."));
  const scheduled = (r: Record<string, unknown>) => setNote(`Added to your publishing queue for ${fmt(String(r.scheduledAt), tz)}. Check the Queue or calendar later to see whether LinkedIn accepted it.`);
  const approveSchedule = () => run([...(dirty ? [saveStep] : []), () => api("content", "POST", { op: "approve_schedule", id: c.id, text, checked: true, when })], scheduled);
  const approveOnly = () => run([...(dirty ? [saveStep] : []), () => api("content", "POST", { op: "approve", id: c.id, checked: true })], () => setNote(`Approved. Copy it and post it on ${c.channel} yourself: Reframe doesn't post there.`));
  const schedule = () => run([() => api("content", "POST", { op: "schedule", id: c.id, when })], scheduled);
  const unapprove = () => run([() => api("content", "POST", { op: "unapprove", id: c.id })]);
  const remove = () => { if (confirm("Delete this from Content Studio? Anything already in your publishing queue stays there.")) run([() => api(`content?id=${encodeURIComponent(c.id)}`, "DELETE")], () => router.replace(STUDIO)); };

  // Replies store "Replying to:\n<the post>"; anything else is the mission, the chat question or the brief.
  const reply = c.sourceNote?.startsWith("Replying to:\n");
  const sourceTitle = reply ? "Replying to" : c.source === "task" ? "Today's mission" : c.source === "chat" ? "From your chat" : "Brief";
  const sourceText = (reply ? c.sourceNote!.slice("Replying to:\n".length) : c.sourceNote?.replace(/^Today's mission: /, "")) || c.taskTitle || "";
  return (
    <section aria-label="Selected draft" className="rounded-[28px] border border-line bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,.04)] sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[17px] font-semibold text-brand">{c.channel} {kind === "post" ? "draft" : kind} · <span className={st.tone}>{st.label}</span></div>
        <div className="flex flex-wrap gap-2">
          {max > 0 && <span className={`rounded-full border px-3 py-1 text-[13px] font-semibold ${[...text].length > max ? "border-red-200 bg-red-50 text-red-800" : "border-line bg-bg"}`}>{[...text].length} / {max.toLocaleString("en-US")}</span>}
          <span className="rounded-full border border-line bg-bg px-3 py-1 text-[13px] font-semibold">{sourceLabel(c)}</span>
        </div>
      </div>

      {sourceText && (
        <div className="mt-5 rounded-2xl bg-bg px-5 py-4">
          <div className="text-sm text-muted">{sourceTitle}</div>
          <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-[15px]">{sourceText}</p>
        </div>
      )}

      <label htmlFor={`txt-${c.id}`} className="mt-6 block text-[15px] font-semibold">{locked ? "Post text" : "Post text · edit before approving"}</label>
      {locked
        ? <p className="mt-2 whitespace-pre-wrap rounded-2xl border border-line p-5 text-[16px] leading-relaxed">{c.text}</p>
        : <textarea id={`txt-${c.id}`} className="field mt-2 min-h-56 !p-5 !text-[16px] leading-relaxed" value={text} onChange={(e) => { setText(e.target.value); setChecked(false); }} />}
      {!locked && c.channel === "LinkedIn" && c.kind === "post" && (
        <details className="my-4 rounded-xl border border-line p-4">
          <summary className="cursor-pointer font-semibold">Add tracking link</summary>
          <p className="mt-2 text-sm text-muted">Use the HTTPS domain in your <a className="underline" href="/dashboard/marketer/profile">Profile</a>.</p>
          <label className="mt-3 block text-sm">Destination
            <input className="field" type="url" value={url} placeholder="https://example.com/signup" onChange={e => setUrl(e.target.value)} />
          </label>
          <label className="mt-3 block text-sm">Campaign
            <input className="field" value={campaign} maxLength={80} onChange={e => setCampaign(e.target.value)} />
          </label>
          <button type="button" className="btn mt-3" disabled={busy || !url.trim() || !campaign.trim()} onClick={attachLink}>Insert link</button>
        </details>
      )}

      {!locked && (
        <div className={`mt-5 rounded-2xl px-5 py-4 ${allOk ? "bg-[#E7F5EC] text-[#1F6B3E]" : "bg-[#FFF4DF] text-amber-900"}`}>
          <div className="font-semibold">Pre-publish checks</div>
          <ul className="mt-1.5 space-y-0.5 text-[15px]">{checks.map((x) => <li key={x.text}>{x.ok ? "✓" : "⚠"} {x.text}</li>)}</ul>
          <p className="mt-2 text-sm text-[#3F444C]">Pattern checks can miss errors. Verify names, claims and context before posting.</p>
        </div>
      )}

      {c.status === "scheduled" ? (
        <div className="mt-6 space-y-3 text-[15px]">
          {c.post?.status === "posted" && c.post.urn && <a className="text-brand underline" href={`https://www.linkedin.com/feed/update/${c.post.urn}`} target="_blank" rel="noopener noreferrer">View the post on LinkedIn</a>}
          {c.post?.status === "failed" && <p className="text-red-700">LinkedIn didn&apos;t accept it: {c.post.error}</p>}
          {c.post?.status === "pending" && <p className="text-muted">Goes out at that time. The Queue shows whether LinkedIn accepted it.</p>}
          <div className="flex flex-wrap gap-2"><a className="btn" href="/dashboard/queue">Open Queue</a><a className="btn" href="/dashboard/calendar">Open calendar</a><CopyButton text={c.text} /></div>
        </div>
      ) : (<>
        <dl className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-[15px]">
          <div><dt className="inline font-semibold">Publish to</dt> <dd className="inline text-[#3F444C]">· {schedulable(c) ? `LinkedIn (${linkedin?.name || "your profile"})` : `You post it yourself on ${c.channel}`}</dd></div>
          {schedulable(c) && (
            <div className="flex flex-wrap items-center gap-2"><dt className="font-semibold">When</dt>
              <dd className="flex flex-wrap items-center gap-2 text-[#3F444C]">· {when.type === "next" ? (nextSlot ? `${nextSlot.label} (next free slot)` : "No free slot") : when.local.replace("T", " ")}
                {changing
                  ? <input type="datetime-local" aria-label="Pick a time" className="field !w-auto !py-1.5 !text-sm" defaultValue={nextSlot?.local}
                      onChange={(e) => e.target.value && setWhen({ type: "at", local: e.target.value })} />
                  : <button className="text-sm text-brand underline" onClick={() => setChanging(true)}>Change</button>}
                {when.type === "at" && <button className="text-sm text-muted underline" onClick={() => { setWhen({ type: "next" }); setChanging(false); }}>Use next slot</button>}
              </dd>
            </div>
          )}
        </dl>

        {c.status === "draft" && (
          <label className="mt-6 flex cursor-pointer items-center gap-3 text-[16px]">
            <input type="checkbox" className="h-6 w-6 shrink-0 accent-[#0a66c2]" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
            I checked names, claims and context in this post
          </label>
        )}
        {note && <p role="status" className="mt-4 text-[15px] font-semibold text-[#1F7A45]">{note}</p>}
        {err && <p role="alert" className="mt-4 text-sm text-red-700">{err} {/LinkedIn/.test(err) && /onnect/.test(err) && <a className="font-semibold underline" href="/api/linkedin/connect">Connect LinkedIn</a>}</p>}

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          <button className="mr-auto text-sm text-muted hover:text-ink" disabled={busy} onClick={remove}>Delete</button>
          {busy && <Spinner label="Working…" />}
          <CopyButton text={text} className="btn-lg" />
          <button className="btn btn-lg" disabled={busy || !dirty || !text.trim()} onClick={save}>Save changes</button>
          {c.status === "draft" && schedulable(c) && (linkedin
            ? <button className="btn btn-blue btn-lg" disabled={busy || !checked || blocking || (when.type === "next" && !nextSlot)}
                title={!checked ? "Tick the box above first" : blocking ? "Fix the checks marked ⚠ first" : undefined} onClick={approveSchedule}>Approve &amp; schedule</button>
            : <a className="btn btn-blue btn-lg" href="/api/linkedin/connect">Connect LinkedIn to schedule</a>)}
          {c.status === "draft" && !schedulable(c) && <button className="btn btn-blue btn-lg" disabled={busy || !checked || blocking} onClick={approveOnly}>Approve</button>}
          {c.status === "approved" && <button className="btn btn-lg" disabled={busy} onClick={unapprove}>Unapprove</button>}
          {c.status === "approved" && schedulable(c) && linkedin && <button className="btn btn-blue btn-lg" disabled={busy || dirty || blocking} onClick={schedule}>Schedule</button>}
        </div>
        {c.status === "approved" && dirty && <p className="mt-2 text-right text-xs text-muted">Saving an edit sends it back to draft for a fresh approval.</p>}
      </>)}
    </section>
  );
}

function NewDraft() {
  const [kind, setKind] = useState<ContentKind>("post");
  const [channel, setChannel] = useState("LinkedIn");
  const [brief, setBrief] = useState("");
  const [source, setSource] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go() {
    setBusy(true); setErr("");
    const r = await api<{ title: string; text: string; notes: string }>("content", "POST", { op: "generate", kind, channel, brief, source: kind === "reply" ? source : undefined });
    setBusy(false);
    if (r.error) return setErr(r.error);
    setDraft({ kind, channel, title: r.title, text: r.text, notes: r.notes, source: "studio", sourceNote: kind === "reply" ? `Replying to:\n${source}` : brief });
  }
  return (
    <section aria-labelledby="new-h" className="rounded-[28px] border border-line bg-white p-6 sm:p-8">
      <h2 id="new-h" className="text-xl">Write a new draft</h2>
      <p className="mt-1 text-sm text-muted">The Marketer already knows your business. Say what the piece should do.</p>
      <div className="mt-5 flex flex-wrap gap-4">
        <label className="text-sm font-semibold">Type
          <select className="field mt-1.5 !py-2.5" value={kind} onChange={(e) => setKind(e.target.value as ContentKind)}>{CONTENT_KINDS.map((k) => <option key={k}>{k}</option>)}</select>
        </label>
        <label className="text-sm font-semibold">Channel
          <input className="field mt-1.5 !py-2.5" list="mk-channels" value={channel} onChange={(e) => setChannel(e.target.value)} />
          <datalist id="mk-channels">{["LinkedIn", "X", "Reddit", "Email", "Blog"].map((c) => <option key={c} value={c} />)}</datalist>
        </label>
      </div>
      <label className="mt-4 block text-sm font-semibold">What should it say?
        <textarea className="field mt-1.5 h-24 !text-[15px] font-normal" placeholder="e.g. The #1 mistake our customers make before they find us" value={brief} onChange={(e) => setBrief(e.target.value)} />
      </label>
      {kind === "reply" && <label className="mt-4 block text-sm font-semibold">The post you&apos;re replying to
        <textarea className="field mt-1.5 h-24 !text-[15px] font-normal" value={source} onChange={(e) => setSource(e.target.value)} />
      </label>}
      {err && <p role="alert" className="mt-3 text-sm text-red-700">{err}</p>}
      <div className="mt-4 flex items-center gap-3">
        <button className="btn btn-dark btn-lg" disabled={busy || brief.trim().length < 3 || !channel.trim() || (kind === "reply" && source.trim().length < 10)} onClick={go}>{draft ? "Write another" : "Write draft"}</button>
        {busy && <Spinner label="Writing…" />}
      </div>
      {draft && <div className="mt-5"><DraftCard key={draft.text} draft={draft} onDiscard={() => setDraft(null)} /></div>}
    </section>
  );
}
