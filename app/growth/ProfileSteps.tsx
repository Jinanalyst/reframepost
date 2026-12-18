"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { fields, goals, type Profile } from "@/lib/growth";
import { save } from "./actions";

const prompts: Record<keyof Profile, [string, string, string?]> = {
  "Business Name": [
    "What’s your business called?",
    "Use the name you want readers to recognize on LinkedIn.",
    "e.g. Northstar Studio",
  ],
  "Website URL": [
    "Where can people find you?",
    "We’ll use this website for your tracking links.",
    "https://example.com",
  ],
  Industry: [
    "What industry are you in?",
    "Be specific so your posts use language your readers know.",
    "e.g. Software for design teams",
  ],
  "Product Description": [
    "What do you offer?",
    "Describe what someone can do with your product or service.",
    "We help freelance designers collect client feedback in one place.",
  ],
  "Target Audience": [
    "Who do you want to reach?",
    "Think about their role, type of business and priorities.",
    "Freelance designers managing several client projects",
  ],
  "Customer Pain Points": [
    "What gets in their way?",
    "List the problems your customers want to solve, one per line.",
    "Feedback gets lost across emails and chat threads.",
  ],
  "Main Competitors": [
    "What do they use today?",
    "Include competitors or other ways they solve the problem. Enter “None” if nothing comes to mind.",
    "Email, shared documents, spreadsheets",
  ],
  "Main Business Goal": [
    "What’s your main goal?",
    "Choose one priority for your LinkedIn content.",
  ],
  "Call to Action": [
    "What should interested readers do?",
    "We’ll suggest this action when it fits the post.",
    "e.g. Start a free trial",
  ],
  "Weekly Posting Frequency": [
    "How often would you like to post?",
    "Choose a weekly pace you can maintain. You’ll approve each post before it goes live.",
  ],
};

