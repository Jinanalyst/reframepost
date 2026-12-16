"use client";
import { useState } from "react";
import type { Strategy } from "@/lib/marketer/core";
import { api, PageHead, Priority, Spinner } from "./shared";

export default function StrategyView({ initial }: { initial: { strategy: Strategy; createdAt: string } | null }) {
  const [plan, setPlan] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function make() {
    if (plan && !confirm("Write a new strategy? The current one is kept in history, and new daily tasks will follow the new one.")) return;
    setBusy(true); setErr("");
    const r = await api<{ strategy: Strategy; createdAt: string }>("strategy", "POST");
    setBusy(false);
    if (r.error) return setErr(r.error);
    setPlan({ strategy: r.strategy, createdAt: r.createdAt });
  }
  const s = plan?.strategy;
  return (
    <main className="px-6 py-10 sm:px-10 lg:px-14">
      <PageHead eyebrow="Content strategy" title="Your growth plan"
        sub={plan
          ? `Written ${new Date(plan.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} from your Business Profile and recent results. Today's missions follow it.`
          : "One plan for the next few weeks, written from your Business Profile and results. Today's missions follow it."}>
        <button className={`btn btn-lg mt-6 ${plan ? "" : "btn-dark"}`} disabled={busy} onClick={make}>{plan ? "Rewrite strategy" : "Create my strategy"}</button>
      </PageHead>
      {err && <p role="alert" className="mt-3 text-sm text-red-700">{err}</p>}
      {busy && <div className="card mt-5 p-6"><Spinner label="Writing your strategy. This takes up to a minute…" /></div>}
      {!s && !busy && <div className="card mt-5 p-6 text-muted">No strategy yet. Create one: daily tasks and chat answers follow it.</div>}
      {s && (
        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="card p-6 lg:col-span-2">
            <div className="eyebrow">Approach</div>
            <p className="mt-2 text-[15px] leading-relaxed">{s.summary}</p>
            {s.positioning && <p className="mt-3 rounded-2xl bg-bg p-4 text-[15px]"><b>Positioning:</b> {s.positioning}</p>}
          </div>
          <div className="card p-6">
            <div className="eyebrow">Who to reach</div>
            {s.audiences.map((a) => (
              <div key={a.segment} className="mt-4">
                <p className="font-semibold">{a.segment}</p>
                <ul className="mt-1 list-disc pl-5 text-sm text-[#3F444C]">{a.pains.map((p) => <li key={p}>{p}</li>)}</ul>
                {a.whereTheyAre && <p className="mt-1 text-sm text-muted">Where: {a.whereTheyAre}</p>}
              </div>
            ))}
          </div>
          <div className="card p-6">
            <div className="eyebrow">Channels</div>
            {s.channels.map((c) => (
              <div key={c.channel} className="mt-4">
                <div className="flex flex-wrap items-center gap-2"><b>{c.channel}</b><Priority p={c.priority} />{c.cadence && <span className="text-sm text-muted">{c.cadence}</span>}</div>
                <p className="mt-1 text-sm text-[#3F444C]">{c.role}</p>
              </div>
            ))}
          </div>
          <div className="card p-6">
            <div className="eyebrow">Content pillars</div>
            {s.pillars.map((p) => (
              <div key={p.name} className="mt-4">
                <p className="font-semibold">{p.name}</p>
                <p className="text-sm text-muted">{p.why}</p>
                <ul className="mt-1 list-disc pl-5 text-sm">{p.examples.map((e) => <li key={e}>{e}</li>)}</ul>
              </div>
            ))}
          </div>
          <div className="card p-6">
            <div className="eyebrow">How to measure it</div>
            <table className="mt-3 w-full text-sm"><tbody>{s.kpis.map((k) => (
              <tr key={k.metric} className="border-b border-line last:border-0"><td className="py-2 pr-3 font-semibold">{k.metric}</td><td className="py-2 text-[#3F444C]">{k.target}</td></tr>
            ))}</tbody></table>
            {s.learnings.length > 0 && (<>
              <div className="eyebrow mt-6">What your results say</div>
              <ul className="mt-2 list-disc pl-5 text-sm">{s.learnings.map((l) => <li key={l}>{l}</li>)}</ul>
            </>)}
          </div>
          <div className="card p-6 lg:col-span-2">
            <div className="eyebrow">Next 4 weeks</div>
            <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-4">{s.weeks.map((w) => (
              <div key={w.week} className="rounded-2xl bg-bg p-4">
                <p className="font-semibold">{w.week}</p><p className="text-sm text-muted">{w.focus}</p>
                <ul className="mt-2 list-disc pl-5 text-sm">{w.actions.map((a) => <li key={a}>{a}</li>)}</ul>
              </div>
            ))}</div>
          </div>
        </div>
      )}
    </main>
  );
}
