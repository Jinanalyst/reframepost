"use client";
import { useEffect, useRef, useState } from "react";
import type { ChatAction } from "@/lib/marketer/core";
import { api, DraftCard, Priority, Spinner, Tag, type Task } from "./shared";

export type Msg = { id: string; role: "user" | "assistant"; content: string; actions: ChatAction[] };
const STARTERS = ["Help me get my first 100 users", "Create today's X marketing plan", "Find my customers' problems", "Why is my campaign underperforming?", "Write content about my customers' pain points"];

/** "Ask your AI Marketer": the right-hand rail on Today. Business context is loaded on the server for every answer. */
export default function ChatRail({ initial, context, ask, onAsked, onTasks }: {
  initial: Msg[]; context: { strategy: boolean; tweets: number }; ask: string | null; onAsked: () => void; onTasks: (t: Task[]) => void;
}) {
  const [msgs, setMsgs] = useState(initial);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [msgs.length, busy]);

  async function send(text: string) {
    const message = text.trim();
    if (message.length < 2 || busy) return;
    setBusy(true); setErr(""); setInput("");
    setMsgs((m) => [...m, { id: `local-${Date.now()}`, role: "user", content: message, actions: [] }]);
    const r = await api<{ id: string; reply: string; actions: ChatAction[] }>("chat", "POST", { message });
    setBusy(false);
    if (r.error) { setErr(r.error); setMsgs((m) => m.slice(0, -1)); setInput(message); return; } // not saved on the server either
    setMsgs((m) => [...m, { id: r.id, role: "assistant", content: r.reply, actions: r.actions }]);
  }
  useEffect(() => { if (ask) { send(ask); onAsked(); } }, [ask]); // eslint-disable-line react-hooks/exhaustive-deps

  async function clear() {
    if (!confirm("Delete this conversation? Your missions and saved content stay.")) return;
    const r = await api("chat", "DELETE");
    if (r.error) setErr(r.error); else setMsgs([]);
  }
  const chips = ["Business Profile", ...(context.strategy ? ["Content strategy"] : []), context.tweets ? `${context.tweets} X posts with results` : "Recent post results"];

  return (
    <aside aria-labelledby="rail-h" className="flex flex-col border-t border-line bg-white xl:sticky xl:top-0 xl:h-screen xl:border-l xl:border-t-0">
      <div className="border-b border-line px-6 pb-5 pt-8">
        <div className="flex items-start justify-between gap-3">
          <h2 id="rail-h" className="text-[26px] leading-tight">Ask your AI Marketer</h2>
          {msgs.length > 0 && <button className="mt-1.5 text-xs text-muted hover:text-ink" onClick={clear}>Clear</button>}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">{chips.map((c) => <span key={c} className="rounded-full bg-[#E8F1FB] px-3 py-1 text-[13px] text-brand">{c}</span>)}</div>
        <p className="mt-3 text-sm text-muted">Loaded into every answer, so you don&apos;t re-explain your business.</p>
      </div>

      <div ref={list} className="min-h-[320px] flex-1 space-y-5 overflow-y-auto px-6 py-6" aria-live="polite">
        {!msgs.length && !busy && <p className="text-[15px] text-muted">Ask about your marketing in your own words, or pick a question below.</p>}
        {msgs.map((m) => m.role === "user"
          ? <div key={m.id} className="ml-auto w-fit max-w-[88%] whitespace-pre-wrap rounded-2xl bg-ink px-5 py-3.5 text-[16px] leading-snug text-white">{m.content}</div>
          : <div key={m.id} className="space-y-3">
              <p className="whitespace-pre-wrap text-[16px] leading-relaxed text-[#2B2F36]">{m.content}</p>
              {m.actions.map((a, i) => a.type === "draft"
                ? <DraftCard key={i} compact draft={{ kind: a.kind, channel: a.channel, title: a.title, text: a.text, source: "chat", sourceNote: `“${(msgs[msgs.indexOf(m) - 1]?.content ?? "").slice(0, 300)}”` }} />
                : <TaskAction key={i} task={a.task} onTasks={onTasks} />)}
            </div>)}
        {busy && <Spinner label="Thinking with your business context…" />}
        {msgs.some((m) => m.actions.some((a) => a.type === "draft")) && <p className="text-xs leading-relaxed text-muted">Nothing posts until you approve it. Verify names, claims and context before posting.</p>}
      </div>

      <div className="border-t border-line px-6 pb-6 pt-4">
        {err && <p role="alert" className="mb-2 text-sm text-red-700">{err}</p>}
        <div className="flex flex-wrap gap-2">{STARTERS.slice(0, msgs.length ? 3 : 5).map((s) => (
          <button key={s} className="rounded-full border border-line px-3.5 py-2 text-left text-[13px] text-[#2B2F36] hover:border-ink/30" disabled={busy} onClick={() => send(s)}>{s}</button>
        ))}</div>
        <form className="mt-4 flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <label htmlFor="rail-in" className="sr-only">Ask about your marketing</label>
          <textarea id="rail-in" rows={1} maxLength={2000} placeholder="Ask about your marketing…" value={input} onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input); } }}
            className="min-h-[56px] flex-1 resize-none rounded-full border border-line bg-bg px-5 py-4 text-[15px] outline-none focus:border-brand" />
          <button aria-label="Send" disabled={busy || input.trim().length < 2} className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-ink text-white disabled:opacity-40">
            <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 10h11M11 5l5 5-5 5" /></svg>
          </button>
        </form>
      </div>
    </aside>
  );
}

function TaskAction({ task, onTasks }: { task: Extract<ChatAction, { type: "task" }>["task"]; onTasks: (t: Task[]) => void }) {
  const [state, setState] = useState<"" | "busy" | "added">("");
  const [err, setErr] = useState("");
  async function add() {
    setState("busy"); setErr("");
    const r = await api<{ tasks: Task[] }>("tasks", "POST", { op: "add", task, source: "chat" });
    if (r.error) { setErr(r.error); setState(""); return; }
    setState("added"); onTasks(r.tasks);
  }
  return (
    <div className="rounded-2xl border border-line p-4">
      <div className="flex flex-wrap items-center gap-2"><Priority p={task.priority} /><Tag>{task.channel}</Tag></div>
      <p className="mt-2 font-semibold">{task.title}</p>
      {task.description && <p className="mt-1 text-sm text-muted">{task.description}</p>}
      {err && <p role="alert" className="mt-2 text-sm text-red-700">{err}</p>}
      <div className="mt-3">{state === "added"
        ? <span className="text-sm font-semibold text-[#1F8A4C]">Added to today&apos;s missions.</span>
        : <button className="btn" disabled={state === "busy"} onClick={add}>{state === "busy" ? "Adding…" : "Add to today's missions"}</button>}</div>
    </div>
  );
}
