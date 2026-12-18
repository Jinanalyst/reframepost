"use client";
import { useEffect, useId, useRef, useState } from "react";
import {objectiveInfo, type Objective} from "@/lib/growth";
import ObjectivePicker from "./ObjectivePicker";
import {makeLink} from "@/app/growth/actions";
import HookLab from "./HookLab";
import DraftLab from "./DraftLab";
import VoicePanel, { type Suggestion } from "./VoicePanel";
import Review from "./Review";
import { removed, readVoice, type SavedVoice } from "@/lib/voice";
import { useRouter } from "next/navigation";

import { FORMATS as FORMAT_IDS, FORMAT_LABELS, type Format } from "@/lib/ai/formats";
type Out = Record<Format, string>;
type Metrics = { likes: number; retweets: number; replies: number; quotes: number; bookmarks: number; impressions: number };
type Photo = { key: string; url: string; alt?: string };
export type TopTweet = { id: string; text: string; why: string; date: string; m: Metrics; photos: Photo[] };
/** An image on the post: a photo from the picked tweet (fetched by the server from pbs.twimg.com) or a file the user added. */
type Img = { id: string; url: string; alt: string } & ({ src: "x"; key: string } | { src: "upload"; file: File });
type Msg = { t: string; ok?: boolean; reconnect?: boolean; imageFailed?: boolean; id?: string };
const MAX_IMAGES = 4, MAX_BYTES = 5 * 1024 * 1024;
let imgSeq = 0;
const fromPhotos = (photos: Photo[]): Img[] => photos.slice(0, MAX_IMAGES).map((p) => ({ id: `i${++imgSeq}`, src: "x", key: p.key, url: p.url, alt: p.alt ?? "" }));
const dropUrls = (imgs: Img[]) => imgs.forEach((i) => { if (i.src === "upload") URL.revokeObjectURL(i.url); });
type XInfo = { username: string; lastSynced: string | null; syncsLeft: number; error: string | null } | null;
type Source = { text: string; tweetId?: string };

const FORMATS: [Format, string][] = FORMAT_IDS.map((k) => [k, FORMAT_LABELS[k]]);
const VISIBLE = 5;
const n = (v: number) => (v >= 10000 ? `${Math.round(v / 1000)}k` : v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v));
const count = (v: number, one: string, many: string) => `${n(v)} ${v === 1 ? one : many}`;

/** Zero values hidden, views always shown, singular/plural right: "1 like · 2 replies · 81 views". */
export function metricsLine(m: Metrics) {
  const parts: [number, string, string][] = [
    [m.likes, "like", "likes"], [m.retweets, "repost", "reposts"], [m.replies, "reply", "replies"],
    [m.quotes, "quote", "quotes"], [m.bookmarks, "bookmark", "bookmarks"],
  ];
  return [...parts.filter(([v]) => v > 0).map(([v, a, b]) => count(v, a, b)), count(m.impressions, "view", "views")].join(" · ");
}

/** Hook = what shows above "…see more": text before the first blank line, max 2 lines. */
function splitPost(text: string) {
  const t = text.replace(/\r\n?/g, "\n").trim();
  const m = /\n[ \t]*\n/.exec(t);
  const lines = (m ? t.slice(0, m.index) : t).split("\n");
  const rest = [lines.slice(2).join("\n").trim(), m ? t.slice(m.index + m[0].length).trim() : ""].filter(Boolean);
  return { hook: lines.slice(0, 2).join("\n").trim(), body: rest.join("\n\n") };
}
const initials = (name: string | null) => (name ? name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase() : "You");

type SrcTab = "top" | "recent" | "paste";
type ListTab = Exclude<SrcTab, "paste">;
const SRC_TABS: [SrcTab, string][] = [["top", "Top tweets"], ["recent", "Recent tweets"], ["paste", "Paste a tweet"]];

