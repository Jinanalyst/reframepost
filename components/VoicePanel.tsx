"use client";
import { useEffect, useState } from "react";
import { analyze, choices, readVoice, type Profile, type SavedVoice, type Choice } from "@/lib/voice";

export type Suggestion = Choice | "short";

const TONES: [Profile["tone"], string, string][] = [
  ["direct", "Direct", "States the point plainly."],
  ["conversational", "Conversational", "Talks to the reader like a friend."],
  ["reflective", "Reflective", "Shares what you noticed or learned."],
];
const LENGTHS: [Profile["length"], string, string][] = [
  ["short", "Short", "Punchy lines, one idea each."],
  ["mixed", "Mixed", "Short and long sentences together."],
  ["long", "Long", "Fuller sentences with more detail."],
];
const HABITS: [Choice, string, string][] = [
  ["noEmoji", "No emoji", "Drafts never add emoji."],
  ["noTags", "No hashtags", "Drafts never add #tags."],
  ["noQuestions", "No closing question", "Posts don't end with “What do you think?”."],
];

/** A made-up example that changes with every setting, so people can see what each one does. */
const EXAMPLE: Record<Profile["tone"], Record<Profile["length"], string>> = {
  direct: {
    short: "We cut onboarding from 7 steps to 3.\nWe removed the questions we never used.\nSignups got easier.",
    mixed: "We cut onboarding from 7 steps to 3.\nMost of the removed questions were ones we never looked at, so nobody missed them.",
    long: "We cut our onboarding from 7 steps to 3 by removing every question whose answer we never actually used, and the flow is now much easier to finish.",
  },
  conversational: {
    short: "Here's a small win.\nOnboarding went from 7 steps to 3.\nWe just stopped asking things we never used.",
    mixed: "Here's a small win from this week.\nOnboarding went from 7 steps to 3, and all we did was stop asking questions we never used.",
    long: "Here's a small win from this week: our onboarding went from 7 steps to 3, and honestly all we did was stop asking people questions we never ended up using.",
  },
  reflective: {
    short: "I kept looking at our 7 onboarding steps.\nMost asked things we never used.\nNow there are 3.",
    mixed: "I kept looking at our 7 onboarding steps.\nI realized most of them asked for answers we never used, so we cut it to 3.",
    long: "Looking back at our 7 onboarding steps, I realized most of them asked people for answers we never used, which is why we cut the flow down to 3.",
  },
};
function preview(p: Profile) {
  const lines = EXAMPLE[p.tone][p.length].split("\n");
  if (!p.noEmoji) lines[0] += " 🚀";
  const out = [lines.join("\n")];
  if (!p.noQuestions) out.push("What would you cut first?");
  if (!p.noTags) out.push("#startups #onboarding");
  return out.join("\n\n");
}
const label = <T extends string>(list: [T, string, string][], v: T) => list.find(([k]) => k === v)?.[1] ?? v;
function summary(p: Profile) {
  const habits = HABITS.filter(([k]) => p[k]).map(([, l]) => l.toLowerCase());
  return [label(TONES, p.tone), `${label(LENGTHS, p.length).toLowerCase()} sentences`, ...habits].join(" · ");
}
const same = (a: Profile, b: Profile, s: string[], t: string[]) => JSON.stringify(a) === JSON.stringify(b) && s.join("\n") === t.join("\n");

