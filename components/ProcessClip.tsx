"use client";
import { useEffect, useRef, useState } from "react";

/**
 * A silent, looping "video" of the Reframe flow, drawn in HTML so it stays sharp and costs no download:
 * pick a tweet → Reframe rewrites it → you approve → it posts on schedule.
 * Plays only while on screen. With reduced motion it shows one still frame.
 */
// Design sizes: the whole clip is scaled to fit its container. Phones get a taller, single-column layout so text stays readable.
const WIDE = { W: 720, H: 450 }, NARROW = { W: 400, H: 440 }, BAR = 36;
const LOOP = 16000, STILL = 9200;

const TWEETS = [
  { text: "Shipped 14 features last month. Users asked for 2 of them.\n\nBuilding less is the hardest skill in indie hacking.", stats: "1.2k likes · 96 replies", rank: "#1 this week" },
  { text: "Your first 100 users won't come from launch day. They come from the 50 conversations after it.", stats: "640 likes · 41 replies", rank: "#2" },
  { text: "Wrote the docs before the code this week. Shipped twice as fast.", stats: "310 likes · 18 replies", rank: "#3" },
];
const HOOK = "Last month I shipped 14 features.\nUsers had asked for 2 of them.";
const BODY = ["The other 12 felt like progress. Then I looked at usage.", "Shipping is easy to measure. Value isn't.", "What's one feature you built that nobody asked for?"];
const FORMATS = ["Story", "Insight", "List", "Contrarian", "Short"];
const STEPS: [number, string][] = [[0, "Pick a proven tweet"], [3000, "Reframe rewrites it"], [7000, "You approve"], [10000, "It posts on schedule"]];

/** Cursor target (content coordinates) and whether it's mid-click, by time. */
function cursor(t: number, narrow: boolean) {
  const [start, tweet, rest, button] = narrow
    ? [[340, 380], [200, 84], [330, 220], [306, 346]]
    : [[640, 380], [360, 78], [660, 250], [612, 362]];
  const at = (xy: number[], click = false, on = true) => ({ x: xy[0], y: xy[1], click, on });
  if (t < 600) return at(start, false, t > 200);
  if (t < 3000) return at(tweet, t > 2200 && t < 2500);
  if (t < 7000) return at(rest);
  if (t < 10000) return at(button, t > 8300 && t < 8600);
  return at(button, false, false);
}

const fade = (on: boolean, extra = "") => `transition-all duration-500 ease-out ${on ? "opacity-100 translate-y-0" : `pointer-events-none opacity-0 ${extra}`}`;

