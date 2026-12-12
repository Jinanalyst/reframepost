"use client";
import { useState } from "react";
import HookLab from "./HookLab";
import { angles } from "@/lib/content";

const source="We cut our support queue from 40 tickets to 12 by adding a password reset link to the login screen.";
const original="Quick update on something we changed in our product recently. "+source;
const samples=[
  ["What cleared most of our support queue?", "We added a password reset link to the login screen. Our queue went from 40 tickets to 12."],
  ["40 support tickets down to 12.", "We added a password reset link to the login screen."],
  ["We made a small change to our login screen.", "After we added a password reset link, our support queue fell from 40 tickets to 12."],
  ["Where was the password reset link?", "We added it to the login screen. Our support queue dropped from 40 tickets to 12."],
  ["A password reset link cut our support queue.", "We put it on the login screen and went from 40 tickets to 12."],
  ["Our support queue dropped from 40 tickets to 12.", "The change? We added a password reset link to the login screen."],
].map(([hook,body],i)=>({angle:angles[i],hook,text:hook+"\n\n"+body}));

export default function HookExample(){
  const [text,setText]=useState(original);
  return <section id="hook-lab" className="mx-auto grid max-w-5xl scroll-mt-6 items-start gap-6 px-5 py-16 md:grid-cols-2">
    <div className="md:sticky md:top-8">
      <div className="eyebrow">Hook Lab · Interactive example</div>
      <h2 className="mt-3 text-4xl">Which opening would make you read on?</h2>
      <p className="mt-4 text-sm leading-relaxed text-muted">Compare five ways to open the same story. Pick a line to see the rest of the post, or try Improve My Post for a complete edit.</p>
      <div className="card mt-6 p-5">
        <h3 className="text-brand">Your sample draft</h3>
        <p className="mt-3 whitespace-pre-line leading-relaxed" aria-live="polite">{text}</p>
        {text!==original && <button className="mt-4 cursor-pointer text-sm font-semibold text-brand" onClick={()=>setText(original)}>Reset example</button>}
      </div>
      <a href="#try" className="mt-5 inline-block text-sm font-semibold text-brand">Get a free draft and score →</a>
    </div>
    <div className="min-w-0"><HookLab source={source} text={text} apply={setText} examples={samples}/></div>
  </section>;
}