function Segment<T extends string>({ name, list, value, set }: { name: string; list: [T, string, string][]; value: T; set: (v: T) => void }) {
  return <div role="radiogroup" aria-label={name} className="grid gap-2 sm:grid-cols-3">
    {list.map(([k, l, d]) => {
      const on = value === k;
      return <button key={k} type="button" role="radio" aria-checked={on} onClick={() => set(k)}
        className={`cursor-pointer rounded-xl border px-3 py-2 text-left transition ${on ? "border-2 border-brand bg-[#F5F9FE] px-[11px] py-[7px]" : "border-line bg-white hover:border-ink/30"}`}>
        <span className="block font-semibold">{l}</span><span className="block text-xs text-muted">{d}</span>
      </button>;
    })}
  </div>;
}
const Step = ({ n, title, hint, children }: { n: number; title: string; hint: string; children: React.ReactNode }) => (
  <li className="flex gap-3">
    <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-[#E8F1FB] text-sm font-bold text-brand">{n}</span>
    <div className="min-w-0 flex-1">
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-0.5 text-xs text-muted">{hint}</p>
      <div className="mt-3">{children}</div>
    </div>
  </li>
);

/** dna: set once Voice DNA was learned (from X or pasted posts). It is then edited in Settings › Voice DNA and this panel shows a summary. */
export default function VoicePanel({saved,recent,suggestion,dismiss,initialOpen=false,dna=null}:{saved:SavedVoice;recent:string[];suggestion:Suggestion|null;dismiss:()=>void;initialOpen?:boolean;dna?:{posts:number;source:string}|null}) {
  const [voice,setVoice]=useState(()=>readVoice(saved));
  const [samples,setSamples]=useState(voice.samples);
  const [profile,setProfile]=useState(voice.profile);
  const [open,setOpen]=useState(initialOpen);
  // The sidebar's "Voice DNA" link lands on #voice-panel: open the editor right away.
  useEffect(()=>{
    const check=()=>{if(location.hash==="#voice-panel")setOpen(true);};
    check();addEventListener("hashchange",check);return()=>removeEventListener("hashchange",check);
  },[]);
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState("");
  const [detected,setDetected]=useState(0);
  const set=(patch:Partial<Profile>)=>setProfile(p=>({...p,...patch}));
  function infer(values:string[]){
    const list=values.map(s=>s.trim().slice(0,1500)).filter(Boolean).slice(0,3);
    setSamples(list);setProfile({...analyze(list),notes:profile.notes});setDetected(list.length);
    setMsg("");
  }
  async function save(next:Profile,examples:string[],remember=false){
    setBusy(true);setMsg("");
    const value={profile:next,samples:examples.map(s=>s.trim()).filter(Boolean)};
    try {
      const res=await fetch("/api/me",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({voiceSamples:value})});
      if(!res.ok) throw Error();
      setVoice(value);
      if(remember && suggestion) setProfile(p=>({...p,...(suggestion==="short"?{length:"short"}:{[suggestion]:true})}));
      dismiss();setMsg("Saved. New drafts will use this voice.");
    } catch {setMsg("Could not save. Please try again.");}
    finally {setBusy(false);}
  }
  const enabled=suggestion==="short"?voice.profile.length==="short":suggestion && voice.profile[suggestion];
  const hasSamples=voice.samples.length>0;
  const dirty=!same(profile,voice.profile,samples.map(s=>s.trim()).filter(Boolean),voice.samples);
  return <div id="voice-panel" className="w-full rounded-xl border border-line bg-white p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-base font-semibold">Voice DNA <span className="font-normal text-muted">· how your posts sound</span></h2>
        <p className="mt-0.5 text-xs text-muted">Reframe copies how you write (tone, sentence length, habits), never what your samples say.</p>
        <p className="mt-2 flex flex-wrap items-center gap-2">
          <span className={`chip ${hasSamples || dna ? "bg-[#E8F1FB] text-brand" : "bg-[#F4F4F0] text-[#3F444C]"}`}>{dna ? `Learned from ${dna.posts} ${dna.source==="paste"?"pasted":"X"} posts` : hasSamples ? `Learned from ${voice.samples.length} post${voice.samples.length===1?"":"s"}` : "Default voice"}</span>
          <span className="text-[13px] font-semibold">{summary(voice.profile)}</span>
        </p>
      </div>
      {dna ? <a href="/app/settings?tab=voice" className="btn">Edit Voice DNA</a> : <div className="flex flex-wrap gap-2">
        <a href="/onboarding?step=1" className="btn btn-blue">Learn from my X posts</a>
        <button type="button" className="btn" aria-expanded={open} aria-controls="voice-editor" onClick={()=>setOpen(o=>!o)}>
          {open ? "Close" : hasSamples ? "Edit voice" : "Set it up by hand"}
        </button>
      </div>}
    </div>
    {open && !dna && <fieldset id="voice-editor" disabled={busy} className="mt-5 grid gap-6 border-t border-line pt-5 lg:grid-cols-[1.25fr_1fr]">
      <ol className="space-y-6">
        <Step n={1} title="Show us how you write" hint="Paste up to 3 posts you wrote yourself. Your best-performing ones work best.">
          <div className="space-y-2">{[0,1,2].map(i=><textarea key={i} aria-label={"Your post "+(i+1)} className="field h-20 !text-sm" placeholder={"Your post "+(i+1)} maxLength={1500} value={samples[i]??""} onChange={e=>setSamples([0,1,2].map(k=>k===i?e.target.value:samples[k]??""))}/>)}</div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={!samples.some(s=>s.trim())} className="btn btn-dark" onClick={()=>infer(samples)}>Analyze my style</button>
            {recent.length>0 && <button type="button" className="btn" onClick={()=>infer(recent)}>Use my 3 latest X posts</button>}
          </div>
          {detected>0 && <p role="status" className="mt-2 text-xs font-semibold text-brand">Style detected from {detected} post{detected===1?"":"s"}. Check it below, then save.</p>}
        </Step>
        <Step n={2} title="Check your style" hint="We fill this in from your posts. Change anything that doesn't sound like you.">
          <div className="space-y-4">
            <div><div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Tone</div><Segment name="Tone" list={TONES} value={profile.tone} set={tone=>set({tone})}/></div>
            <div><div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Sentence length</div><Segment name="Sentence length" list={LENGTHS} value={profile.length} set={length=>set({length})}/></div>
            <div><div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">Habits</div>
              <div className="grid gap-2 sm:grid-cols-3">{HABITS.map(([k,l,d])=><label key={k} className={`flex cursor-pointer gap-2 rounded-xl border px-3 py-2 ${profile[k]?"border-brand bg-[#F5F9FE]":"border-line"}`}>
                <input type="checkbox" className="mt-1" checked={profile[k]} onChange={e=>set({[k]:e.target.checked})}/>
                <span><span className="block font-semibold">{l}</span><span className="block text-xs text-muted">{d}</span></span>
              </label>)}</div>
            </div>
            <label className="block"><span className="text-xs font-semibold uppercase tracking-wider text-muted">Anything else? (optional)</span>
              <textarea className="field mt-1.5 h-20 !text-sm" maxLength={300} value={profile.notes} onChange={e=>set({notes:e.target.value})} placeholder="Words to use or avoid, e.g. “Say customers, not users. Avoid corporate jargon.”"/>
            </label>
          </div>
        </Step>
        <Step n={3} title="Save your voice" hint="Every new draft uses it. You can change it any time.">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-blue" disabled={!dirty} onClick={()=>save(profile,samples)}>Save voice</button>
            <button type="button" className="btn" onClick={()=>{setSamples([]);setProfile(analyze([]));setDetected(0);setMsg("Defaults restored. Save to apply.");}}>Reset to default</button>
            {dirty && <span className="text-xs font-semibold text-amber-800">Unsaved changes</span>}
          </div>
        </Step>
      </ol>
      <aside aria-label="Voice preview" className="self-start rounded-2xl border border-line bg-[#FAFAF8] p-4 lg:sticky lg:top-4">
        <div className="eyebrow">Live preview</div>
        <p className="mt-1 text-xs text-muted">A sample post written with these settings. It updates as you change them.</p>
        <div className="mt-3 rounded-xl border border-line bg-white p-4">
          <div className="flex items-center gap-2"><span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-brand text-xs font-bold text-white">You</span><span className="text-xs text-muted">LinkedIn post</span></div>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed">{preview(profile)}</p>
        </div>
        <p className="mt-3 text-xs font-semibold">{summary(profile)}</p>
      </aside>
    </fieldset>}
    {suggestion && !enabled && <div className="mt-3 flex flex-wrap items-center gap-2">
      You made this edit twice. {suggestion==="short"?"Prefer short sentences":choices[suggestion]} next time?
      <button className="btn btn-blue" disabled={busy} onClick={()=>save({...voice.profile,...(suggestion==="short"?{length:"short"}:{[suggestion]:true})},voice.samples,true)}>Remember this</button>
      <button className="btn" onClick={dismiss}>Just this time</button>
    </div>}
    <p role="status" className="mt-2 text-xs text-muted">{msg}</p>
  </div>;
}
