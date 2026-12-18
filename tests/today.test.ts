import { test } from "node:test";
import assert from "node:assert/strict";
import { dayBefore, explainYesterday, type DayTweet } from "../lib/today.ts";
import { describeVoice } from "../lib/voice-dna/describe.ts";

const tw = (day: string, impressions: number, engagements = 0, text = "post"): DayTweet => ({ day, text, impressions, engagements });

test("dayBefore crosses month and year", () => {
  assert.equal(dayBefore("2026-01-01"), "2025-12-31");
  assert.equal(dayBefore("2026-03-01", 2), "2026-02-27");
});

test("yesterday compares views with the usual posting day", () => {
  const y = explainYesterday({
    today: "2026-12-18", linkedinPosted: 0, facts: [], tracking: false,
    tweets: [tw("2026-12-17", 900, 10, "first"), tw("2026-12-17", 600, 40, "the winner"), tw("2026-12-10", 1000), tw("2026-12-12", 1000), tw("2026-12-14", 1000), tw("2026-12-18", 5000)],
  });
  assert.equal(y.x.posts, 2);
  assert.equal(y.x.impressions, 1500);
  assert.equal(y.x.avgImpressions, 1000);
  assert.match(y.lines[0], /50% more views/);
  assert.match(y.lines[1], /the winner/);
  assert.match(y.lines[2], /Nothing went out on LinkedIn/);
  assert.equal(y.business, null);
});

test("no posts, no average, and link results when tracking is on", () => {
  const y = explainYesterday({
    today: "2026-12-18", linkedinPosted: 1, tracking: true, tweets: [tw("2026-12-15", 100)],
    facts: [{ day: "2026-12-17", kind: "Click", amount: 3, value: null }, { day: "2026-12-17", kind: "Purchase", amount: 1, value: 4900 }, { day: "2026-12-16", kind: "Click", amount: 9, value: null }],
  });
  assert.equal(y.lines[0], "You didn't post on X yesterday.");
  assert.equal(y.lines[1], "1 post went out on LinkedIn.");
  assert.equal(y.lines[2], "From your links: 3 clicks to your site, 1 sale.");
  assert.deepEqual(y.business, { clicks: 3, signups: 0, purchases: 1, revenue: 4900 });
});

test("describeVoice turns the profile into plain words", () => {
  const d = describeVoice({
    tone: "Direct and a little dry.", sentence_length: "short", formality: 2,
    hook_patterns: ["Starts with a number", ""], closing_patterns: ["Ends on a one-line lesson"], signature_phrases: ["ship it"],
    formatting: { uses_line_breaks: true, uses_lists: false, emoji_frequency: "none", capitalization: "lowercase" },
    topics: [], avoid: ["Motivational quotes"], sample_posts: ["", "real post"],
  });
  assert.equal(d.headline, "You sound direct and a little dry.");
  assert.deepEqual(d.style, ["Short sentences, one idea each", "Casual, like talking to a friend", "Lots of line breaks", "No emoji", "Writes in lowercase"]);
  assert.deepEqual(d.opens, ["Starts with a number"]);
  assert.equal(d.example, "real post");
});
