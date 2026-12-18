"use client";
import { useState } from "react";
import HookLab from "./HookLab";
import Review from "./Review";

/** Paste any draft to score and improve it. `initial` pre-fills it; `compact` stacks the two panels (used inside Create). */
export default function DraftLab({ initial = "", compact = false }: { initial?: string; compact?: boolean } = {}) {
  const [draft, setDraft] = useState(initial);
  const [original, setOriginal] = useState("");
  const [message, setMessage] = useState("");
  const [session, setSession] = useState(0);
  const valid = draft.trim().length >= 10 && draft.length <= 3000;
  const source = original || draft;

  async function copy() {
    try {
      await navigator.clipboard.writeText(draft);
      setMessage("Copied to clipboard.");
    } catch {
      setMessage("Select the draft and copy it manually.");
    }
  }

  return (
    <div className={compact ? "mt-4 grid items-start gap-4" : "mt-7 grid items-start gap-6 lg:grid-cols-2"}>
      <section className="card min-w-0 p-5 sm:p-6">
        <label className="font-display text-xl font-bold" htmlFor="lab-draft">Your draft</label>
        <textarea id="lab-draft" className="field mt-4 min-h-64 resize-y leading-relaxed"
          value={draft} placeholder="Paste your post here…" aria-describedby="lab-count"
          onChange={e => {
            setDraft(e.target.value);
            setMessage("");
            if (!e.target.value.trim()) {setOriginal("");setSession(n=>n+1);}
          }} />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <span id="lab-count" className={draft.length>3000?"text-sm text-red-700":"text-sm text-muted"}>
            {draft.length.toLocaleString("en-US")} / 3,000
          </span>
          <button type="button" className="btn btn-dark" disabled={!draft.trim()} onClick={copy}>Copy draft</button>
        </div>
        <p role="status" className="mt-2 text-sm text-muted">{message}</p>
        {original && <Review source={original} text={draft}/>}
        {original && <button type="button" className="btn mt-3" onClick={()=>{
          setDraft(original);setOriginal("");setSession(n=>n+1);setMessage("Original draft restored.");
        }}>Restore original</button>}
        <p className="mt-4 text-xs leading-relaxed text-muted">Nothing is published here. Copy your draft before leaving this page.</p>
      </section>
      <section className="card min-w-0 p-5 sm:p-6" aria-label="Writing tools">
        <h2 className="text-xl">Check and improve</h2>
        <p className="mt-2 text-sm text-muted">Content Score updates as you type. AI rewrites are unlimited. Choose Hook Lab for opening lines or Improve My Post for a full edit.</p>
        {!valid && <p className="mt-4 text-sm font-semibold text-brand">Enter 10–3,000 characters to enable suggestions.</p>}
        <HookLab key={session} source={source} text={draft} apply={value=>{
          setOriginal(source);setDraft(value);setMessage("Applied to your draft.");
        }}/>
      </section>
    </div>
  );
}
