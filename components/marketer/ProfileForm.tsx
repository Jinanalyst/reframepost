"use client";
import { useState } from "react";
import type { Profile } from "@/lib/marketer/core";
import { useRouter } from "next/navigation";
import { api } from "./shared";

const CHANNELS = ["X", "LinkedIn", "Reddit", "Email", "Blog", "Product Hunt", "YouTube", "Instagram"];

export default function ProfileForm({ initial, first }: { initial: Profile; first: boolean }) {
  const router = useRouter();
  const [p, setP] = useState(initial);
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => ({ ...x, [k]: v }));
  const toggle = (c: string) => set("channels", p.channels.includes(c) ? p.channels.filter((x) => x !== c) : [...p.channels, c]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const r = await api("profile", "PUT", p);
    setBusy(false);
    if (r.error) return setMsg({ ok: false, t: r.error });
    setMsg({ ok: true, t: "Saved. The Marketer uses this on every answer." });
    // First save: go straight to today's missions, which get planned from this profile.
    if (first) router.push("/dashboard/marketer"); else router.refresh();
  }
  const field = (k: keyof Profile, label: string, hint: string, rows = 3, required = false) => (
    <label className="block">
      <span className="text-sm font-semibold">{label}{required && <span className="text-red-700"> *</span>}</span>
      <span className="block text-xs text-muted">{hint}</span>
      {rows === 1
        ? <input className="field mt-1.5 !text-[15px]" value={p[k] as string ?? ""} onChange={(e) => set(k, e.target.value as never)} required={required} />
        : <textarea className="field mt-1.5 !text-[15px]" rows={rows} value={p[k] as string ?? ""} onChange={(e) => set(k, e.target.value as never)} required={required} />}
    </label>
  );

  return (
    <form onSubmit={save} className="card space-y-5 p-6 sm:p-8">
      <div className="grid gap-5 sm:grid-cols-2">
        {field("businessName", "Business or product name", "", 1)}
        {field("website", "Website", "Optional", 1)}
      </div>
      {field("description", "What you sell", "What it is, what it does, and the main problem it solves.", 3, true)}
      {field("audience", "Target audience", "Who buys it: role, situation, what they struggle with.", 3, true)}
      {field("goals", "Marketing goals", "e.g. First 100 users by March; 20 demo calls a month.", 2, true)}
      {field("industry", "Industry", "", 1)}
      {field("painPoints", "Customer pain points", "What gets in their way?", 2)}
      {field("competitors", "Main competitors", "", 2)}
      {field("callToAction", "Call to action", "What should readers do next?", 1)}
      {field("weeklyFrequency", "Posts per week", "1 to 7", 1)}
      {field("differentiation", "What makes it different", "Why someone picks you over alternatives (including doing nothing).", 2)}
      <fieldset>
        <legend className="text-sm font-semibold">Channels you can use</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {[...new Set([...CHANNELS, ...p.channels])].map((c) => (
            <button type="button" key={c} aria-pressed={p.channels.includes(c)} onClick={() => toggle(c)} className={`btn !px-4 !py-2 ${p.channels.includes(c) ? "btn-dark" : ""}`}>{c}</button>
          ))}
          <span className="inline-flex gap-1">
            <input aria-label="Add another channel" className="field !w-40 !py-2 !text-sm" placeholder="Other…" value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={40}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (custom.trim()) { toggle(custom.trim()); setCustom(""); } } }} />
          </span>
        </div>
      </fieldset>
      {field("tone", "Tone of voice", "e.g. Friendly, direct, no hype.", 1)}
      {field("pastActivity", "What you've tried so far", "Past campaigns and how they went, in your own words. Numbers help.", 3)}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-[#1F8A4C]" : "text-red-700"}`}>{msg.t}</p>}
      <button className="btn btn-dark btn-lg" disabled={busy}>{busy ? "Saving…" : first ? "Save and plan my day" : "Save profile"}</button>
    </form>
  );
}
