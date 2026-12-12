import { review } from "@/lib/voice";

function Changes({from,to,remove=false}:{from:string;to:string;remove?:boolean}) {
  const parts=from.split(/(\s+)/);
  const words=to.toLowerCase().split(/\s+/);
  const left=new Map<string,number>();
  for (const w of words) left.set(w,(left.get(w)??0)+1);
  return <p className="mt-2 whitespace-pre-wrap break-words leading-relaxed">{parts.map((word,i)=>{
    const key=word.toLowerCase();
    if (!word.trim()) return word;
    if(left.get(key)){left.set(key,left.get(key)!-1);return word;}
    return remove ? <del className="bg-red-50 text-red-800" key={i}>{word}</del> : <ins className="bg-green-100 text-green-900" key={i}>{word}</ins>;
  })}</p>;
}
export default function Review({source,text}:{source:string;text:string}) {
  const {added,missing,flags,count}=review(source,text);
  const numbers=added.length || missing.length;
  const blocks=(s:string)=>s.split(/\n\s*\n/).filter(Boolean).length;
  return <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm leading-relaxed break-words">
    <h3>Anti-Slop Guard</h3>
    <p className={numbers?"text-amber-900":"text-muted"}>{numbers ? [added.length?"New figures: "+added.join(", "):"",missing.length?"Missing figures: "+missing.join(", "):""].filter(Boolean).join(" · ") : count ? "✓ Detected figures match the source" : "No figures detected"}</p>
    <p className={flags.length?"text-amber-900":"text-muted"}>{flags.length?flags.join(" · "):"✓ No listed clichés or added closing questions detected"}</p>
    <p className="mt-1 text-xs text-muted">Pattern checks can miss errors. Verify names, claims and context before posting.</p>
    <details className="mt-3">
      <summary className="cursor-pointer font-semibold text-brand">Show what changed</summary>
      <p className="my-2 text-xs text-muted">Characters {source.length} → {text.length} · Paragraphs {blocks(source)} → {blocks(text)}. Highlights show word changes, ignoring order and case.</p>
      <b>Original · removed words</b><Changes from={source} to={text} remove/>
      <div className="mt-3"><b>Draft · added words</b><Changes from={text} to={source}/></div>
    </details>
  </div>;
}
