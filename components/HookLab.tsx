"use client";
import { useState } from "react";
import { contentScore, type Option } from "@/lib/content";
import Review from "./Review";

export function Score({source,text}:{source:string;text:string}) {
  const {metrics,total}=contentScore(source,text);
  const weakest=metrics.reduce((a,b)=>a.points<=b.points?a:b);
  return <div className="mt-4 rounded-xl border border-line bg-white p-4 text-sm">
    <div className="flex items-center justify-between gap-3">
      <h3>Content Score</h3>
      <strong className="text-lg text-brand">{total}/100</strong>
    </div>
    <p className="mt-1 text-xs leading-relaxed text-muted">Five writing checks worth 20 points each. This score cannot predict reach, likes or shares.</p>
    <p className="mt-3 leading-relaxed">{weakest.points<20?weakest.tip:"All checks met. Read the draft aloud and confirm the facts."}</p>
    <details className="mt-3">
      <summary className="cursor-pointer font-semibold text-brand">See score breakdown</summary>
      {metrics.map(m=><div key={m.label} className="mt-3">
        <div className="flex justify-between text-xs font-semibold"><span>{m.label}</span>{m.points}/20</div>
        <div className="my-1 h-1 rounded bg-slate-100"><div className="h-full rounded bg-brand" style={{width:m.points*5+"%"}}/></div>
        <p className="text-xs leading-relaxed text-muted">{m.tip}</p>
      </div>)}
      <p className="mt-3 text-xs text-muted">Rules look at length, repetition, phrases and specific words, mainly in English and Korean. Original wording measures repetition and stock phrases, not plagiarism.</p>
    </details>
  </div>;
}

export default function HookLab({source,text,apply,locked=false,examples}:{source:string;text:string;apply:(value:string)=>void;locked?:boolean;examples?:Option[]}) {
  const [batch,setBatch]=useState<{base:string;options:Option[]}|null>(null);
  const [preview,select]=useState<Option|null>(null);
  const [undo,setUndo]=useState<{before:string;after:string}|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const options=examples ?? (batch?.base===text?batch.options:null);
  const active=options?.includes(preview!)?preview:null;
  const improved=options?.find(o=>o.angle==="Improved");
  const hooks=options?.filter(o=>o.angle!=="Improved") ?? [];
  const alternative=hooks.reduce<Option|undefined>((best,o)=>
    !best || contentScore(source,o.text).total>contentScore(source,best.text).total ? o : best,undefined);
  const disabled=locked || busy || text.trim().length<10 || text.length>3000;

  async function generate(improve:boolean){
    if(options){
      select((improve?(improved??alternative):hooks[0])??null);
      return;
    }
    setBusy(true);setError("");
    try{
      const res=await fetch("/api/hook-lab",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({source,draft:text})});
      const data=await res.json();
      if(!res.ok || !data.options?.length) {setError(data.error || "No suggestions available.");return;}
      const items:Option[]=data.options;
      setBatch({base:text,options:items});
      const best=items.reduce((a,b)=>contentScore(source,a.text).total>=contentScore(source,b.text).total?a:b);
      select(items.find(o=>improve?o.angle==="Improved":o.angle!=="Improved")??best);
    } catch {setError("Connection interrupted. Your draft is unchanged.");}
    finally{setBusy(false);}
  }

  return <div className="mt-5 min-w-0 text-sm">
    {text.trim() ? <Score source={source} text={text}/> : <div className="mt-4 rounded-xl border border-line p-4 font-semibold">Content Score · — / 100</div>}
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" className="btn btn-blue" disabled={disabled || (!!options && !hooks.length)} onClick={()=>generate(false)}>Hook Lab</button>
      <button type="button" className="btn" disabled={disabled} onClick={()=>generate(true)}>Improve My Post</button>
      {undo && text===undo.after && <button type="button" className="btn" disabled={locked||busy} onClick={()=>{apply(undo.before);setUndo(null);select(null);}}>Undo change</button>}
    </div>
    <p role="status" className="mt-2 text-xs leading-relaxed text-muted">
      {busy?"Writing and checking alternatives…":examples?"Prewritten examples. Try a different opening or preview the full edit.":options?
        improved ? "Review the full post before applying. Missing options were unavailable or filtered out." : "No separate full edit passed the checks. Improve My Post previews the highest-scoring available draft.":
        "Either button uses 1 of 50 daily rewrites for up to five openings and one full edit. Previewing the same batch is free."}
    </p>
    {error && <p role="alert" className="mt-2 text-red-800">{error}</p>}
    {options && <div className="mt-3 space-y-2">
      {hooks.map(o=><button type="button" key={o.angle} disabled={locked} aria-pressed={active===o} onClick={()=>select(o)}
        className="block w-full cursor-pointer rounded-xl border border-line bg-white p-3 text-left break-words hover:border-brand aria-pressed:border-brand aria-pressed:bg-blue-50">
        <span className="mb-1 block text-xs font-semibold text-brand">{o.angle}</span>{o.hook}
      </button>)}
    </div>}
    {active && <div className="mt-4 rounded-xl border border-brand bg-white p-4">
      <div className="flex flex-wrap justify-between gap-2 font-semibold">
        <span>{active.angle} preview</span>
        <span>Score {contentScore(source,text).total} → {contentScore(source,active.text).total}</span>
      </div>
      <p className="mt-3 whitespace-pre-wrap break-words leading-relaxed">{active.text}</p>
      <Review source={source} text={active.text}/>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-blue" disabled={locked||active.text===text} onClick={()=>{
          setUndo({before:text,after:active.text});apply(active.text);select(null);
        }}>Apply to draft</button>
        <button type="button" className="btn" onClick={()=>select(null)}>Dismiss</button>
      </div>
    </div>}
  </div>;
}