export default function ProfileSteps({ initial }: { initial?: Profile }) {
  const [answers, setAnswers] = useState<Partial<Profile>>(
    initial ?? { "Weekly Posting Frequency": "3" },
  );
  const [index, setIndex] = useState(initial ? fields.length : 0);
  const [original, setOriginal] = useState("");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const review = index === fields.length;
  const field = fields[index];
  const [question, hint, example] = review
    ? ["Review your business profile", "Edit any answer before saving."]
    : prompts[field];
  const choices =
    field === "Main Business Goal"
      ? goals
      : field === "Weekly Posting Frequency"
        ? ["1", "2", "3", "4", "5", "6", "7"]
        : null;
  const value = answers[field] ?? "";
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [index]);
  function go(next: number, edit = false) {
    setError("");
    if (edit) setOriginal(answers[fields[next]] ?? "");
    setEditing(edit);
    setIndex(next);
  }
  function update(v: string) {
    setError("");
    setAnswers((old) => ({ ...old, [field]: v }));
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    if (review) {
      const data = new FormData();
      for (const key of fields) data.set(key, answers[key] ?? "");
      start(async () => {
        try {
          const result = await save(data);
          if (result.error) setError(result.error);
          else window.location.assign(initial ? "/app/settings?tab=profile&toast=" + encodeURIComponent("Business Profile saved.") : "/app");
        } catch {
          setError(
            "We couldn’t save your profile. Your answers are still here. Please try again.",
          );
        }
      });
      return;
    }
    let answer = value.trim();
    if (!answer)
      return setError(
        choices
          ? "Choose an option to continue."
          : "Enter an answer to continue.",
      );
    if (field === "Website URL") {
      if (!/^[a-z][a-z0-9+.-]*:/i.test(answer)) answer = "https://" + answer;
      try {
        const url = new URL(answer);
        if (
          url.protocol !== "https:" ||
          !url.hostname ||
          url.username ||
          url.password
        )
          throw Error();
      } catch {
        return setError(
          "Enter a valid HTTPS address, such as https://example.com.",
        );
      }
    }
    if (answer.length > 500) return setError("Use 500 characters or fewer.");
    update(answer);
    go(editing ? fields.length : index + 1);
  }
  const control = {
    id: "answer",
    value,
    placeholder: example,
    maxLength: 500,
    "aria-labelledby": "question",
    "aria-describedby": error ? "hint failure" : "hint",
    "aria-invalid": !!error,
    className: "field !rounded-xl !py-4 focus:ring-4 focus:ring-blue-50",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      update(e.target.value),
  };
  return (
    <form
      className="mx-auto max-w-[640px] px-5 pt-10 pb-16 sm:pt-[10vh]"
      onSubmit={submit}
    >
      <div className="mb-3 flex items-center justify-between gap-2 text-sm font-medium text-muted">
        <span className="eyebrow">Business Profile</span>
        <span>
          {review
            ? "Review"
            : editing
              ? "Editing answer"
              : "Step " + (index + 1) + " of " + fields.length}
        </span>
      </div>
      <div className="mb-8 flex gap-1.5" aria-hidden="true">
        {fields.map((key, i) => (
          <span
            key={key}
            className={
              "h-1.5 flex-1 rounded-full " +
              (review || i <= index ? "bg-brand" : "bg-[#dedfdd]")
            }
          />
        ))}
      </div>
      <div className="card p-6 shadow-[0_8px_32px_#10294a06] sm:p-10">
        <h1
          ref={heading}
          tabIndex={-1}
          id="question"
          className="text-[30px] leading-[1.12] outline-none sm:text-[38px]"
        >
          {question}
        </h1>
        <p id="hint" className="mt-3 mb-7 leading-relaxed text-muted">
          {hint}
        </p>
        {review ? (
          <dl className="divide-y divide-line">
            {fields.map((key, i) => (
              <div
                key={key}
                className="flex items-start justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <dt className="text-xs font-semibold text-muted">{key}</dt>
                  <dd className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {answers[key]}
                    {key === "Weekly Posting Frequency" ? " per week" : ""}
                  </dd>
                </div>
                <button
                  type="button"
                  disabled={pending}
                  aria-label={"Edit " + key}
                  onClick={() => go(i, true)}
                  className="cursor-pointer p-2 text-sm font-semibold text-brand"
                >
                  Edit
                </button>
              </div>
            ))}
          </dl>
        ) : choices ? (
          <fieldset
            key={field}
            aria-labelledby="question"
            aria-describedby="hint"
            className={
              field === "Main Business Goal"
                ? "grid gap-2 sm:grid-cols-2"
                : "grid grid-cols-4 gap-2 sm:grid-cols-7"
            }
          >
            {choices.map((c) => (
              <label
                key={c}
                className={
                  "flex min-h-12 cursor-pointer items-center justify-center rounded-xl border p-2 text-center text-sm font-medium has-focus-visible:ring-2 has-focus-visible:ring-brand has-focus-visible:ring-offset-2 " +
                  (value === c
                    ? "border-brand bg-blue-50 text-brand"
                    : "border-line hover:bg-bg")
                }
              >
                <input
                  className="sr-only"
                  name="choice"
                  type="radio"
                  value={c}
                  checked={value === c}
                  onChange={() => update(c)}
                />
                {c}
              </label>
            ))}
          </fieldset>
        ) : (
          <div key={field}>
            <label
              htmlFor="answer"
              className="mb-2 block text-sm font-semibold"
            >
              {field}
            </label>
            {index >= 3 && index <= 6 ? (
              <textarea {...control} rows={4} />
            ) : (
              <input
                {...control}
                type="text"
                inputMode={index === 1 ? "url" : "text"}
                autoComplete={
                  index === 0 ? "organization" : index === 1 ? "url" : "off"
                }
              />
            )}
          </div>
        )}
        {error && (
          <p role="alert" id="failure" className="mt-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3">
          {index > 0 || editing ? (
            <button
              type="button"
              className="btn"
              disabled={pending}
              onClick={() => {
                if (editing) update(original);
                go(editing ? fields.length : index - 1);
              }}
            >
              {editing ? "Cancel" : "Back"}
            </button>
          ) : null}
          <button
            type="submit"
            className="btn btn-blue ml-auto min-h-12"
            disabled={pending}
          >
            {pending
              ? "Saving…"
              : review
                ? "Save profile"
                : editing || index === fields.length - 1
                  ? "Review answers →"
                  : "Continue →"}
          </button>
        </div>
      </div>
      <p className="mx-auto mt-5 max-w-md text-center text-xs leading-relaxed text-muted">
        Use public business details only. AI providers may process your answers
        after you save.
      </p>
    </form>
  );
}
