"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Score } from "./HookLab";
import Review from "./Review";
import { analyze } from "@/lib/voice";

export default function Demo(){
  const [tweet,setTweet]=useState("");
  const [post,setPost]=useState<{text:string;source:string}|null>(null);
  const [busy,setBusy]=useState(false);
  const [unlimited,setUnlimited]=useState(false);
  const [used,setUsed]=useState(false);
  const [message,setMessage]=useState("");
  useEffect(()=>{
    const value=new URLSearchParams(location.search).get("tweet");
    if(value) setTweet(value.slice(0,500));
    fetch("/api/demo",{cache:"no-store"}).then(r=>r.json()).then(j=>{if(j.unlimited)setUnlimited(true);else if(j.remaining===0)setUsed(true);}).catch(()=>{});
  },[]);
  async function run(){
    setBusy(true);setMessage("");
    try {
      const r=await fetch("/api/demo",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({tweet})});
      const j=await r.json();
      if(r.status===429){setUsed(true);return;}
      if(!r.ok || !j.text) {setMessage(j.error || "Try again in a moment.");return;}
      setPost(j);setUnlimited(!!j.unlimited);setUsed(!j.unlimited);
    } catch {setMessage("Connection interrupted. Please try again.");}
    finally {setBusy(false);}
  }
  async function copy(){
    try {await navigator.clipboard.writeText(post!.text);setMessage("Copied to clipboard.");}
    catch {setMessage("Select the draft above to copy it manually.");}
  }
  const style=analyze([tweet]);
  return <section id="try" className="mx-auto max-w-3xl scroll-mt-6 px-5 py-16">
    <h2 className="text-center text-4xl">Would you post it under your name?</h2>
    <p className="mt-3 text-center text-sm text-muted">{unlimited ? "Unlimited LinkedIn drafts are included with your account." : "Get one complete LinkedIn draft free. Check the changes and copy it. No login or card."}</p>
    <div className="card mt-7 p-5 sm:p-7">
      {!post && !used && <>
        <label htmlFor="tweet" className="font-semibold">Your tweet</label>
        <textarea id="tweet" disabled={busy} className="field mt-3 h-36" value={tweet} onChange={e=>setTweet(e.target.value)} maxLength={500} placeholder="Paste a tweet about a launch, lesson or customer conversation…"/>
        <div className="mt-2 flex justify-between text-xs text-muted">
          <Link className="text-brand" href={"/hook-checker?tweet="+encodeURIComponent(tweet.trim())}>Check hook score</Link>
          <span>{tweet.length}/500</span>
        </div>
        {tweet.trim().length>=10 && <p className="mt-3 text-sm">Voice DNA preview · {style.tone} tone · {style.length} sentences · {style.noEmoji?"no emoji":"uses emoji"}</p>}
        <button className="btn btn-blue mt-5 w-full" disabled={busy||tweet.trim().length<10} onClick={run}>{busy?"Writing and checking…":unlimited?"Write my LinkedIn post →":"Write my free LinkedIn post →"}</button>
        <p className="mt-3 text-center text-xs text-muted">{unlimited ? "Unlimited AI rewrites" : "One free draft per browser, limited to one per network each day. Copy it before leaving this page."}</p>
      </>}
      {post && <>
        <h3 className="text-brand">Your LinkedIn draft</h3>
        <p className="my-4 whitespace-pre-wrap break-words" aria-live="polite">{post.text}</p>
        <button className="btn btn-blue" onClick={copy}>Copy full post</button>
        {unlimited && <button className="btn ml-2" onClick={()=>{setPost(null);setMessage("");}}>Write another</button>}
        <Review source={post.source} text={post.text}/>
        <Score source={post.source} text={post.text}/>
        <a className="mt-3 inline-block text-sm font-semibold text-brand" href={unlimited?"/dashboard/hook-lab":"#hook-lab"}>{unlimited?"Open Hook Lab →":"Try the Hook Lab example →"}</a>
      </>}
      <p className="mt-2 text-sm" role="status">{message}</p>
      {used && <div className="mt-4">
        {!post && <p className="mb-3">The free draft has been used on this browser or network.</p>}
        <p className="text-sm text-muted">Save your voice, compare five formats and schedule approved posts.</p>
        <Link className="btn btn-dark mt-3" href="/signup">Get lifetime access · $49</Link>
      </div>}
    </div>
  </section>;
}
