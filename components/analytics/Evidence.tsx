"use client";
import { useEffect, useState } from "react";
import { compare, display, metrics } from "@/lib/analytics/evidence";
import { fmtInt, fmtMoney, SOURCE_LABEL, type ContentRow, type Report } from "@/lib/analytics/core";

type Snapshot = { a: ContentRow; b: ContentRow; goal: number; hypothesis: string; factor: string; at: string; days: number };
const factors = ["Opening line", "Audience", "Story", "Social proof", "Offer", "Call to action", "Other"];
function Findings({ a,b,goal }: Pick<Snapshot,"a"|"b"|"goal">) {
  const rows = compare(a,b);
  const d = rows[goal].change;
  const name = (r: ContentRow) => SOURCE_LABEL[r.source] ?? r.source;
  const counts = (r: ContentRow) => [r.clicks,r.leads,r.purchases].map(fmtInt).join(" / ") + " / " + fmtMoney(r.revenue);
  return <div className="mt-5">
    <div className="rounded-2xl bg-ink p-5 text-white" aria-live="polite">
      <div className="text-xs font-semibold uppercase tracking-wider text-white/75">Observed difference · B vs A</div>
      <h3 className="mt-1 text-xl">{metrics[goal]} {d === null ? "· awaiting data" : d === 0 ? "· no change" : display(goal,d,true)}</h3>
      <p className="mt-1 text-sm text-white/85">{d === null ? "Check both links for impressions and the selected outcome." :
        rows[1].change !== null && rows[1].change > 0 && rows[3].change !== null && rows[3].change < 0 ?
        "B earned more clicks per impression but fewer purchases per impression. Check the promise against the offer." :
        "Repeat with a similar audience, posting time and time online. Small counts can swing the result."}</p>
    </div>
    {(name(a)!==name(b) || a.campaign!==b.campaign) && <p className="mt-3 text-sm text-amber-800">Different channels or campaigns may explain the gap.</p>}
    <div className="mt-4 grid grid-cols-[minmax(0,1.65fr)_1fr_1fr_1fr] items-center gap-x-1 text-right text-xs tabular-nums sm:text-sm [&>*]:min-w-0 [&>*]:break-words [&>*]:py-2">
      <span className="text-left text-muted">Metric</span><b>A</b><b className="text-brand">B</b><b>B − A</b>
      {rows.map(({x,y,change},i) => <div key={i} className="contents">
        <div className="text-left"><span className="block text-xs text-muted">{["Reach","Action","Intent","Conversion","Revenue"][i]}</span>
          <span className={i===goal?"font-bold text-brand":""}>{metrics[i]}</span></div>
        {[x,y].map((n,k)=><div key={k}>{display(i,n)}
          <div className="mt-1 h-1 rounded bg-black/5"><div className={k?"h-full rounded bg-brand":"h-full rounded bg-ink/60"} style={{width:100*(n??0)/(Math.max(x??0,y??0)||1)+"%"}} /></div></div>)}
        <strong className={change===null || !change?"text-muted":change>0?"text-green-800":"text-orange-800"}>{display(i,change,true)}</strong>
      </div>)}
    </div>
    <div className="mt-2 rounded-xl bg-bg p-3 text-xs leading-5">
      Clicks / inquiries & demo requests / purchases / revenue (USD)
      <p>A · {counts(a)}</p><p>B · {counts(b)}</p>
      <p className="mt-1 text-muted">— means missing or incomplete data. Rates count events per impression. The same person can act more than once. pp means percentage points.</p>
    </div>
  </div>;
}
export default function Evidence({data,userId,stale}: {data: Pick<Report,"content"|"range"|"generatedAt">;userId:string;stale:boolean}) {
  const key = "reframe.evidence.v1."+userId;
  const [left,L]=useState(""), [right,R]=useState(""), [goal,G]=useState(3);
  const [factor,F]=useState(factors[0]), [hypothesis,H]=useState("");
  const [history,S]=useState<Snapshot[]>([]), [error,E]=useState("");
  useEffect(()=>{
    try { const items=JSON.parse(localStorage.getItem(key)??"[]");
      if (!Array.isArray(items) || items.some(s=>!s?.a?.id || !s?.b?.id || s.a.id===s.b.id || !metrics[s.goal])) throw Error();
      S(items);
    } catch { E("Could not read saved comparisons in this browser."); }
  },[key]);
  function persist(next:Snapshot[]) {
    try { localStorage.setItem(key,JSON.stringify(next)); S(next); E(""); }
    catch { E("Could not save. Check browser storage."); }
  }
  const a=data.content.find(r=>r.id===left), b=data.content.find(r=>r.id===right);
  const pick=(label:string,id:string,other:string,set:(s:string)=>void)=>
    <label className="min-w-0">{label}<select className="field mt-1" value={id} onChange={e=>set(e.target.value)}>
      <option value="">Choose a tracked link</option>
      {data.content.map(r=><option key={r.id} disabled={r.id===other} value={r.id}>{SOURCE_LABEL[r.source]??r.source} · {r.title} · {r.id.slice(0,6)}</option>)}
    </select></label>;
  return <details className="card mt-5 p-4 text-sm sm:p-6" open={undefined}>
    <summary className="cursor-pointer font-semibold text-brand">Compare two posts · From impressions to revenue</summary>
    <p className="mt-3 text-muted">Use a separate link for each post. Change one element and compare the same observation period. Add impressions in the content table below.</p>
    <p className="mt-2">This comparison shows associations. Clicks are a signal of interest. Neither recommendation logic nor buyer motivation can be inferred directly.</p>
    {data.content.length<2 ? <a className="btn btn-dark mt-4" href="/app/create">Add tracking links to two posts in Create →</a> :
    <div className="mt-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {pick("A · Original",left,right,L)}{pick("B · Variation",right,left,R)}
        <label>Changed element<select className="field mt-1" value={factor} onChange={e=>F(e.target.value)}>{factors.map(f=><option key={f}>{f}</option>)}</select></label>
        <label>Primary metric<select className="field mt-1" value={goal} onChange={e=>G(+e.target.value)}>{metrics.map((m,i)=><option key={m} value={i}>{m}</option>)}</select></label>
      </div>
      <label className="mt-3 block">What changed and why?
        <textarea className="field mt-1" maxLength={500} value={hypothesis} onChange={e=>H(e.target.value)} placeholder="Naming a specific problem in the opening should attract more buyers per 1,000 impressions."/>
      </label>
      {a && b && a.id!==b.id && <>
        <Findings a={a} b={b} goal={goal}/>
        <button className="btn btn-blue mt-4" disabled={stale || !hypothesis.trim()} onClick={()=>persist([{a,b,goal,hypothesis:hypothesis.trim(),factor,at:data.generatedAt,days:data.range.days},...history])}>Save comparison · {data.range.days} days</button>
        <span className="ml-2 text-xs text-muted">{!hypothesis.trim()?"Enter a hypothesis to save.":"Saved only in this browser."}</span>
      </>}
    </div>}
    {error && <p role="alert">{error}</p>}
    <div className="mt-5 border-t border-line pt-3 font-semibold" role="status">Saved comparisons · {history.length}</div>
    {history.map((s,i)=><details key={s.at+i} className="mt-3 border-t border-line pt-3">
      <summary className="cursor-pointer break-words">{s.factor} · {s.a.title} → {s.b.title} · {s.days} days ending {new Date(s.at).toLocaleString()}</summary>
      <p className="mt-2 break-words">{s.hypothesis}</p>
      <Findings {...s}/>
      <button className="btn mt-3" onClick={()=>{if(confirm("Delete this saved comparison?"))persist(history.filter((_,j)=>j!==i))}}>Delete snapshot</button>
    </details>)}
  </details>;
}
