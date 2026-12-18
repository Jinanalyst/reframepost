import { test } from "node:test";
import assert from "node:assert/strict";
import { buildReport, bucketOf, weekBuckets, fmtInt, fmtMoney, delta, logWidth, type Row } from "../lib/analytics/core.ts";
import { destination, stats } from "../lib/growth.ts";
import { figures, guard } from "../lib/studio/guard.ts";

const now = Date.parse("2026-12-16T12:00:00Z");
const ago = (days: number) => new Date(now - days * 864e5);
const site = "https://example.org";
const links = ["a", "b"].map(id => ({ id, created: ago(45), draftId: null, title: id,
  destination: destination(site, site, id, "winter launch") }));
function row(kind: string, extra: Partial<Row> = {}): Row {
  return { kind, amount: 1, visitor: "v", linkId: "a", at: ago(1), value: null, id: crypto.randomUUID(), ...extra };
}
function report(rows: Row[], days = 30) {
  return buildReport({ rows, links, posts: [{at: ago(1)}, {at: ago(31)}], days, now,
    dayOf: d => d.toISOString().slice(0, 10), profile: null });
}
test("Growth metrics match in both rolling windows and deduplicate buyers", () => {
  const recent = [row("Website Visit"), row("Website Visit"), row("Signup", {value: 999}),
    row("Purchase", {value: 4900}), row("Purchase", {value: 100, linkId: "b"}), row("Purchase", {visitor: null})];
  const old = [row("Click", {at: ago(31)})];
  const r = report([...recent, ...old, row("Purchase", {at: ago(0), value: 500})]);
  assert.deepEqual(r.current, stats(recent, 1));
  assert.deepEqual(r.previous, stats(old, 1));
  assert.equal(r.revenue, 5000);
  assert.equal(r.purchases, 3);
  assert.equal(r.funnel.customers, 2);
  assert.equal(r.live.length, recent.length);
  assert.equal(r.channels[0].source, "linkedin");
  assert.equal(r.campaigns.length, 1);
  assert.equal(r.campaigns[0].campaign, "winter launch");
  assert.equal(r.campaigns[0].revenue, 5000);
  assert.equal(r.content[1].purchases, 1);
});
test("Missing data and recorded zero remain distinct", () => {
  const empty = report([row("Purchase")]);
  assert.equal(empty.revenue, null);
  assert.equal(fmtInt(empty.funnel.impressions), "—");
  const r = report([row("Impressions", { amount: 0, visitor: null }), row("Purchase", {value: 0})]);
  assert.equal(fmtInt(r.content[0].impressions), "0");
  assert.equal(fmtMoney(r.revenue), "$0");
});
test("Weekly signup buckets include partial days and split manual counts", () => {
  const starts = weekBuckets("2026-12-16", 30);
  assert.equal(starts.length, 5);
  assert.equal(bucketOf("2026-12-10", starts), 4);
  assert.equal(bucketOf("2026-12-09", starts), 3);
  const r = report([row("Signup", {at: ago(7)}), row("Signup", {visitor: null, amount: 3})], 7);
  assert.deepEqual(r.weeks, [{label: "2026-12-09", server: 1, manual: 3}]);
});
test("Relative change and log funnel widths", () => {
  assert.equal(delta(3, null), null);
  assert.equal(delta(3, 0), "new");
  assert.equal(delta(3, 2), "+50%");
  assert.equal(delta(1, 2), "−50%");
  assert.equal(logWidth(0, 100), 0);
  assert.equal(logWidth(100, 100), 100);
  assert.ok(logWidth(1, 1000000) >= 6);
  assert.ok(logWidth(10, 100) > logWidth(1, 100));
});

test("Anti-Slop Guard", () => {
  const src = "We cut onboarding from 7 steps to 3. Signups up 40%.";
  assert.deepEqual(figures("1,200 users, 40% and $49"), ["1200", "40%", "$49"]);
  assert.ok(guard("Onboarding went from 7 steps to 3.\n\nSignups: up 40%.", src).ok);
  const bad = guard("Here's the thing: 7 steps to 3 doubled signups by 300%. Thoughts?", src);
  assert.deepEqual(bad.figures.added, ["300%"]);
  assert.ok(bad.cliches.includes("here's the thing"));
  assert.ok(bad.addedQuestion);
  // tracking links are not figures
  assert.ok(guard("7 steps to 3.\n\nhttps://reframepost.site/r/ab12", src).figures.ok);
});

test("one campaign across two sites retains per-link clicks and conversions", () => {
  const targets = links.map((link, index) => index ? {
    ...link, destination: destination("https://second.test/pricing", null, link.id, "winter launch"),
  } : link);
  const result = buildReport({
    rows: [row("Click"), row("Signup"), row("Click", { linkId: "b" }),
      row("Click", { linkId: "b" }), row("Purchase", { linkId: "b", value: 2500 })],
    links: targets, posts: [], days: 30, now, profile: null,
    dayOf: d => d.toISOString().slice(0, 10),
  });
  assert.equal(result.campaigns[0].clicks, 3);
  assert.deepEqual(result.content.map(l => [l.id, l.clicks, l.signups, l.purchases]), [
    ["a", 1, 1, null], ["b", 2, null, 1],
  ]);
});
