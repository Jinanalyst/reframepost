import { test } from "node:test";
import assert from "node:assert/strict";
import {
  goals,
  ideas,
  stats,
  periodRows,
  previewAgent,
  destination,
  recentResults, growthTarget,
  week,
  type Fact,
  type Profile,
} from "../lib/growth.ts";
const end = Date.UTC(2026, 11, 14);
const fact = (
  kind: string,
  visitor: string | null = null,
  at = end - 1,
): Fact => ({ kind, visitor, linkId: "a", at: new Date(at), amount: 1 });
test("a click is neither a visit nor a conversion", () => {
  const s = stats([fact("Click", "1")], 0);
  assert.equal(s["Website Visitors"], null);
  assert.equal(s.Signups, null);
  assert.equal(s["Conversion Rate"], null);
  assert.equal(s.Customers, null);
});
test("only matched anonymous visitors count for conversion rate", () => {
  const s = stats(
    [
      fact("Website Visit", "1"),
      fact("Website Visit", "1"),
      fact("Website Visit", "2"),
      fact("Website Visit"),
      fact("Signup", "1"),
      fact("Signup", "3"),
      fact("Signup"),
    ],
    2,
  );
  assert.equal(s["Website Visitors"], 3);
  assert.equal(s.Signups, 3);
  assert.equal(s["Conversion Rate"], 50);
});
test("rolling periods are adjacent without overlap", () => {
  for (const n of [7, 30, 90]) {
    const from = end - n * 864e5;
    const events = [
      fact("Click", null, from),
      fact("Signup", null, from - 1),
      fact("Signup", null, end),
    ];
    assert.deepEqual(periodRows(events, end, n), [events[0]]);
    assert.deepEqual(periodRows(events, from, n), [events[1]]);
  }
});
test("tracking preserves query and fragment, enforces the profile HTTPS origin", () => {
  const site = "https://example.org";
  const url = new URL(destination(site + "/go?q=1#cta", site, "id", "summer"));
  assert.equal(url.searchParams.get("q"), "1");
  assert.equal(url.hash, "#cta");
  assert.equal(url.searchParams.get("utm_content"), "id");
  for (const bad of [
    "javascript:alert(1)",
    "https://example.org.evil.test",
    "http://example.org",
    "https://joe@example.org",
  ])
    assert.throws(() => destination(bad, site, "id", "summer"));
  assert.ok(previewAgent("LinkedInBot/1.0"));
  assert.ok(previewAgent("Twitterbot"));
  assert.ok(!previewAgent("Mozilla/5.0"));
});
test("all goals support seven types", () => {
  for (const goal of goals) {
    const plan = ideas(
      {
        "Main Business Goal": goal,
        "Customer Pain Points": "onboarding",
        "Weekly Posting Frequency": "7",
        "Target Audience": "founders",
      } as Profile,
      ["real post"],
      week(end),
    );
    assert.equal(new Set(plan.map((i) => i.type)).size, 7);
    assert.ok(
      plan.every(
        (i) =>
          i.source === "real post" && i.audience === "founders" && i.objective,
      ),
    );
  }
  assert.equal(week(end), week(end - 1) + 1);
});

test("rolling results separate clicks, visits and events without visitor data", () => {
  const report = recentResults([fact("Click", "secret"), fact("Free Trial", null, end-7*864e5),
    fact("Signup", null, end-8*864e5), fact("Purchase", null, end-35*864e5)], end);
  const lines = report.split("\n");
  assert.match(lines[0], /"Link Clicks":1/);
  assert.match(lines[0], /"Free Trial":1/);
  assert.match(lines[1], /"Signup":1/);
  assert.match(lines[2], /"Signup":1/);
  assert.match(lines[3], /"Purchase":1/);
  assert.doesNotMatch(report, /secret/);
  assert.match(recentResults([], end), /no recorded events/);
});
test("legacy views stay inside the workspace", () => {
  assert.equal(growthTarget("30-Day Growth Plan"), "/dashboard/marketer");
  assert.equal(growthTarget("https://example.org"), "/dashboard/marketer");
  assert.equal(growthTarget("Conversions","90"), "/dashboard/marketer/analytics?view=Conversions&days=90");
  assert.equal(growthTarget("Settings"), "/dashboard/marketer/profile");
});
