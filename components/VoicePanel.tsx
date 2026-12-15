"use client";
import { original, styleExample } from "@/lib/voice-example";
import { useState } from "react";
import { analyze, suggestStyle, choices, readVoice, type Profile, type SavedVoice, type Choice } from "@/lib/voice";

export type Suggestion = Choice | "short";
export default function VoicePanel({saved,recent,suggestion,dismiss}:{saved:SavedVoice;recent:string[];suggestion:Suggestion|null;dismiss:()=>void}) {
  const [voice,setVoice]=useState(()=>readVoice(saved));
  const [samples,setSamples]=useState(voice.samples);
  const [profile,setProfile]=useState(voice.profile);
  const [open,setOpen]=useState(false);
  const [editingSamples,setEditingSamples]=useState(false);
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState("");
  function infer(values:string[]){
    const list=values.map(s=>s.trim().slice(0,1500)).filter(Boolean).slice(0,3);
    if (!list.length) return setMsg("Add a writing sample first.");
    const next=suggestStyle(profile,list);
    setSamples(list);setProfile(next);setOpen(true);setEditingSamples(false);
    setMsg("Based on "+list.length+" post"+(list.length===1?"":"s")+", we suggest a "+next.tone+" tone and "+next.length+" sentences.");
  }
  async function save(next:Profile,examples:string[],remember=false){
    setBusy(true);setMsg("");
    const value={profile:next,samples:examples.map(s=>s.trim()).filter(Boolean)};
    try {
      const res=await fetch("/api/me",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({voiceSamples:value})});
      if(!res.ok) throw Error();
      setVoice(value);
      if(remember && suggestion) setProfile(p=>({...p,...(suggestion==="short"?{length:"short"}:{[suggestion]:true})}));
      if (!remember) { setOpen(false); setEditingSamples(false); }
      dismiss();setMsg("Saved. Your next rewrite will use this style.");
    } catch {setMsg("Could not save. Please try again.");}
    finally {setBusy(false);}
  }
  const dirty=JSON.stringify(profile)!==JSON.stringify(voice.profile) ||
    JSON.stringify(samples.map(s=>s.trim()).filter(Boolean))!==JSON.stringify(voice.samples);
  const enabled=suggestion==="short"?voice.profile.length==="short":suggestion && voice.profile[suggestion];
  const recentPosts=recent.filter(x=>x.trim()).slice(0,3);
  const count=samples.filter(x=>x.trim()).length;
  const hasStyle=!!voice.samples.length || (saved!==null && !Array.isArray(saved));
  const summary=[profile.tone+" tone",profile.length+" sentences",
    profile.noEmoji && "no emoji", profile.noTags && "no hashtags",
    profile.noQuestions && "no closing questions"].filter(Boolean).join(" · ");
  function discard(){
    setSamples(voice.samples);setProfile(voice.profile);setMsg("");
    setEditingSamples(false);setOpen(false);
  }
  function start(){
    if(recentPosts.length) infer(recentPosts);
    else {setEditingSamples(true);setOpen(true);}
  }
  return <section id="voice-panel" aria-label="Writing style" className="w-full min-w-0 rounded-2xl border border-line bg-white p-4 text-sm sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg">Write like me</h2>
          {dirty && <span className="text-xs font-medium text-amber-800">Unsaved changes</span>}
        </div>
        <p className="mt-1 text-muted first-letter:uppercase">{hasStyle || open ? summary : "Use your own posts to set the tone of your LinkedIn drafts."}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {!open && !hasStyle && !dirty && <button type="button" className="btn btn-blue" onClick={start}>{recentPosts.length ? "Analyze my X posts" : "Add writing samples"}</button>}
        <button type="button" aria-expanded={open} aria-controls="style-editor" className="font-semibold text-brand hover:underline" onClick={()=>setOpen(!open)}>
          {open ? "Collapse" : dirty ? "Review changes" : hasStyle ? "Edit style" : "Set manually"}
        </button>
      </div>
    </div>
    <p role="status" className={msg ? "mt-3 text-sm font-medium text-brand" : ""}>{msg}</p>
    <fieldset id="style-editor" hidden={!open} disabled={busy} className="mt-4 min-w-0 space-y-4 border-t border-line pt-4" onChange={()=>setMsg("")}>
      <div className="flex flex-wrap items-center gap-3">
        {recentPosts.length>0 && !editingSamples && <button type="button" className="btn" onClick={()=>infer(recentPosts)}>Analyze my X posts</button>}
        <button type="button" className="font-semibold text-brand hover:underline" aria-expanded={editingSamples} onClick={()=>setEditingSamples(!editingSamples)}>
          {editingSamples ? "Hide samples" : count ? "Review samples ("+count+")" : "Paste my own posts"}
        </button>
        {!editingSamples && recentPosts.length>0 && <span className="text-xs text-muted">Uses up to 3 recent posts{count ? " in place of these samples" : ""}. Keeps your exclusions and notes.</span>}
      </div>
      {editingSamples && <div className="space-y-3">
        <p>Paste up to three posts that sound like you. One is enough.</p>
        <div className="grid gap-3 md:grid-cols-3">{[0,1,2].map(i=><textarea key={i} aria-label={"Writing sample "+(i+1)} className="field h-28" placeholder={"Post "+(i+1)} maxLength={1500} value={samples[i]??""} onChange={e=>setSamples([0,1,2].map(k=>k===i?e.target.value:samples[k]??""))}/>)}</div>
        <button type="button" disabled={!count} className="btn" onClick={()=>infer(samples)}>Analyze samples</button>
      </div>}
      <div className="grid items-start gap-5 md:grid-cols-2">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="font-semibold">Tone<select className="field mt-1 font-normal" value={profile.tone} onChange={e=>setProfile({...profile,tone:e.target.value as Profile["tone"]})}>{["direct","conversational","reflective"].map(x=><option key={x} value={x}>{x[0].toUpperCase()+x.slice(1)}</option>)}</select></label>
            <label className="font-semibold">Sentence length<select className="field mt-1 font-normal" value={profile.length} onChange={e=>setProfile({...profile,length:e.target.value as Profile["length"]})}>{["short","mixed","long"].map(x=><option key={x} value={x}>{x[0].toUpperCase()+x.slice(1)}</option>)}</select></label>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-2">{(Object.keys(choices) as Choice[]).map(k=><label className="flex cursor-pointer items-center gap-2 py-1" key={k}><input type="checkbox" className="size-4 accent-brand" checked={profile[k]} onChange={e=>setProfile({...profile,[k]:e.target.checked})}/> {choices[k]}</label>)}</div>
          <details>
            <summary className="cursor-pointer font-semibold text-brand">Advanced settings{profile.notes.trim() ? " · Notes added" : ""}</summary>
            <label className="mt-3 block">Words to use or avoid
              <textarea className="field mt-2" maxLength={300} value={profile.notes} onChange={e=>setProfile({...profile,notes:e.target.value})} placeholder="Use everyday words. Avoid buzzwords."/>
            </label>
            <button type="button" className="mt-2 font-medium underline" onClick={()=>{setSamples([]);setProfile(analyze([]));setMsg("Save to clear your samples and restore the defaults.");}}>Reset to defaults</button>
          </details>
        </div>
        <div className="space-y-2 rounded-xl bg-bg p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Example · Before</h3>
          <p className="text-muted">{original}</p>
          <h3 className="pt-1 text-xs font-semibold uppercase tracking-wide text-brand">With your settings</h3>
          <p aria-live="polite" className="font-medium">{styleExample(profile)}</p>
          <p className="text-xs text-muted">This example shows tone, length and exclusions. Actual drafts also use your samples and notes.</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 border-t border-line pt-4">
        <button type="button" className="btn btn-blue" disabled={!dirty} onClick={()=>save(profile,samples)}>{busy ? "Saving…" : "Save my style"}</button>
        <button type="button" className="font-semibold text-muted hover:underline" onClick={discard}>{dirty ? "Discard changes" : "Close"}</button>
        <p className="max-w-lg text-xs text-muted">Applies to future drafts. Each rewrite sends your saved samples and settings to the writing provider.</p>
      </div>
    </fieldset>
    {suggestion && !enabled && <div className="mt-3 flex flex-wrap items-center gap-2">
      You made this edit twice. {suggestion==="short"?"Prefer short sentences":choices[suggestion]} next time?
      <button className="btn btn-blue" disabled={busy} onClick={()=>save({...voice.profile,...(suggestion==="short"?{length:"short"}:{[suggestion]:true})},voice.samples,true)}>Remember this</button>
      <button className="btn" onClick={dismiss}>Just this time</button>
    </div>}
  </section>;
}
