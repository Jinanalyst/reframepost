import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreDraft } from "../lib/studio/scores.ts";
import { learnFromPerformance } from "../lib/analytics/learning.ts";
import { buildReport, type ContentRow } from "../lib/analytics/core.ts";

const trackingBase = "https://reframe.test/r/";
const context = { trackingBase, audience: "Solo founders", painPoints: "Measuring LinkedIn signups", cta: "Book a walkthrough" };
const url = trackingBase + "00000000-0000-0000-0000-000000000001";

test("the two draft scores reward different editorial signals and ignore link-only input", () => {
  assert.equal(scoreDraft("  ", context), null);
  assert.equal(scoreDraft(url, context), null);
  const useful = "Solo founders: measure signups from LinkedIn\n\nFor example, give each post its own link.";
  const tip = scoreDraft(useful, context)!;
  const offer = scoreDraft(useful + "\n\nBook a walkthrough\n" + url, context)!;
  assert.equal(tip.viral.value, 100);
  assert.equal(tip.conversion.value, 30);
  assert.equal(offer.viral.value, tip.viral.value);
  assert.equal(offer.conversion.value, 100);
});

test("external and malformed links are not credited as Reframe tracking", () => {
  for (const link of [url.replace("reframe.test", "other.test"), trackingBase + "fake"]) {
    const s = scoreDraft("Solo founders can track signups.\n\nBook a walkthrough\n" + link, context)!;
    assert.equal(s.conversion.checks.find((c) => c.label.includes("tracking"))?.passed, false);
  }
  const noProfile = scoreDraft("A helpful opening for a reader.", { trackingBase })!;
  assert.equal(noProfile.viral.checks.find((c) => c.label === "Audience language")?.passed, false);
});

const row = (id: string, extras: Partial<ContentRow> = {}): ContentRow => ({
  id, draftId: id, title: id, campaign: null, source: "linkedin", attached: true,
  impressions: 100, leads: null, clicks: 0, visitors: null, signups: null, purchases: null, revenue: null,
  ...extras,
});

test("performance compares rates for distinct links on distinct drafts, not raw clicks or missing conversions", () => {
  const lesson = learnFromPerformance([
    row("a", { signups: 3, clicks: 4 }),
    row("b", { impressions: 1000, signups: 12, clicks: 30 }),
    row("c", { signups: null, clicks: 100 }),
    row("d", { signups: 20, source: "x" }),
    row("same-draft", { draftId: "a", signups: 2 }),
  ])!;
  assert.equal(lesson.metric, "signups");
  assert.equal(lesson.higher.id, "a");
  assert.equal(lesson.comparison.id, "b");
  assert.equal(lesson.higher.perThousand, 30);
  assert.equal(lesson.comparison.perThousand, 12);
});

test("insufficient, tied or cross-channel measurements do not produce a winning claim", () => {
  assert.equal(learnFromPerformance([]), null);
  assert.equal(learnFromPerformance([row("a", { clicks: 9 }), row("b")]), null);
  assert.equal(learnFromPerformance([row("a", { clicks: 9 }), row("b", { clicks: 2, source: "x" })]), null);
  assert.equal(learnFromPerformance([row("a", { clicks: 9 }), row("b", { clicks: 9 })]), null);
  assert.equal(learnFromPerformance([row("a", { clicks: 9 }), row("b", { clicks: 8, impressions: 99 })]), null);
  const observed = learnFromPerformance([row("a", { purchases: 3 }), row("b", { purchases: 0 })]);
  assert.equal(observed?.comparison.count, 0);
  assert.equal(observed?.metric, "purchases");
});


test("existing analytics events supply the lesson without a new table", () => {
  const at = new Date("2026-12-15T12:00:00Z");
  const links = ["a", "b"].map(id => ({ id, draftId: "draft-" + id, title: id, destination: "https://example.test/?utm_source=linkedin", created: at }));
  const rows = [
    { id: "1", kind: "Impressions", amount: 250, linkId: "a" },
    { id: "2", kind: "Impressions", amount: 200, linkId: "b" },
    { id: "3", kind: "Demo Request", amount: 5, linkId: "a" },
    { id: "4", kind: "Contact Inquiry", amount: 2, linkId: "b" },
  ].map(row => ({ ...row, at, value: null, visitor: null }));
  const report = buildReport({ rows, links, posts: [], days: 30, now: +at + 1000, dayOf: (d) => d.toISOString().slice(0,10), profile: null });
  const lesson = learnFromPerformance(report.content);
  assert.equal(lesson?.metric, "leads");
  assert.equal(lesson?.higher.id, "a");
  assert.equal(lesson?.higher.perThousand, 20);
});