export default function Reframer({ savedVoice, voiceDna = null, accountId, nextSlot, nextSlotLocal, tz, x, top, recent, linkedin, initialPaste, initialObjective, business }: {
  savedVoice: SavedVoice; accountId:string;
  /** Voice DNA summary when learned (lib/voice-dna). */
  voiceDna?: { posts: number; source: string } | null;
  /** From the Business Profile: the objective its main goal maps to, and the website for tracking links. */
  business?: { fromGoal: Objective | null; website: string } | null;
  nextSlot: string | null; nextSlotLocal: string | null; tz: string; x: XInfo; top: TopTweet[]; recent: TopTweet[];
  linkedin: { connected: boolean; expired: boolean; name: string | null };
  /** Text to open in the Paste tab (e.g. "Send to LinkedIn" from X Autopilot). */
  initialPaste?: string;
  /** Objective to preselect (e.g. from a recommended post on Today). */
  initialObjective?: Objective;
}) {
  const [fallback,setFallback]=useState<Format[]>([]);
  const [suggestion,suggest]=useState<Suggestion|null>(null);
  const seen=useRef(new Set<Format>());
  const baseline=useRef<Out|null>(null);
  const typed=useRef(new Set<Format>()); // formats the user edited by hand: Voice DNA learns only from those
  function finishEdit(){
    setEditing(!editing);
    if(!editing || !baseline.current || !text.trim() || seen.current.has(tab)) return;
    const original=baseline.current[tab];
    const kinds:Suggestion[]=removed(original,text);
    if(text.length<original.length*0.7) kinds.push("short");
    if(!kinds.length) return;
    seen.current.add(tab);
    const profile=readVoice(savedVoice).profile;
    for(const k of kinds){
      if(k==="short"?profile.length==="short":profile[k]) continue;
      try {
        const key="rf-edit:"+accountId+":"+k;
        if(localStorage.getItem(key)==="1"){
          localStorage.removeItem(key);
          suggest(k);break;
        }
        localStorage.setItem(key,"1");
      } catch { /* Storage is optional. */ }
    }
  }
  const router = useRouter();
  const uid = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [srcTab, setSrcTab] = useState<SrcTab>(x && !initialPaste ? "top" : "paste");
  const [showAll, setShowAll] = useState(false);
  const [tweet, setTweet] = useState(initialPaste ?? "");
  const [src, setSrc] = useState<Source>({ text: "" });
  const [pending, setPending] = useState<Source | null>(null); // what's being reframed right now
  const [picked, setPicked] = useState<{ t: TopTweet; i: number; from: ListTab } | null>(null);
  const [out, setOut] = useState<Out | null>(null);
  const [tab, setTab] = useState<Format>("story");
  const [text, setText] = useState("");
  const [objective,setObjective]=useState<string>(initialObjective ?? "");
  const [panel, setPanel] = useState<"post" | "tools">("post"); // result: LinkedIn preview, or Content Score & Hook Lab
  const [scoreOnly, setScoreOnly] = useState<string | null>(null); // Paste tab → "Just score it": the pasted draft, checked without reframing
  const [used,setUsed]=useState<Objective|null>(null); // the objective the current drafts were written for
  const [variation, setVariation] = useState(0);
  const [busy, setBusy] = useState<string>("");
  const [msg, setMsg] = useState<Msg>({ t: "" });
  const [images, setImages] = useState<Img[]>([]); // independent of the format tab: same images for every version
  const [imgErr, setImgErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [pickTime, setPickTime] = useState(false);
  const [local, setLocal] = useState("");
  const [syncMsg, setSyncMsg] = useState(x?.error ?? "");
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(()=>{
    if(!new URLSearchParams(location.search).has("strategy"))return;
    const key="growthDraft:"+accountId;
    const raw=sessionStorage.getItem(key);
    if(!raw)return;
    sessionStorage.removeItem(key);
    const result=JSON.parse(raw);
    setSrcTab("paste");setTweet(result.source);setSrc({text:result.source});
    setTab(result.format);setText(result.text);setObjective(result.objective);setUsed(result.objective&&objectiveInfo[result.objective as Objective]?result.objective:null);
    setOut({...result.outputs,[result.format]:result.text});baseline.current=result.outputs;
    setFallback(result.fallback||[]);
  },[accountId]);
  const [copied, setCopied] = useState(false);
  const [inVoice, setInVoice] = useState(false);

  // A reframed tweet is marked used and drops out of its list on refresh: keep the picked one in its place so it stays "Selected".
  const listFor = (kind: ListTab) => {
    const base = kind === "top" ? top : recent;
    return picked?.from === kind && !base.some((t) => t.id === picked.t.id) ? [...base.slice(0, picked.i), picked.t, ...base.slice(picked.i)] : base;
  };
  const switchTab = (to: SrcTab) => { if (to !== srcTab) { setSrcTab(to); setShowAll(false); } };

  async function gen(v: number, from?: Source) {
    const source = from ?? src;
    setBusy("gen"); setPending(source); setMsg({ t: "" }); setPickTime(false); setScoreOnly(null); setPanel("post");
    requestAnimationFrame(() => {
      const el = document.getElementById("result");
      if (el && el.getBoundingClientRect().top > window.innerHeight * 0.6) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    const r = await fetch("/api/rewrite", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({objective:objective||undefined,...(source.tweetId ? { tweetId: source.tweetId, variation: v } : { tweet: source.text, variation: v })}) });
    const j = await r.json().catch(() => ({}));
    setBusy(""); setPending(null);
    if (!r.ok) return setMsg({ t: j.error || "Server error. Please try again." });
    setSrc({ text: j.source ?? source.text, tweetId: source.tweetId }); setOut(j.outputs); baseline.current=j.outputs; seen.current.clear(); typed.current.clear(); setInVoice(!!j.voice); setFallback(j.fallback??[]); setUsed(j.objective??null); setVariation(v); setText(j.outputs[tab]);
    setExpanded(false); setEditing(false);
    if (source.tweetId) router.refresh(); // the tweet is now marked used
  }
  function replaceImages(next: Img[]) {
    setImages((prev) => { dropUrls(prev.filter((p) => !next.includes(p))); return next; });
    setImgErr("");
  }
  function pickTweet(t: TopTweet, i: number, from: ListTab) {
    setPicked({ t, i, from }); setTweet("");
    replaceImages(fromPhotos(t.photos ?? [])); // the tweet's photos come along automatically
    gen(0, { text: t.text, tweetId: t.id });
  }
  function pick(k: Format) { if(editing) finishEdit(); setTab(k); setExpanded(false); if (out) setText(out[k]); }

  function addFiles(list: FileList | null) {
    const files = [...(list ?? [])];
    if (fileRef.current) fileRef.current.value = "";
    const room = MAX_IMAGES - images.length;
    const ok = files.filter((f) => (f.type === "image/jpeg" || f.type === "image/png") && f.size <= MAX_BYTES).slice(0, room);
    const problems = [
      files.some((f) => f.type !== "image/jpeg" && f.type !== "image/png") && "Only JPG and PNG images.",
      files.some((f) => f.size > MAX_BYTES) && "Each image must be 5 MB or less.",
      files.filter((f) => (f.type === "image/jpeg" || f.type === "image/png") && f.size <= MAX_BYTES).length > room && `Max ${MAX_IMAGES} images per post.`,
    ].filter(Boolean);
    setImgErr(problems.join(" "));
    if (ok.length) setImages((prev) => [...prev, ...ok.map((file): Img => ({ id: `i${++imgSeq}`, src: "upload", file, url: URL.createObjectURL(file), alt: "" }))]);
  }
  function removeImage(id: string) {
    setImages((prev) => { dropUrls(prev.filter((p) => p.id === id)); return prev.filter((p) => p.id !== id); });
    setImgErr("");
  }
  const setAlt = (id: string, alt: string) => setImages((prev) => prev.map((p) => (p.id === id ? { ...p, alt } : p)));

  const fmtAt = (iso: string) => new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  const withImages = (n: number) => (n ? ` with ${n} image${n === 1 ? "" : "s"}` : "");

  async function schedule(when: { type: "now" } | { type: "at"; local: string }) {
    setBusy(when.type); setMsg({ t: "" });
    // Uploads go as files; X photos as their media key (the server looks the URL up itself).
    const form = new FormData();
    const refs = images.map((im) => {
      if (im.src === "x") return { source: "x", key: im.key, alt: im.alt };
      form.append("files", im.file);
      return { source: "upload", file: form.getAll("files").length - 1, alt: im.alt };
    });
    // `generated` = the AI's text before the user's own edits: Voice DNA learns from what they changed.
    form.append("payload", JSON.stringify({ sourceText: src.text, tweetId: src.tweetId, format: tab, text, generated: typed.current.has(tab) ? baseline.current?.[tab] : undefined, when, images: refs, approve: true }));
    const r = await fetch("/api/schedule", { method: "POST", body: form }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok) return setMsg({ t: j.error || "Server error. Please try again.", reconnect: j.reconnect, imageFailed: j.imageFailed, id: j.id });
    setPickTime(false); setLocal("");
    if (!j.posted) {
      // Scheduled: continue on Schedule, which shows the post on the calendar and a confirmation toast.
      const note = `Scheduled for ${fmtAt(j.scheduledAt)} (${tz})${withImages(j.images)}.`;
      return router.push("/app/schedule?" + new URLSearchParams({ tab: "calendar", day: new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(j.scheduledAt)), toast: note }));
    }
    setMsg({ t: `Posted to LinkedIn${withImages(j.images)}.`, ok: true });
    router.refresh();
  }
  /** After an image upload failed on Post now: try again with the same draft, or drop its images and post the text. */
  async function retryPost(dropImages: boolean) {
    if (!msg.id) return;
    setBusy(dropImages ? "noimg" : "retry");
    const r = await fetch("/api/schedule", { method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: msg.id, retry: true, dropImages }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok) return setMsg({ t: j.error || "Server error. Please try again.", reconnect: j.reconnect, imageFailed: j.imageFailed, id: j.id ?? msg.id });
    if (dropImages) replaceImages([]);
    setMsg({ t: dropImages ? "Posted to LinkedIn without images." : "Posted to LinkedIn.", ok: true });
    router.refresh();
  }
  async function sync() {
    setBusy("sync"); setSyncMsg("");
    const r = await fetch("/api/x/sync", { method: "POST" });
    const j = await r.json().catch(() => ({})); setBusy("");
    setSyncMsg(r.ok ? (j.fetched ? `Fetched ${j.fetched} new post${j.fetched === 1 ? "" : "s"}.` : "No new posts since last sync.") : j.error || "Sync failed.");
    router.refresh();
  }
  async function copy() {
    await navigator.clipboard.writeText(text);
    setCopied(true); setTimeout(() => setCopied(false), 1500);
  }
  function tabKey(e: React.KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const cur = SRC_TABS.findIndex(([k]) => k === srcTab), last = SRC_TABS.length - 1;
    const i = e.key === "Home" ? 0 : e.key === "End" ? last : e.key === "ArrowRight" ? (cur === last ? 0 : cur + 1) : (cur === 0 ? last : cur - 1);
    switchTab(SRC_TABS[i][0]); tabRefs.current[i]?.focus();
  }

  const canPost = linkedin.connected && !linkedin.expired;
  const valid = !!out && !!text.trim() && text.length <= 3000;
  const { hook, body } = splitPost(text);
  const syncErr = /Reconnect|error|used all|failed/i.test(syncMsg);
  const tabCls = (on: boolean) => `-mb-px inline-flex h-12 items-center border-b-2 px-3.5 text-sm font-semibold transition ${on ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`;
  const outline = "inline-flex min-h-[44px] items-center justify-center rounded-full border border-line bg-white px-5 text-sm font-semibold text-ink transition hover:border-ink/30 disabled:cursor-not-allowed disabled:text-[#A3A7AD] disabled:hover:border-line cursor-pointer";

  return (
    <div className="mt-7 flex flex-wrap items-start gap-6">
      <ObjectivePicker value={objective} onChange={setObjective} fromGoal={business?.fromGoal ?? null}/>
      <VoicePanel dna={voiceDna} saved={savedVoice} recent={recent.map(t=>t.text)} suggestion={suggestion} dismiss={()=>{suggest(null);router.refresh();}}/>
      {/* ---------- Source ---------- */}
      <section aria-label="Source" className="min-w-0 max-w-[520px] flex-[1_1_400px] rounded-2xl border border-line bg-white">
        <div role="tablist" aria-label="Source" className="flex gap-1 border-b border-line px-2">
          {SRC_TABS.map(([k, l], i) => (
            <button key={k} ref={(el) => { tabRefs.current[i] = el; }} role="tab" type="button" id={`${uid}-tab-${k}`} aria-controls={`${uid}-panel-${k}`}
              aria-selected={srcTab === k} tabIndex={srcTab === k ? 0 : -1} onClick={() => switchTab(k)} onKeyDown={tabKey} className={tabCls(srcTab === k)}>{l}</button>
          ))}
        </div>

        {(["top", "recent"] as const).map((kind) => {
          const list = listFor(kind);
          const shown = showAll ? list : list.slice(0, VISIBLE);
          return (
        <div key={kind} role="tabpanel" id={`${uid}-panel-${kind}`} aria-labelledby={`${uid}-tab-${kind}`} hidden={srcTab !== kind} className="p-5">
          {!x ? (
            <div className="py-6 text-center">
              <p className="text-sm text-muted">Connect X (read-only) and we&apos;ll rank your recent posts so the best ones are one click away.</p>
              <a href="/api/x/connect" className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-full bg-ink px-5 text-sm font-semibold text-white hover:bg-ink/90">Connect X to see your best tweets</a>
            </div>
          ) : (<>
            <div className="flex items-center justify-between gap-3">
              <p className="min-w-0 text-[13px] text-muted">@{x.username} · {x.lastSynced ? `synced ${x.lastSynced}` : "not synced yet"}</p>
              <button type="button" onClick={sync} disabled={!!busy || x.syncsLeft === 0} title="Manual syncs are limited because X charges per post read"
                className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center rounded-full border border-line bg-white px-3.5 text-[13px] font-semibold text-ink hover:border-ink/30 disabled:cursor-not-allowed disabled:text-[#A3A7AD]">
                {busy === "sync" ? "Syncing…" : `Sync now · ${x.syncsLeft} left`}
              </button>
            </div>
            {syncMsg && <p role={syncErr ? "alert" : "status"} className={`mt-2 text-xs ${syncErr ? "text-red-700" : "text-muted"}`}>{syncMsg}{syncMsg.includes("Reconnect X") && <> · <a className="font-semibold underline" href="/api/x/connect">Reconnect X</a></>}</p>}

            <ol className="mt-4 space-y-2.5">
              {!list.length && <li className="rounded-xl bg-black/[.03] p-4 text-sm text-muted">{kind === "top" ? "No picks yet." : "No recent posts yet. Sync to fetch your latest."} We skip replies, retweets, link-only posts, posts under 80 characters and ones you&apos;ve already reframed.</li>}
              {shown.map((t) => {
                const sel = picked?.t.id === t.id;
                const loading = busy === "gen" && pending?.tweetId === t.id;
                return (
                  <li key={t.id} className={`rounded-xl px-4 py-3.5 transition ${sel ? "border-2 border-brand bg-[#F5F9FE] px-[15px] py-[13px]" : "border border-line"}`}>
                    <div className="flex items-center justify-between gap-3">
                      {t.why ? <span className="truncate rounded-full bg-[#E8F1FB] px-2.5 py-0.5 text-xs font-semibold text-brand">{t.why}</span> : <span />}
                      <span className="shrink-0 text-xs text-muted">{t.date}</span>
                    </div>
                    <p className="mt-2 line-clamp-3 whitespace-pre-line break-words text-sm leading-[1.5]">{t.text}</p>
                    <div className="mt-2.5 flex items-center justify-between gap-3">
                      <span className="min-w-0 text-xs text-muted">{metricsLine(t.m)}</span>
                      <button type="button" aria-pressed={sel} disabled={!!busy && !loading} onClick={() => { if (!sel || !out) pickTweet(t, list.indexOf(t), kind); }}
                        className={`inline-flex min-h-[36px] shrink-0 cursor-pointer items-center rounded-full px-4 text-[13px] font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${sel ? "bg-brand" : "bg-ink hover:bg-ink/90"}`}>
                        {loading ? "Reframing…" : sel ? "Selected" : "Reframe this →"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
            {list.length > VISIBLE && (
              <button type="button" onClick={() => setShowAll((s) => !s)} aria-expanded={showAll}
                className="mt-2.5 min-h-[44px] w-full cursor-pointer rounded-xl border border-dashed border-[#D2D2CC] bg-[#FAFAF8] text-sm font-semibold text-[#3F444C] hover:border-ink/30">
                {showAll ? "Show less" : `Show ${list.length - VISIBLE} more`}
              </button>
            )}
          </>)}
        </div>
          );
        })}

        <div role="tabpanel" id={`${uid}-panel-paste`} aria-labelledby={`${uid}-tab-paste`} hidden={srcTab !== "paste"} className="p-5">
          <label className="text-sm font-semibold" htmlFor={`${uid}-paste`}>Paste any tweet</label>
          <textarea id={`${uid}-paste`} rows={6} className="mt-2 w-full resize-y rounded-xl border border-line bg-white px-3.5 py-3 text-sm leading-[1.5] outline-none focus:border-brand"
            value={tweet} onChange={(e) => setTweet(e.target.value)} placeholder="Your first 10 customers won't come from ads. They'll come from replies." maxLength={1500} aria-describedby={`${uid}-paste-help`} />
          <p id={`${uid}-paste-help`} className="mt-1.5 text-xs text-muted">No X account needed. Links are removed before rewriting. Images aren&apos;t copied from the tweet: add your own after reframing.</p>
          <button type="button" disabled={!!busy || tweet.trim().length < 10} onClick={() => { setPicked(null); replaceImages(images.filter((im) => im.src === "upload")); gen(0, { text: tweet }); }}
            className="mt-4 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-full bg-ink text-sm font-semibold text-white hover:bg-ink/90 disabled:cursor-not-allowed disabled:opacity-50">
            {busy === "gen" && pending && !pending.tweetId ? "Reframing…" : "Reframe it →"}
          </button>
          <button type="button" disabled={!!busy || tweet.trim().length < 10} onClick={() => setScoreOnly(tweet)}
            className="mt-2 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-full border border-line bg-white text-sm font-semibold text-ink hover:border-ink/30 disabled:cursor-not-allowed disabled:opacity-50">
            Just score this draft
          </button>
        </div>
      </section>

      {/* ---------- LinkedIn versions ---------- */}
      <section id="result" aria-label="LinkedIn versions" className="min-w-0 flex-[999_1_480px] scroll-mt-6 rounded-2xl border border-line bg-white p-5">
        {scoreOnly !== null ? (
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg">Score your draft</h2>
              <button type="button" className="text-sm font-semibold text-brand hover:underline" onClick={() => setScoreOnly(null)}>← Back to LinkedIn versions</button>
            </div>
            <DraftLab key={scoreOnly} initial={scoreOnly} compact />
          </div>
        ) : (<>
        {out && busy!=="gen" && used && <p className="mb-3 flex flex-wrap items-center gap-2 text-xs"><span className="chip bg-[#E8F1FB] text-brand">Goal: {used}</span><span className="text-muted">{objectiveInfo[used].ending}</span>{(()=>{const want=(objective||business?.fromGoal||null) as Objective|null; return want && want!==used && <button type="button" disabled={!!busy} onClick={()=>gen(variation)} className="cursor-pointer font-semibold text-brand hover:underline">Rewrite for {want} →</button>;})()}</p>}
        {out && busy!=="gen" && (
          <div role="tablist" aria-label="Draft view" className="mb-4 inline-flex rounded-full border border-line bg-[#F6F6F3] p-1">
            {([["post", "LinkedIn post"], ["tools", "Score & hooks"]] as const).map(([k, l]) => (
              <button key={k} type="button" role="tab" id={`${uid}-view-${k}`} aria-controls={`${uid}-view-panel-${k}`} aria-selected={panel === k}
                onClick={() => { if (k === "tools" && editing) finishEdit(); setPanel(k); }}
                className="min-h-[36px] cursor-pointer rounded-full px-4 text-[13px] font-semibold text-muted aria-selected:bg-white aria-selected:text-ink aria-selected:shadow-sm">{l}</button>
            ))}
          </div>
        )}
        <div role="group" aria-label="Format" className="flex flex-wrap gap-2">
          {FORMATS.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => pick(k)}
              className={`inline-flex min-h-[36px] cursor-pointer items-center rounded-full px-4 text-[13px] font-semibold transition ${tab === k ? "bg-ink text-white" : "bg-[#F0F0EC] text-[#3F444C] hover:bg-[#E6E6E1]"}`}>{l}</button>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-line" aria-live="polite" aria-busy={busy === "gen"}>
          {busy === "gen" && pending ? (
            <div className="p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-brand">Reframing</div>
              <p className="mt-2 line-clamp-3 whitespace-pre-line break-words border-l-2 border-[#CFE0F3] pl-3 text-sm leading-[1.5] text-[#3F444C]">{pending.text}</p>
              <div className="mt-5 space-y-2.5 motion-safe:animate-pulse" aria-hidden="true">
                <div className="h-3 w-11/12 rounded-full bg-[#E3EEF9]" /><div className="h-3 w-4/5 rounded-full bg-[#E3EEF9]" />
                <div className="h-3 w-3/5 rounded-full bg-[#E3EEF9]" /><div className="h-3 w-2/3 rounded-full bg-[#E3EEF9]" />
              </div>
              <p className="mt-5 text-center text-sm text-muted">Writing 5 versions…</p>
            </div>
          ) : out ? (<>
            <article className="p-5" role="tabpanel" id={`${uid}-view-panel-post`} aria-labelledby={`${uid}-view-post`} hidden={panel !== "post"}>
              {fallback.includes(tab) && <p className="mb-3 text-sm text-amber-900">This format failed the checks. Showing a draft from another format instead.</p>}
              <div className="flex items-center gap-3">
                <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white">{initials(linkedin.name)}</span>
                <div className="min-w-0 flex-1 leading-tight"><div className="truncate text-sm font-semibold">{linkedin.name || "Your name"}</div><div className="text-xs text-muted">LinkedIn preview · {FORMATS.find(([k]) => k === tab)![1]}{inVoice && <> · <a href="/app/settings?tab=voice" className="font-semibold text-brand hover:underline">in your voice</a></>}</div></div>
                <button type="button" onClick={finishEdit} aria-pressed={editing}
                  className="inline-flex min-h-[36px] cursor-pointer items-center rounded-full border border-line px-3.5 text-[13px] font-semibold hover:border-ink/30">{editing ? "Done" : "Edit"}</button>
              </div>
              {editing ? (
                <textarea aria-label="Edit LinkedIn post" className="mt-4 h-72 w-full rounded-xl border border-line px-3.5 py-3 text-sm leading-relaxed outline-none focus:border-brand" value={text} onChange={(e) => {setText(e.target.value);setOut({...out,[tab]:e.target.value});typed.current.add(tab);}} />
              ) : (<>
                <p className="mt-4 whitespace-pre-line break-words text-sm font-semibold leading-relaxed">{hook}</p>
                {body && (<>
                  <div id={`${uid}-body`} inert={!expanded} aria-hidden={!expanded}
                    className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
                    <div className="overflow-hidden"><p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-[#3F444C]">{body}</p></div>
                  </div>
                  <button type="button" aria-expanded={expanded} aria-controls={`${uid}-body`} onClick={() => setExpanded((v) => !v)}
                    className="-ml-1 flex min-h-[44px] cursor-pointer items-center rounded px-1 text-sm font-semibold text-muted hover:underline">
                    {expanded ? "…show less" : "…see more"}
                  </button>
                </>)}
              </>)}
              <div className="mt-3">
                {images.length > 0 && (
                  <ul aria-label="Images" className="grid grid-cols-2 gap-2">
                    {images.map((im, i) => (
                      <li key={im.id} className={images.length === 1 || (images.length === 3 && i === 0) ? "col-span-2" : ""}>
                        <div className="relative overflow-hidden rounded-lg border border-line bg-[#F6F6F3]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={im.url} alt={im.alt} referrerPolicy="no-referrer"
                            className={`w-full object-cover ${images.length === 1 ? "max-h-[420px]" : "aspect-[4/3]"}`} />
                          <button type="button" onClick={() => removeImage(im.id)} aria-label={`Remove image ${i + 1}`} disabled={!!busy}
                            className="absolute right-1.5 top-1.5 grid h-8 w-8 cursor-pointer place-items-center rounded-full bg-black/65 text-lg leading-none text-white hover:bg-black/80 disabled:cursor-not-allowed">×</button>
                          {im.src === "x" && <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">From your tweet</span>}
                        </div>
                        <label className="sr-only" htmlFor={`${uid}-alt-${im.id}`}>Alt text for image {i + 1}</label>
                        <input id={`${uid}-alt-${im.id}`} type="text" value={im.alt} maxLength={1000} onChange={(e) => setAlt(im.id, e.target.value)}
                          placeholder="Alt text: describe the image" className="mt-1.5 min-h-[36px] w-full rounded-lg border border-line px-2.5 text-[13px] outline-none focus:border-brand" />
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <input ref={fileRef} type="file" accept="image/jpeg,image/png" multiple hidden onChange={(e) => addFiles(e.target.files)} />
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={!!busy || images.length >= MAX_IMAGES}
                    className="inline-flex min-h-[36px] cursor-pointer items-center rounded-full border border-line px-3.5 text-[13px] font-semibold hover:border-ink/30 disabled:cursor-not-allowed disabled:text-[#A3A7AD]">+ Add image</button>
                  <span className="text-xs text-muted">{images.length}/{MAX_IMAGES} · JPG or PNG, max 5 MB each</span>
                </div>
                {imgErr && <p role="alert" className="mt-1.5 text-xs text-red-700">{imgErr}</p>}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 text-xs text-muted">
                <span className={text.length > 3000 ? "text-red-700" : ""}>{text.length.toLocaleString()} / 3,000{hook.length > 210 ? " · hook is long" : ""}</span>
                <button type="button" disabled={!!busy} onClick={() => gen(variation + 1)}
                  className="inline-flex min-h-[36px] cursor-pointer items-center rounded-full px-2 text-[13px] font-semibold text-ink hover:bg-[#F0F0EC] disabled:opacity-50">↻ Regenerate</button>
              </div>
              <details key={used ?? "none"} open={!!used && objectiveInfo[used].link} className="my-4 text-sm"><summary className="cursor-pointer font-semibold text-brand">Add tracking link{used && objectiveInfo[used].link ? " · recommended for this goal" : ""}</summary>
              <form className="mt-3 grid gap-2" action={async form=>{
                const result=await makeLink(text,String(form.get("url")),String(form.get("campaign")));
                if(!result.url)return setMsg({t:result.error||"Could not create link"});
                const next=text+"\n\n"+result.url;
                setText(next);setOut({...out,[tab]:next});setExpanded(true);
              }}>
              <input className="field" type="url" name="url" placeholder="Destination URL" defaultValue={business?.website || undefined} required/>
              <input className="field" name="campaign" defaultValue={used ? "linkedin-"+used.toLowerCase().replace(/\s+/g,"-") : "linkedin"} aria-label="UTM campaign" maxLength={80} required/>
              <button className="btn" disabled={!!busy}>Generate &amp; insert URL</button>
              </form></details>
              <Review source={src.text} text={text}/>
              {suggestion && <button className="btn mt-2" onClick={()=>document.querySelector("#voice-panel")?.scrollIntoView({block:"center"})}>Review writing preference ↑</button>}
            </article>
            <div id={`${uid}-view-panel-tools`} role="tabpanel" aria-labelledby={`${uid}-view-tools`} hidden={panel !== "tools"} className="px-5 pb-5">
              <p className="pt-4 text-sm text-muted">Checking the {FORMATS.find(([k]) => k === tab)![1]} version. Applied changes go straight into the post.</p>
              <HookLab key={tab} source={src.text} text={text} locked={!!busy || editing} apply={value=>{setText(value);setOut({...out,[tab]:value});setExpanded(true);setPickTime(false);setMsg({t:""});setPanel("post");}}/>
            </div>
          </>) : (
            <div className="p-5">
              <div aria-hidden="true" className="opacity-45">
                <div className="flex items-center gap-3"><div className="h-10 w-10 rounded-full bg-[#E6E6E1]" /><div className="space-y-1.5"><div className="h-2.5 w-28 rounded-full bg-[#E6E6E1]" /><div className="h-2 w-20 rounded-full bg-[#E6E6E1]" /></div></div>
                <div className="mt-5 space-y-2.5"><div className="h-2.5 w-11/12 rounded-full bg-[#E6E6E1]" /><div className="h-2.5 w-3/4 rounded-full bg-[#E6E6E1]" /><div className="h-2.5 w-1/2 rounded-full bg-[#E6E6E1]" /></div>
              </div>
              <div className="pb-4 pt-9 text-center">
                <p className="font-display text-xl font-bold"><span aria-hidden="true">← </span>Pick a tweet to start</p>
                <p className="mt-1 text-sm text-muted">You&apos;ll get 5 LinkedIn versions here: Story, Insight, List, Contrarian and Short.</p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className={`${outline} flex-[1_1_120px]`} disabled={!out || !text.trim()} onClick={copy}>{copied ? "Copied" : "Copy"}</button>
          <button type="button" className={`${outline} flex-[1_1_120px]`} disabled={!!busy || !valid || !canPost} onClick={() => schedule({ type: "now" })}>{busy === "now" ? "Posting…" : "Approve & post now"}</button>
          <button type="button" aria-expanded={pickTime} disabled={!!busy || !valid || !canPost}
            onClick={() => { if (!pickTime && !local && nextSlotLocal) setLocal(nextSlotLocal); setPickTime((p) => !p); }}
            className="inline-flex min-h-[44px] flex-[2_1_240px] cursor-pointer items-center justify-center rounded-full bg-brand px-5 text-sm font-semibold text-white transition hover:bg-brand/90 disabled:cursor-not-allowed disabled:bg-[#CDD0D5]">
            {nextSlot ? `Schedule · Next slot ${nextSlot}` : "Schedule"}
          </button>
        </div>
        {out && !canPost && (
          <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-muted">
            {linkedin.expired ? "Your LinkedIn connection expired." : "Connect LinkedIn to post or schedule."}
            <a className="font-semibold text-brand underline" href="/api/linkedin/connect">{linkedin.expired ? "Reconnect LinkedIn" : "Connect LinkedIn"}</a>
          </p>
        )}
        {pickTime && valid && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-[#F6F6F3] p-3">
            <input type="datetime-local" aria-label="Post date and time" className="min-h-[44px] rounded-xl border border-line bg-white px-3 text-sm outline-none focus:border-brand"
              value={local} onChange={(e) => setLocal(e.target.value)} />
            <span className="text-sm text-muted">{tz}{local && local === nextSlotLocal ? " · your next free slot" : ""}</span>
            <button type="button" disabled={!!busy || !local} onClick={() => schedule({ type: "at", local })}
              className="ml-auto inline-flex min-h-[44px] cursor-pointer items-center rounded-full bg-ink px-5 text-sm font-semibold text-white hover:bg-ink/90 disabled:opacity-50">{busy === "at" ? "Scheduling…" : "Approve & schedule"}</button>
          </div>
        )}
        {msg.t && <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm ${msg.ok ? "text-green-800" : "text-red-700"}`}>{msg.t} {msg.ok && <a className="font-semibold underline" href="/app/schedule?tab=published">View in Schedule</a>}{msg.reconnect && <a className="font-semibold underline" href="/api/linkedin/connect">Reconnect LinkedIn</a>}</p>}
        {msg.imageFailed && msg.id && !msg.reconnect && (
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={outline} disabled={!!busy} onClick={() => retryPost(false)}>{busy === "retry" ? "Retrying…" : "Retry"}</button>
            <button type="button" className={outline} disabled={!!busy} onClick={() => retryPost(true)}>{busy === "noimg" ? "Posting…" : "Post without image"}</button>
          </div>
        )}
        </>)}
      </section>
    </div>
  );
}
