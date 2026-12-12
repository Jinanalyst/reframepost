"use client";
import { useState } from "react";
import { analyze, choices, readVoice, type Profile, type SavedVoice, type Choice } from "@/lib/voice";

export type Suggestion = Choice | "short";
export default function VoicePanel({saved,recent,suggestion,dismiss}:{saved:SavedVoice;recent:string[];suggestion:Suggestion|null;dismiss:()=>void}) {
  const [voice,setVoice]=useState(()=>readVoice(saved));
  const [samples,setSamples]=useState(voice.samples);
  const [profile,setProfile]=useState(voice.profile);
  const [busy,setBusy]=useState(false);
  const [msg,setMsg]=useState("");
  function infer(values:string[]){
    const list=values.map(s=>s.trim().slice(0,1500)).filter(Boolean).slice(0,3);
    setSamples(list);setProfile({...analyze(list),notes:profile.notes});
    setMsg("Suggested from "+list.length+" sample(s). Review and save to apply.");
  }
  async function save(next:Profile,examples:string[],remember=false){
    setBusy(true);setMsg("");
    const value={profile:next,samples:examples.map(s=>s.trim()).filter(Boolean)};
    try {
      const res=await fetch("/api/me",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({voiceSamples:value})});
      if(!res.ok) throw Error();
      setVoice(value);
      if(remember && suggestion) setProfile(p=>({...p,...(suggestion==="short"?{length:"short"}:{[suggestion]:true})}));
      dismiss();setMsg("Saved for future rewrites.");
    } catch {setMsg("Could not save. Please try again.");}
    finally {setBusy(false);}
  }
  const enabled=suggestion==="short"?voice.profile.length==="short":suggestion && voice.profile[suggestion];
  return <div id="voice-panel" className="w-full rounded-xl border border-line bg-white p-4 text-sm">
    <details onChange={()=>setMsg("Click Save voice to apply changes.")}>
      <summary className="cursor-pointer font-semibold">Voice DNA · {voice.profile.tone} · {voice.profile.length} sentences · Customize</summary>
      <fieldset disabled={busy} className="mt-4 space-y-3">
        <p className="text-muted">Estimate your style from up to three tweets using sentence length, wording and punctuation. Saved samples and preferences go to the writing provider with each rewrite.</p>
        {recent.length>0 && <button className="btn" onClick={()=>infer(recent)}>Analyze recent X posts</button>}
        <div className="grid gap-2 md:grid-cols-3">{[0,1,2].map(i=><textarea key={i} aria-label={"Writing sample "+(i+1)} className="field h-24" placeholder={"Sample "+(i+1)} maxLength={1500} value={samples[i]??""} onChange={e=>setSamples([0,1,2].map(k=>k===i?e.target.value:samples[k]??""))}/>)}</div>
        <button disabled={!samples.some(s=>s.trim())} className="btn" onClick={()=>infer(samples)}>Analyze samples</button>
        <div className="flex flex-wrap gap-4">
          <label>Tone <select className="field" value={profile.tone} onChange={e=>setProfile({...profile,tone:e.target.value as Profile["tone"]})}>{["direct","conversational","reflective"].map(x=><option key={x}>{x}</option>)}</select></label>
          <label>Sentences <select className="field" value={profile.length} onChange={e=>setProfile({...profile,length:e.target.value as Profile["length"]})}>{["short","mixed","long"].map(x=><option key={x}>{x}</option>)}</select></label>
          {(Object.keys(choices) as Choice[]).map(k=><label className="self-center" key={k}><input type="checkbox" checked={profile[k]} onChange={e=>setProfile({...profile,[k]:e.target.checked})}/> {choices[k]}</label>)}
        </div>
        <label className="block">Vocabulary, storytelling and phrases to avoid
          <textarea className="field mt-2" maxLength={300} value={profile.notes} onChange={e=>setProfile({...profile,notes:e.target.value})} placeholder="Use developer vocabulary. Lead with the outcome. Avoid corporate jargon."/>
        </label>
        <button className="btn btn-blue" onClick={()=>save(profile,samples)}>Save voice</button>
        <button className="btn ml-2" onClick={()=>{setSamples([]);setProfile(analyze([]));setMsg("Save to clear samples and restore defaults.");}}>Reset</button>
      </fieldset>
    </details>
    {suggestion && !enabled && <div className="mt-3 flex flex-wrap items-center gap-2">
      You made this edit twice. {suggestion==="short"?"Prefer short sentences":choices[suggestion]} next time?
      <button className="btn btn-blue" disabled={busy} onClick={()=>save({...voice.profile,...(suggestion==="short"?{length:"short"}:{[suggestion]:true})},voice.samples,true)}>Remember this</button>
      <button className="btn" onClick={dismiss}>Just this time</button>
    </div>}
    <p role="status" className="text-muted">{msg}</p>
  </div>;
}
