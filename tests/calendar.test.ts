// Publishing Calendar: pure logic. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  actionsFor, addDays, addMonths, cleanPostUrl, displayStatus, isDay, monthGrid, startOfWeek, viewRange, viewTitle, weekDays,
} from "../lib/calendar/core.ts";

const NOW = new Date("2026-12-16T12:00:00Z");
const past = new Date("2026-12-16T11:00:00Z"), future = new Date("2026-12-17T09:00:00Z");

test("every row state maps to a calendar status", () => {
  const s = (status: string, mode = "auto", scheduledAt = future) => displayStatus({ status, mode, scheduledAt }, NOW);
  assert.equal(s("draft"), "awaiting_approval");
  assert.equal(s("pending"), "scheduled");
  assert.equal(s("pending", "auto", past), "scheduled"); // the worker picks it up; nothing for the user to do
  assert.equal(s("pending", "manual"), "scheduled");
  assert.equal(s("pending", "manual", past), "manual_due");
  assert.equal(s("processing"), "publishing");
  assert.equal(s("posted"), "published");
  assert.equal(s("failed"), "failed");
  assert.equal(s("cancelled"), "cancelled");
});

test("actions follow the state", () => {
  assert.deepEqual(actionsFor({ status: "pending", mode: "auto" }), { reschedule: true, cancel: true, retry: false, markPublished: false, review: false });
  assert.deepEqual(actionsFor({ status: "pending", mode: "manual" }), { reschedule: true, cancel: true, retry: false, markPublished: true, review: false });
  assert.deepEqual(actionsFor({ status: "failed", mode: "auto" }), { reschedule: true, cancel: true, retry: true, markPublished: true, review: false });
  assert.deepEqual(actionsFor({ status: "draft", mode: "auto" }), { reschedule: false, cancel: true, retry: false, markPublished: false, review: true });
  assert.deepEqual(actionsFor({ status: "cancelled", mode: "auto" }), { reschedule: false, cancel: false, retry: false, markPublished: false, review: true });
  for (const status of ["processing", "posted"]) {
    assert.ok(Object.values(actionsFor({ status, mode: "auto" })).every((v) => !v), `${status} is locked`);
  }
});

test("post links: http(s) only", () => {
  assert.equal(cleanPostUrl(" https://www.linkedin.com/feed/update/urn:li:share:1/ "), "https://www.linkedin.com/feed/update/urn:li:share:1/");
  assert.equal(cleanPostUrl("javascript:alert(1)"), null);
  assert.equal(cleanPostUrl("linkedin.com/post"), null);
  assert.equal(cleanPostUrl(""), null);
  assert.equal(cleanPostUrl(`https://x.com/${"a".repeat(600)}`), null);
});

test("date-only arithmetic", () => {
  assert.ok(isDay("2026-02-28"));
  assert.ok(!isDay("2026-02-30"));
  assert.ok(!isDay("2026-2-3"));
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2026-01-15", -1), "2025-12-15");
  assert.equal(startOfWeek("2026-12-16"), "2026-12-13"); // Wed → Sun
  assert.equal(startOfWeek("2026-12-13"), "2026-12-13");
  assert.deepEqual(weekDays("2026-12-16"), ["2026-12-13", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19"]);
});

test("month grid is 6 full weeks covering the month", () => {
  const g = monthGrid("2026-12-16");
  assert.equal(g.length, 42);
  assert.equal(g[0], "2026-11-29"); // Dec 1, 2026 is a Tuesday
  assert.ok(g.includes("2026-12-01") && g.includes("2026-12-31"));
  assert.deepEqual(viewRange("month", "2026-12-16"), { from: "2026-11-29", to: "2027-01-09" });
  assert.deepEqual(viewRange("week", "2026-12-16"), { from: "2026-12-13", to: "2026-12-19" });
  assert.deepEqual(viewRange("day", "2026-12-16"), { from: "2026-12-16", to: "2026-12-16" });
});

test("titles", () => {
  assert.equal(viewTitle("month", "2026-12-16"), "December 2026");
  assert.equal(viewTitle("day", "2026-12-16"), "Wed, Dec 16, 2026");
  assert.equal(viewTitle("week", "2026-12-16"), "Dec 13 – Dec 19, 2026");
});
