"use client";

import { useState } from "react";

const week = [
  {
    day: "Tuesday", title: "A product launch",
    tweet: "Finally shipped CSV exports. Three customers sent me the same spreadsheet.",
    draft: "Three customers sent me the same spreadsheet. That became our spec for CSV exports.\n\nWhen you’re deciding what to build next, ask customers to show you the file they open right after they close your app.",
  },
  {
    day: "Wednesday", title: "A customer insight",
    tweet: "Watched a new user hunt for the invite button for 4 minutes. It was under Settings.",
    draft: "It took a new user four minutes to find our invite button. I knew exactly where it was, which was part of the problem.\n\nWe’d filed it under Settings. Where would you look if you wanted to bring a teammate into a project?",
  },
  {
    day: "Thursday", title: "A lesson learned",
    tweet: "Wrote the docs first this time. Cut two setup steps before writing a line of code.",
    draft: "I cut two setup steps before I wrote any code.\n\nAll I did was write the getting started guide first. It’s much easier to spot a tedious step when you have to explain it to someone else.",
  },
];

export default function SampleWeek() {
  const [index, select] = useState(0);
  const [posts, setPosts] = useState(() => week.map(({draft}) => ({draft, approved:false})));
  const current = posts[index];
  const count = posts.filter(p => p.approved).length;
  function update(draft: string, approved: boolean) {
    setPosts(prev => prev.map((p,i) => i===index ? {draft, approved} : p));
  }
  return (
    <section id="how" className="mx-auto max-w-5xl scroll-mt-6 px-5 py-16">
      <div className="eyebrow">How it works · Interactive example</div>
      <h2 className="mt-3 max-w-3xl text-4xl sm:text-5xl">Last week’s tweets can fill next week’s LinkedIn calendar.</h2>
      <p className="mt-4 max-w-2xl leading-relaxed text-muted">Reframe ranks your last seven days of tweets. Choose the ones worth sharing, review the drafts in one sitting, and let Reframe publish each approved post at the time you choose.</p>
      <div className="mt-8 grid overflow-hidden rounded-3xl border border-line bg-white md:grid-cols-[2fr_3fr]">
        <div className="bg-[#eaf3fd] p-4 sm:p-7">
          <div className="flex items-center justify-between text-sm font-semibold">
            <span>Sample week</span>
            <span role="status" className="text-brand">{count} of 3 scheduled</span>
          </div>
          <div className="my-4 flex gap-1" aria-hidden="true">
            {posts.map((p,i)=><span key={i} className={p.approved ? "h-1 flex-1 rounded bg-brand" : "h-1 flex-1 rounded bg-blue-200"}/>)}
          </div>
          <div className="grid gap-2">
            {week.map(({day,title},i)=>(
              <button key={day} onClick={()=>select(i)} aria-pressed={i===index}
                className="cursor-pointer rounded-xl border border-transparent p-3 text-left hover:bg-white/60 aria-pressed:border-brand aria-pressed:bg-white">
                <span className="flex flex-wrap justify-between gap-1 text-xs text-muted">
                  {day} · 8:30 AM
                  <span className="font-semibold text-brand">{posts[i].approved ? "✓ Scheduled" : "Draft"}</span>
                </span>
                <span className="mt-1 block font-semibold">{title}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="min-w-0 p-4 sm:p-7">
          <p className="text-xs font-semibold text-muted">𝕏 &nbsp; Original tweet</p>
          <p className="mt-2 mb-5 text-sm">{week[index].tweet}</p>
          <label htmlFor="sample-draft" className="text-sm font-semibold text-brand">{week[index].day} on LinkedIn</label>
          <textarea id="sample-draft" className="field mt-2 h-52 resize-y !rounded-xl !p-3 leading-relaxed sm:h-44 sm:!text-sm"
            value={current.draft} onChange={e=>update(e.target.value,false)} />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button className="btn btn-blue" disabled={!current.draft.trim()} onClick={()=>update(current.draft,!current.approved)}>
              {current.approved ? "Undo approval" : "Approve sample for "+week[index].day}
            </button>
            {current.approved && count<3 && <button className="btn" onClick={()=>select(posts.findIndex(p=>!p.approved))}>Next draft →</button>}
            {count===3 && <a href="#try" className="btn">Try my tweet →</a>}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted">Practice only. Nothing is posted. Editing a scheduled post sends it back for approval.</p>
        </div>
      </div>
    </section>
  );
}
