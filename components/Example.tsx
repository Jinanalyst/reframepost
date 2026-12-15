"use client";
import { useState } from "react";
import Review from "./Review";
import type { Format } from "@/lib/ai/formats";

type Post = { hook: string; body: string };
type Out = Record<Format, Post>;
const SAMPLE = "Rewrote our welcome email. Cut the feature list and asked one question: What are you trying to finish today?";
const SAMPLE_OUT: Out = {
  story: {hook:"I opened our welcome email and found a list of features.",body:"I cut the list.\n\nNow I ask one question: What are you trying to finish today?"},
  insight: {hook:"A welcome email can start a conversation.",body:"I replaced our feature list with a question.\n\nWhat are you trying to finish today?"},
  list: {hook:"What changed in our welcome email?",body:"• Removed the feature list.\n• Asked what the reader wants to finish today."},
  contrarian: {hook:"I left the product tour out of our welcome email.",body:"Instead of listing features, I asked what the reader is trying to finish today."},
  short: {hook:"Our new welcome email asks one question.",body:"What are you trying to finish today?"},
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
          <Review source={SAMPLE} text={post.hook+"\n\n"+post.body}/>
        </div>
      </div>
    </div>
  );
}
