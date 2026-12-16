// AI Marketer rules. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  channelName, contentIssues, draftChecks, costUsd, dedupeKey, limitMessage, parseChat, parseDraft, parseStrategy, parseTasks, profileReady,
  similarTask, toTask, uniqueTasks, EMPTY_PROFILE,
} from "../lib/marketer/core.ts";
import { marketerLimits, pricesFor } from "../lib/marketer/config.ts";

test("profile needs a description, audience and goals", () => {
  assert.equal(profileReady(EMPTY_PROFILE), false);
  assert.equal(profileReady({ ...EMPTY_PROFILE, description: "A scheduling tool for indie founders who post on LinkedIn.", audience: "Indie founders", goals: "100 users" }), true);
  assert.equal(profileReady({ ...EMPTY_PROFILE, description: "short", audience: "Indie founders", goals: "100 users" }), false);
});

test("channel names are normalized", () => {
  assert.equal(channelName("twitter"), "X");
  assert.equal(channelName("LINKEDIN"), "LinkedIn");
  assert.equal(channelName("Indie Hackers"), "Indie Hackers");
  assert.equal(channelName(""), "Any");
});

test("tasks: same words in any order are the same task; near-duplicates are dropped", () => {
  assert.equal(dedupeKey("Write a post about pricing", "X"), dedupeKey("Pricing post: write it", "x"));
  assert.notEqual(dedupeKey("Write a post about pricing", "X"), dedupeKey("Write a post about pricing", "LinkedIn"));
  assert.equal(similarTask({ title: "Share a customer onboarding tip", channel: "X" }, { title: "Share one customer onboarding tip", channel: "X" }), true);
  assert.equal(similarTask({ title: "Share a customer onboarding tip", channel: "X" }, { title: "Reply to founders asking about pricing", channel: "X" }), false);
  const existing = [{ title: "Reply to 3 founders asking about scheduling", channel: "X" }];
  const list = [
    { title: "Reply to 3 founders asking about scheduling", channel: "X" }, // same as existing
    { title: "Explain why consistency beats virality", channel: "LinkedIn" },
    { title: "Explain why consistency beats virality!", channel: "LinkedIn" }, // duplicate inside the list
  ];
  assert.deepEqual(uniqueTasks(list, existing).map((t) => t.title), ["Explain why consistency beats virality"]);
});

test("tasks: parsed, normalized and capped", () => {
  const raw = JSON.stringify({ tasks: [
    { category: "opportunities", title: "Find founders complaining about posting", description: "d", objective: "Leads", priority: "HIGH", channel: "twitter", action: "Search", actionKind: "research", queries: ["\"hate posting on linkedin\"", "linkedin scheduling tool"] },
    { category: "educate", title: "Post a hook teardown", description: "d", objective: "Trust", priority: "urgent", channel: "LinkedIn", action: "Write", actionKind: "draft_post", queries: ["ignored"] },
    { category: "nonsense", title: "x" }, // title too short: dropped
    { category: "educate", title: "Post a hook teardown", channel: "LinkedIn" }, // duplicate: dropped
  ] });
  const t = parseTasks(`Sure! ${raw}`, 5);
  assert.equal(t.length, 2);
  assert.equal(t[0].priority, "high");
  assert.equal(t[0].channel, "X");
  assert.equal(t[0].queries.length, 2);
  assert.equal(t[1].priority, "medium"); // unknown → medium
  assert.deepEqual(t[1].queries, []); // only research tasks keep queries
  assert.equal(toTask({ title: "Do the thing", category: "weird", actionKind: "weird" })?.category, "custom");
});

test("strategy needs a summary, channels and weeks", () => {
  assert.equal(parseStrategy(JSON.stringify({ summary: "Go" })), null);
  const s = parseStrategy(JSON.stringify({
    summary: "Focus on **LinkedIn** first.", positioning: "p",
    audiences: [{ segment: "Solo founders", pains: ["no time"], whereTheyAre: "LinkedIn" }],
    channels: [{ channel: "linkedin", role: "Main", cadence: "3/week", priority: "high" }],
    pillars: [{ name: "Build in public", why: "trust", examples: ["a"] }],
    weeks: [{ focus: "Set up", actions: ["a"] }], kpis: [{ metric: "Signups", target: "20 (estimate)" }],
  }));
  assert.ok(s);
  assert.equal(s.summary, "Focus on LinkedIn first."); // markdown bold stripped
  assert.equal(s.channels[0].channel, "LinkedIn");
  assert.equal(s.weeks[0].week, "Week 1");
  assert.deepEqual(s.learnings, []);
});

