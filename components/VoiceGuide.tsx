"use client";

import { useState } from "react";
import Review from "./Review";

const source = "Cut onboarding from 7 steps to 3. Just removed the questions we never used.";
const examples = {
  Direct: "We cut onboarding from 7 steps to 3.\n\nWe removed the questions we never used.",
  Conversational: "How did we get from 7 onboarding steps to 3?\n\nWe just stopped asking questions we never used.",
  Reflective: "When I look back at our 7 onboarding steps, I think about the questions we never used.\n\nWe took those out. Now there are 3 steps.",
};
type Tone = keyof typeof examples;
const steps = [
  ["Start with your own writing", <>In your dashboard, open <b>Voice DNA → Customize</b>. Paste up to three tweets and select <b>Analyze samples</b>, or choose <b>Analyze recent X posts</b> if you have synced tweets.</>],
  ["Set your voice", <>Adjust the suggested tone and sentence length. You can skip emoji, hashtags or closing questions. Select <b>Save voice</b> to apply your preferences to future drafts.</>],
  ["Check the draft", <>Paste a tweet and select <b>Reframe it</b>, or choose <b>Reframe this</b> on a synced tweet. Review flagged numbers and phrases. Open <b>Show what changed</b> to compare words before you approve a post.</>],
  ["Keep the edits you like", <>Click <b>Done</b> after editing. If you repeat a change, like cutting two drafts by over 30%, Reframe can suggest a preference. Choose <b>Remember this</b> to save it or <b>Just this time</b> to skip.</>],
] as const;

export default function VoiceGuide() {
  const [tone, setTone] = useState<Tone>("Direct");
  const [drafts, setDrafts] = useState(examples);
  const text = drafts[tone];
  const update = (value: string) => setDrafts(prev => ({ ...prev, [tone]: value }));

  return (
    <section id="voice" aria-labelledby="voice-title" className="scroll-mt-4 border-t border-line bg-[#edf5fd]">
      <div className="mx-auto grid max-w-6xl items-start gap-8 px-5 py-12 lg:grid-cols-[.92fr_1.08fr] lg:gap-14 lg:py-16">
        <div>
          <div className="eyebrow">Voice DNA · Dashboard guide</div>
          <h2 id="voice-title" className="mt-3 text-4xl sm:text-5xl">How does Reframe pick up your voice?</h2>
          <ol className="mt-7 space-y-5">
            {steps.map(([title, detail], i) => (
              <li key={title} className="flex gap-3">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white text-sm font-bold text-brand">{i+1}</span>
                <div>
                  <h3 className="text-lg">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700">{detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="card min-w-0 p-4 shadow-sm sm:p-7">
          <h3 className="text-2xl">One tweet, three tones</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">These examples are prewritten. Edits stay on this page and never use your free draft.</p>
          <blockquote className="my-5 border-l-2 border-brand pl-4 text-sm leading-relaxed">
            <span className="mb-1 block font-semibold">Original tweet</span>{source}
          </blockquote>
          <div role="group" aria-label="Sample tone" className="flex flex-wrap gap-1.5">
            {(Object.keys(examples) as Tone[]).map(key=>(
              <button type="button" key={key} aria-pressed={tone===key} onClick={()=>setTone(key)}
                className="cursor-pointer rounded-full border border-line px-3 py-2 text-xs font-semibold hover:border-brand aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-white">{key}</button>
            ))}
          </div>
          <label htmlFor="voice-draft" className="mt-4 block text-sm font-semibold">{tone} draft · Try editing it</label>
          <textarea id="voice-draft" value={text} onChange={e=>update(e.target.value)} maxLength={500}
            className="field mt-2 h-40 resize-y !rounded-xl !p-3 leading-relaxed sm:h-32 sm:!text-sm"/>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs">
            <button type="button" className="cursor-pointer font-semibold text-brand hover:underline disabled:text-muted"
              disabled={!text.includes("3")} onClick={()=>update(text.replace("3","5"))}>Test a number change · 3 → 5</button>
            <button type="button" className="cursor-pointer underline disabled:opacity-50" disabled={text===examples[tone]}
              onClick={()=>update(examples[tone])}>Reset draft</button>
          </div>
          <div aria-live="polite">{text.trim() ? <Review source={source} text={text}/> : <p className="mt-4 text-sm">Type a draft or reset to compare.</p>}</div>
          <a className="mt-5 inline-block text-sm font-semibold text-brand hover:underline" href="#try">Try your own tweet for free →</a>
          <p className="mt-1 text-xs text-muted">Saving voice preferences requires lifetime access.</p>
        </div>
      </div>
    </section>
  );
}
