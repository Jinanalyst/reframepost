"use client";
import { useId } from "react";
import { objectives, objectiveInfo, type Objective } from "@/lib/growth";

/** Step 1 of Create: what the post is for. "" means "follow the Business Profile goal". */
export default function ObjectivePicker({ value, onChange, fromGoal }: {
  value: string; onChange: (v: string) => void;
  /** The objective the Business Profile's main goal maps to, if a profile is saved. */
  fromGoal: Objective | null;
}) {
  const id = useId();
  const active = (value || fromGoal || "") as Objective | "";
  const info = active ? objectiveInfo[active] : null;
  const card = (on: boolean) => `flex h-full cursor-pointer flex-col rounded-2xl border px-4 py-3 text-left transition ${on ? "border-2 border-brand bg-[#F5F9FE] px-[15px] py-[11px]" : "border-line bg-white hover:border-ink/30"}`;
  return (
    <section aria-labelledby={id} className="w-full rounded-xl border border-line bg-white p-4 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="text-base font-semibold">What should this post do?</h2>
        <span className="text-xs text-muted">Reframe changes the opening angle and the last line to match.</span>
      </div>
      <div role="radiogroup" aria-labelledby={id} className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <button type="button" role="radio" aria-checked={!value} onClick={() => onChange("")} className={card(!value)}>
          <span className="font-semibold">Match my business goal</span>
          <span className="mt-0.5 text-xs text-muted">{fromGoal ? `Uses ${fromGoal} from your Business Profile.` : "Save a Business Profile to set a default goal."}</span>
        </button>
        {objectives.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={value === o} onClick={() => onChange(o)} className={card(value === o)}>
            <span className="font-semibold">{o}</span>
            <span className="mt-0.5 text-xs text-muted">{objectiveInfo[o].meaning}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 rounded-xl bg-[#F4F4F0] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#3F444C]" aria-live="polite">
        {info ? <><b>{active}:</b> {info.meaning} {info.ending}{info.link ? " A tracking link box opens under the draft." : ""}</> : "No goal set. Posts stay close to the tweet with no call to action."}
      </p>
    </section>
  );
}