export default function ProcessClip() {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(WIDE.W);
  const [t, setT] = useState(0);

  // Fit the fixed-size clip to the container width, like a video.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Play only while visible; reduced motion keeps the still frame.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setT(STILL); return; }
    let timer: ReturnType<typeof setInterval> | null = null;
    // Each time it scrolls into view it starts from the beginning, like a clip.
    const play = () => { if (timer) return; const start = Date.now(); setT(0); timer = setInterval(() => setT((Date.now() - start) % LOOP), 100); };
    const stop = () => { if (timer) clearInterval(timer); timer = null; };
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? play() : stop()), { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); stop(); };
  }, []);

  const narrow = width < 560;
  const { W, H } = narrow ? NARROW : WIDE;
  const scale = width / W;
  const step = STEPS.filter(([at]) => t >= at).length - 1;
  const c = cursor(t, narrow);
  const picked = t >= 2300;
  const list = t < 3000, rewrite = t >= 3000 && t < 10000, queue = t >= 10000;
  const approved = t >= 8400, toast = t >= 8800 && t < 10000, posted = t >= 12600;
  const ending = t >= LOOP - 700;

  return (
    <div ref={box} className="relative w-full overflow-hidden rounded-[28px] border border-line bg-white shadow-[0_20px_60px_-20px_rgba(17,20,25,.18)]" style={{ aspectRatio: `${W} / ${H}` }}
      role="img" aria-label="A tweet becomes a LinkedIn post: the top tweet of the week is picked, Reframe rewrites it for LinkedIn, the user clicks Approve & schedule, and it appears on the schedule and posts at 8:30 AM.">
      <div aria-hidden="true" className="absolute left-0 top-0 origin-top-left select-none" style={{ width: W, height: H, transform: `scale(${scale})` }}>
        {/* Window bar with the current step */}
        <div className="flex items-center gap-3 border-b border-line bg-[#FAFAF8] px-4" style={{ height: BAR }}>
          <span className="flex gap-1.5">{[0, 1, 2].map((i) => <i key={i} className="h-2.5 w-2.5 rounded-full bg-[#E1E1DC]" />)}</span>
          <span className="text-[12px] font-semibold">Reframe</span>
          <span className="ml-auto flex items-center gap-2 text-[12px] font-semibold">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-brand text-[11px] text-white">{step + 1}</span>
            <span key={step} className="animate-[clipIn_.4s_ease-out]">{STEPS[step][1]}</span>
          </span>
        </div>

        <div className={`relative transition-opacity duration-500 ${ending ? "opacity-0" : "opacity-100"}`} style={{ height: H - BAR }}>
          {/* 1. Top tweets */}
          <div className={`absolute inset-0 p-6 ${fade(list, "-translate-x-10")}`}>
            <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold"><span className="grid h-5 w-5 place-items-center rounded bg-ink text-[10px] text-white">X</span>Your top posts, last 7 days</div>
            <div className="space-y-2.5">
              {TWEETS.map((tw, i) => (
                <div key={i} className={`rounded-2xl border bg-white p-3.5 transition-all duration-300 ${i === 0 && picked ? "border-brand ring-2 ring-brand/25" : "border-line"} ${i > 0 && picked ? "opacity-40" : ""}`}>
                  <div className="flex items-start justify-between gap-3">
                    <p className="line-clamp-2 text-[13px] leading-snug">{tw.text.replace(/\s*\n+\s*/g, " ")}</p>
                    <span className={`chip shrink-0 !px-2 !py-0.5 text-[10px] ${i === 0 ? "bg-blue-50 text-brand" : "bg-black/5 text-muted"}`}>{tw.rank}</span>
                  </div>
                  <div className="mt-1.5 text-[11px] text-muted">{tw.stats}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 2–3. Rewrite + approve */}
          <div className={`absolute inset-0 ${fade(rewrite, "translate-y-3")}`}>
            {!narrow && <>
            <div className="absolute left-6 top-6 w-[236px] rounded-2xl border border-line bg-[#FAFAF8] p-3.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">On X</div>
              <p className="mt-2 whitespace-pre-line text-[12px] leading-snug text-[#3F444C]">{TWEETS[0].text}</p>
            </div>
            <div className="absolute left-[270px] top-[88px] text-xl text-brand">→</div>
            </>}
            <div className={`absolute flex flex-col rounded-2xl border border-line bg-white p-4 shadow-sm ${narrow ? "left-4 top-4 h-[372px] w-[368px]" : "left-[300px] top-6 h-[366px] w-[396px]"}`}>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-brand">On LinkedIn</span>
                <span className="ml-auto flex gap-1">{FORMATS.map((f, i) => <span key={f} className={`rounded-full px-2 py-0.5 text-[9.5px] font-semibold ${i === 0 ? "bg-ink text-white" : "bg-[#F0F0EC] text-[#3F444C]"}`}>{f}</span>)}</span>
              </div>
              <div className="mt-3 flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-brand text-[11px] font-bold text-white">JJ</span>
                <div className="leading-tight"><div className="text-[11px] font-semibold">You</div><div className="text-[10px] text-muted">Draft</div></div>
              </div>
              <p className={`mt-3 whitespace-pre-line text-[13px] font-semibold leading-relaxed ${fade(t >= 3600, "translate-y-1")}`}>{HOOK}</p>
              {BODY.map((l, i) => <p key={l} className={`mt-2 text-[12.5px] leading-relaxed text-[#3F444C] ${fade(t >= 4300 + i * 700, "translate-y-1")}`}>{l}</p>)}
              <div className="mt-auto flex items-center justify-end gap-2">
                <span className="rounded-full border border-line px-3.5 py-2 text-[12px] font-semibold">Edit</span>
                <span className={`rounded-full px-4 py-2 text-[12px] font-semibold text-white transition-all duration-200 ${approved ? "scale-[.97] bg-[#0B7A3E]" : "bg-ink"}`}>{approved ? "Approved ✓" : "Approve & schedule"}</span>
              </div>
            </div>
            <div className={`absolute ${narrow ? "bottom-[76px]" : "bottom-5"} left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-4 py-2 text-[12px] font-semibold text-white shadow-lg ${fade(toast, "translate-y-2")}`}>Scheduled for Tue 8:30 AM</div>
          </div>

          {/* 4. Schedule */}
          <div className={`absolute inset-0 p-6 ${fade(queue, "translate-y-3")}`}>
            <div className="flex items-baseline justify-between"><span className="font-display text-xl font-bold">Schedule</span><span className="text-[11px] text-muted">Only approved posts go out</span></div>
            <div className="mt-4 space-y-2.5">
              {[
                { day: "Tue", time: "8:30 AM", text: HOOK.replace("\n", " "), first: true },
                { day: "Wed", time: "8:30 AM", text: TWEETS[1].text, first: false },
                { day: "Thu", time: "8:30 AM", text: "Three things I stopped doing after my first paying customer…", first: false },
              ].map((q, i) => (
                <div key={i} className={`flex items-center gap-4 rounded-2xl border border-line bg-white p-3.5 ${fade(t >= 10300 + i * 250, "translate-y-2")}`}>
                  <div className="w-16 shrink-0 leading-tight"><div className="text-[12px] font-semibold">{q.day}</div><div className="text-[11px] text-muted">{q.time}</div></div>
                  <p className="min-w-0 flex-1 truncate text-[12.5px]">{q.text}</p>
                  {q.first
                    ? <span className={`chip shrink-0 !py-0.5 text-[10px] transition-colors duration-300 ${posted ? "bg-green-50 text-[#0B7A3E]" : "bg-blue-50 text-brand"}`}>{posted ? "Posted to LinkedIn ✓" : "Next up"}</span>
                    : <span className="chip shrink-0 bg-black/5 !py-0.5 text-[10px] text-muted">Scheduled</span>}
                </div>
              ))}
            </div>
            <div className={`mt-5 text-center text-[12px] text-muted ${fade(t >= 11200)}`}>Nothing posts without your OK.</div>
          </div>

          {/* Cursor */}
          <svg viewBox="0 0 20 20" className="absolute h-5 w-5 drop-shadow transition-all ease-in-out"
            style={{ left: c.x, top: c.y, opacity: c.on ? 1 : 0, transform: `scale(${c.click ? 0.8 : 1})`, transitionDuration: "1200ms, 1200ms, 300ms, 150ms" , transitionProperty: "left, top, opacity, transform" }}>
            <path d="M3 2l13 7.5-5.6 1.4L7.6 16.5z" fill="#0F1115" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
    </div>
  );
}
