"use client";
import { useState } from "react";
import type { Idea } from "@/lib/growth";
export default function Draft({
  idea,
  paid,
  id,
}: {
  id: string;
  idea: Idea;
  paid: boolean;
}) {
  const [result, setResult] = useState({});
  const [source, setSource] = useState(
    (idea.hook + "\n" + idea.source).slice(0, paid ? 1000 : 500),
  );
  const [text, setText] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(paid ? "/api/rewrite" : "/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tweet: source, objective: idea.objective }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.limit?"Daily free drafts used. Try again after 00:00 UTC.":data.error || "Try again later.");
      if (paid && !data.outputs[idea.format.toLowerCase()]) throw Error("No " + idea.format + " draft passed review. Try again or add more detail to your source.");
      setResult(data);
      setText(paid ? data.outputs[idea.format.toLowerCase()] : data.text);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-3">
      <label className="text-sm">
        Source · Add a real example or edit the question
        <textarea
          className="field mt-2"
          value={source}
          maxLength={paid ? 1000 : 500}
          onChange={(e) => setSource(e.target.value)}
        />
      </label>
      <button
        className="btn btn-blue justify-self-start"
        disabled={busy || source.trim().length < 10}
        onClick={run}
      >
        {busy ? "Generating…" : "Generate Post"}
      </button>
      {error && <p role="alert">{error}</p>}
      {text && (
        <>
          <textarea
            aria-label="LinkedIn draft"
            className="field h-64"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button
            className="btn"
            onClick={() => navigator.clipboard.writeText(text)}
          >
            Copy draft
          </button>
          {paid && (
            <button
              className="btn btn-dark"
              onClick={() => {
                sessionStorage.setItem(
                  "growthDraft:" + id,
                  JSON.stringify({
                    ...result,
                    text,
                    objective: idea.objective,
                    format: idea.format.toLowerCase(),
                  }),
                );
                location.assign("/dashboard?strategy=1");
              }}
            >
              Review &amp; schedule →
            </button>
          )}
        </>
      )}
    </div>
  );
}
