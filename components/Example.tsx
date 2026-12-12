"use client";
import { useState } from "react";
import type { Format } from "@/lib/ai/formats";

type Post = { hook: string; body: string };
type Out = Record<Format, Post>;
const SAMPLE = "Shipped 14 features last month. Users asked for 2 of them.\n\nBuilding less is the hardest skill in indie hacking.";
const SAMPLE_OUT: Out = {
  story: { hook: "Last month I shipped 14 features.\nUsers had asked for 2 of them.", body: "I could list every feature I shipped. I had a harder time explaining why I built the other 12.\n\nShipping is easy to measure. Value isn't.\n\nWhat's one feature you built that nobody asked for?" },
  insight: { hook: "Shipping is easy to measure.\nValue isn't.", body: "14 features last month. Only 2 were requested by users.\n\nThe hardest skill in indie hacking isn't building more. It's building less, on purpose.\n\nWhat did you cut this month?" },
  list: { hook: "14 features in one month taught me 3 things:", body: "1. Shipping is not the same as delivering value.\nOnly 2 of the 14 were features users asked for.\n\n2. Busy feels like progress.\nThe other 12 kept me moving, not growing.\n\n3. Building less is the real skill.\nIt's the hardest one in indie hacking.\n\nWhich one would you add?" },
  contrarian: { hook: "Everyone says shipping more is progress.\nIt isn't.", body: "Last month I shipped 14 features.\nUsers asked for 2 of them.\n\nThe other 12 made me feel productive.\nThey didn't make the product better.\n\nVolume is easy to measure. Value isn't.\n\nSo build less, on purpose. Start from what users ask for.\n\nAgree or disagree?" },
  short: { hook: "I shipped 14 features last month.\nUsers asked for 2.", body: "Building less is the hardest skill in indie hacking." },
};
const TABS: [Format, string, string][] = [
  ["story", "Story", "For people who like the journey."],
  ["insight", "Insight", "For people who want the takeaway."],
  ["list", "List", "Numbered lessons or takeaways."],
  ["contrarian", "Contrarian", "Challenge a common belief."],
  ["short", "Short", "For people who skim."],
];

export default function Example() {
  const [format, setFormat] = useState<Format>("story");
  const post = SAMPLE_OUT[format];
  return (
    <div id="features" className="example">
      <div className="source">
        <div className="flex items-center gap-2 text-xs font-semibold"><span className="text-lg">𝕏</span> Original tweet <span className="ml-auto font-normal text-muted">Example</span></div>
        <p className="mt-2">{SAMPLE}</p>
      </div>
      <svg className="connector" aria-hidden="true" viewBox="0 0 65 90" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M53 4C8 14 4 50 29 46C49 43 30 20 17 43Q4 66 44 80m-9-15 11 16-19 3"/>
      </svg>
      <div className="result">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <span className="rounded bg-brand px-1 font-sans text-base font-bold leading-5 text-white">in</span>
          LinkedIn draft
          <span className="ml-auto text-xs font-normal text-muted">5 formats</span>
        </div>
        <div className="formats" role="group" aria-label="Example format">
          {TABS.map(([key,label]) => (
            <button key={key} aria-pressed={format===key} onClick={()=>setFormat(key)}>{label}</button>
          ))}
        </div>
        <div aria-live="polite" className="whitespace-pre-line">
          <p className="mb-3 text-base font-bold leading-snug">{post.hook}</p>
          <p>{post.body}</p>
        </div>
      </div>
    </div>
  );
}