test("chat: actions are validated; plain text still becomes a reply", () => {
  const a = parseChat(JSON.stringify({ reply: "Here's a plan.", actions: [
    { type: "draft", kind: "post", channel: "twitter", title: "Hook", text: "Most founders post too late." },
    { type: "task", task: { title: "DM 5 beta users for feedback", channel: "Email", priority: "high" } },
    { type: "post_now", text: "should be ignored" },
    { type: "draft", text: "" },
  ] }));
  assert.ok(a);
  assert.equal(a.actions.length, 2);
  assert.equal(a.actions[0].type === "draft" && a.actions[0].channel, "X");
  assert.equal(parseChat("Just text, no JSON.")?.reply, "Just text, no JSON.");
  assert.equal(parseChat(""), null);
});

test("drafts and channel limits", () => {
  assert.equal(parseDraft("{}"), null);
  assert.equal(parseDraft(JSON.stringify({ title: "t", text: "Hello" }))?.text, "Hello");
  assert.deepEqual(contentIssues("a".repeat(281), "X", "post"), ["281 characters: X allows 280."]);
  assert.deepEqual(contentIssues("a".repeat(281), "X", "thread"), []);
  assert.deepEqual(contentIssues("Try [your product] today", "LinkedIn", "post"), ["Has a [placeholder] to fill in."]);
});

test("cost estimates and limits are configurable", () => {
  assert.deepEqual(pricesFor("Groq", {}), [0.15, 0.75]);
  assert.deepEqual(pricesFor("Groq", { MARKETER_PRICE_GROQ: "1, 2" }), [1, 2]);
  assert.deepEqual(pricesFor("Groq", { MARKETER_PRICE_GROQ: "bad" }), [0.15, 0.75]);
  assert.deepEqual(pricesFor("Mystery", {}), [5, 25]);
  assert.equal(costUsd("Claude", { input: 1e6, output: 1e6 }, {}), 30);
  assert.deepEqual(marketerLimits({}), { dailyCalls: 40, monthlyUsd: 2 });
  assert.deepEqual(marketerLimits({ MARKETER_DAILY_CALLS: "5", MARKETER_MONTHLY_CAP_USD: "0.5" }), { dailyCalls: 5, monthlyUsd: 0.5 });
  const lim = { dailyCalls: 5, monthlyUsd: 1 };
  assert.equal(limitMessage({ callsToday: 4, usdMonth: 0.99 }, lim), null);
  assert.match(limitMessage({ callsToday: 5, usdMonth: 0 }, lim)!, /all 5/);
  assert.match(limitMessage({ callsToday: 0, usdMonth: 1 }, lim)!, /budget/);
  assert.match(limitMessage({ callsToday: 0, usdMonth: 0 }, { dailyCalls: 0, monthlyUsd: 1 })!, /turned off/);
});

test("pre-publish checks: numbers must come from the business facts; placeholders and over-length block", async () => {
  const { draftChecks, unsupportedNumbers } = await import("../lib/marketer/core.ts");
  const facts = "Plantwise. Free with a $4/month premium tier. 12 signups from one Reddit post.";
  assert.deepEqual(unsupportedNumbers("12 people signed up. Premium is $4.", facts), []);
  assert.deepEqual(unsupportedNumbers("Join 5,000 happy users in 3 days", facts), ["5000", "3"]);
  const ok = draftChecks("Your plants drink less in winter. Plantwise adjusts.", "LinkedIn", "post", facts);
  assert.ok(ok.every((c) => c.ok));
  const bad = draftChecks(`I'm excited to share [product] with 500 teams ${"x".repeat(300)}`, "X", "post", facts);
  assert.equal(bad.filter((c) => c.blocking && !c.ok).length, 2); // too long + placeholder
  assert.ok(bad.some((c) => !c.ok && c.text.includes("500")));
  assert.ok(bad.some((c) => !c.ok && c.text.startsWith("Stock phrases")));
});

import { fixedTask } from "../lib/marketer/onboarding.ts";
test("tracking ids do not create unsupported numerical claims", () => {
  const body = "Read https://example.com/r/ebcabef8-ddbc-43ac-a031-dbf141d313b5";
  const claims = (s: string) => draftChecks(s, "LinkedIn", "post", "").find(c => c.text.includes("number") || c.text.includes("Numbers"));
  assert.equal(claims(body)?.ok, true);
  assert.equal(claims("Saved 32 hours. " + body)?.ok, false);
});
test("first week is calendar based and avoids repeating completed growth steps", () => {
  const start = "2026-12-29";
  assert.equal(fixedTask(start, start, true)?.done, true);
  assert.equal(fixedTask(start, "2026-12-30", true, [12])?.done, true);
  assert.equal(fixedTask(start, "2026-12-31", true, [11])?.target, "studio");
  assert.equal(fixedTask(start, "2027-01-03", true)?.title, "Check conversions");
  assert.equal(fixedTask(start, "2027-01-04", true)?.number, 7);
  assert.equal(fixedTask(start, "2027-01-05", true), null);
  assert.equal(fixedTask(start, "2027-01-05", false)?.target, "strategy");
});
