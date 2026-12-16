"use client";
import { useEffect, useRef, useState } from "react";
import ChatRail, { type Msg } from "./ChatRail";
import MissionCard from "./MissionCard";
import { api, PageHead, Spinner, type Task } from "./shared";

export default function TodayView(p: {
  paid: boolean; day: string; planDay: { n: number; total: number } | null; plannedAt: string | null; goal: string; channels: string[];
  tasks: Task[]; messages: Msg[]; context: { strategy: boolean; tweets: number }; aiReady: boolean;
}) {
  const [tasks, setTasks] = useState(p.tasks);
  const [plannedAt, setPlannedAt] = useState(p.plannedAt);
  const [busy, setBusy] = useState<"" | "plan" | "regen">("");
  const [err, setErr] = useState("");
  const [ask, setAsk] = useState<string | null>(null);
  const started = useRef(false);
  const hasPlan = tasks.some((t) => t.source === "daily");

  async function plan(op: "today" | "regenerate") {
    setBusy(op === "today" ? "plan" : "regen"); setErr("");
    const r = await api<{ tasks: Task[]; busy?: boolean }>("tasks", "POST", { op });
    setBusy("");
    if (r.error) return setErr(r.error);
    setTasks(r.tasks);
    setPlannedAt(new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }));
    if (r.busy && !r.tasks.length) setErr("Today's plan is being made in another tab. Refresh in a moment.");
  }
  // One plan per day: made the first time this page opens that day. The server refuses to make the same day twice.
  useEffect(() => {
    if (p.aiReady && !started.current && !hasPlan) { started.current = true; plan("today"); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function setStatus(id: string, status: string) {
    const before = tasks;
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, status } : t)));
    const r = await api("tasks", "PATCH", { id, status });
    if (r.error) { setTasks(before); setErr(r.error); }
  }
  const regenerate = () => {
    if (confirm("Make a new plan for today? Unfinished AI tasks are replaced. First-week tasks stay. Done ones stay. Uses one AI request.")) plan("regenerate");
  };

  const done = tasks.filter((t) => t.status === "done").length;
  const order = (t: Task) => t.source === "fixed" ? -1 : (t.status === "todo" ? 0 : 1);
  const date = new Date(`${p.day}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

  return (
    <div className={p.paid ? "xl:grid xl:grid-cols-[minmax(0,1fr)_440px]" : "max-w-4xl"}>
      <main className="min-w-0 px-6 py-10 sm:px-10 lg:px-14">
        <PageHead
          eyebrow={p.planDay ? `Day ${p.planDay.n} of your ${p.planDay.total}-day growth plan` : "AI Marketer"}
          title="Today’s marketing tasks"
          sub={<>{date}{plannedAt ? ` · Planned at ${plannedAt} from your Business Profile${p.context.strategy ? ", strategy" : ""} and recent results` : ""} · One plan per day</>}
        >
          {hasPlan && <button className="btn btn-lg mt-6" disabled={!!busy || !p.aiReady} onClick={regenerate}>{busy === "regen" ? "Making a new plan…" : "Regenerate plan"}</button>}
        </PageHead>
        {!p.paid && <a className="btn mt-4" href="/paywall">Explore AI planning and chat</a>}
        {p.paid && !p.aiReady && <p role="alert" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900">AI isn&apos;t configured on this server, so the Marketer can&apos;t plan or write yet.</p>}

        <div className="mt-8 grid gap-4 md:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
          <div className="card p-6">
            <div className="text-sm text-muted">Goal you chose</div>
            <div className="mt-1.5 text-[22px] font-semibold leading-snug">{p.goal}</div>
            <div className="mt-1.5 text-sm text-muted">Channels: {p.channels.length ? p.channels.join(" · ") : "none chosen"} · <a href="/dashboard/marketer/profile" className="underline">Edit goal</a></div>
          </div>
          <div className="card p-6">
            <div className="text-sm text-muted">Tasks done</div>
            <div className="mt-1 font-display text-[40px] font-bold leading-none">{done} / {tasks.length || "–"}</div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-black/10" role="progressbar" aria-label="Missions done" aria-valuemin={0} aria-valuemax={tasks.length} aria-valuenow={done}>
              <div className="h-full rounded-full bg-[#1F8A4C] transition-all" style={{ width: `${tasks.length ? (done / tasks.length) * 100 : 0}%` }} />
            </div>
          </div>
        </div>

        {err && <p role="alert" className="mt-5 text-sm text-red-700">{err}</p>}
        {busy === "plan" && <div className="card mt-5 p-6"><Spinner label="Planning today's missions from your profile, strategy and recent results…" /></div>}
        {!busy && !hasPlan && p.aiReady && <div className="card mt-5 p-6"><p className="text-muted">No plan for today yet.</p><button className="btn btn-dark mt-3" onClick={() => plan("today")}>Plan today</button></div>}

        <div className="mt-5 space-y-4">
          {[...tasks].sort((a, b) => order(a) - order(b)).map((t) => (
            <MissionCard key={t.id} t={t} onStatus={setStatus} onAsk={setAsk} />
          ))}
        </div>
      </main>
      {p.paid && <ChatRail initial={p.messages} context={p.context} ask={ask} onAsked={() => setAsk(null)}
        onTasks={(ts) => setTasks(ts)} />}
    </div>
  );
}
