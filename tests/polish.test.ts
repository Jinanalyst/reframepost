// Edit pass (lib/ai/polish.ts): the guard and the never-worse contract. No network: the model is a stub. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { POLISH_SYSTEM, parsePolished, polish, polishGuard } from "../lib/ai/polish.ts";

const SOURCE = "We cut our onboarding from 7 steps to 2. Activation went from 18% to 41% in three weeks.";
const DRAFT = "We cut our onboarding from 7 step to 2.\n\nActivation go from 18% to 41% in three weeks. Its the biggest jump we seen.";
const FIXED = "We cut our onboarding from 7 steps to 2.\n\nActivation went from 18% to 41% in three weeks. It's the biggest jump we've seen.";

test("polishGuard accepts grammar and spelling fixes", () => {
  assert.equal(polishGuard(DRAFT, FIXED, SOURCE), true);
  assert.equal(polishGuard(DRAFT, DRAFT, SOURCE), true);
});

test("polishGuard accepts removing slop and an invented closing moral", () => {
  const before = "We cut onboarding from 7 steps to 2. The result? Activation went from 18% to 41% in three weeks.\n\nFix the leak first. Then push traffic.";
  const after = "We cut onboarding from 7 steps to 2. Activation went from 18% to 41% in three weeks.";
  assert.equal(polishGuard(before, after, SOURCE), true);
});

test("polishGuard rejects changed or dropped numbers", () => {
  assert.equal(polishGuard(DRAFT, FIXED.replace("41%", "42%"), SOURCE), false);
  assert.equal(polishGuard(DRAFT, FIXED.replace(" in three weeks", ""), SOURCE), false);
});

test("polishGuard rejects new claims, emoji, hashtags, questions and slop", () => {
  assert.equal(polishGuard(DRAFT, FIXED + " We doubled revenue.", SOURCE), false);
  assert.equal(polishGuard(DRAFT, FIXED + " 🚀", SOURCE), false);
  assert.equal(polishGuard(DRAFT, FIXED + " #growth", SOURCE), false);
  assert.equal(polishGuard(DRAFT, FIXED + " Would you try it?", SOURCE), false);
  assert.equal(polishGuard(DRAFT, FIXED.replace("It's the biggest", "It's a game-changer, the biggest"), SOURCE), false);
});

test("polishGuard rejects rewrites that lose the author's words or language", () => {
  const rewritten = "Onboarding shrank from 7 stages to 2.\n\nWithin three weeks, activation climbed from 18% to 41%. Never had a larger increase.";
  assert.equal(polishGuard(DRAFT, rewritten, SOURCE), false);
  assert.equal(polishGuard(DRAFT, "", SOURCE), false);
  const ko = "온보딩을 7단계에서 2단계로 줄였다. 3주 만에 활성화율이 18%에서 41%가 됐다.";
  assert.equal(polishGuard(ko, "We cut onboarding from 7 steps to 2. Activation went from 18% to 41%.", ko), false);
});

test("polishGuard respects the user's voice settings", () => {
  const profile = { tone: "direct", length: "short", noEmoji: true, noQuestions: true, noTags: true, notes: "" } as const;
  assert.equal(polishGuard(DRAFT, FIXED, SOURCE, profile), true);
});

test("parsePolished reads wrapped JSON and bare arrays", () => {
  assert.equal(parsePolished('Sure:\n```json\n{"posts":[{"id":"story","text":"A **b**"}]}\n```').get("story"), "A b");
  assert.equal(parsePolished('[{"id":"x","text":"y"}]').get("x"), "y");
  assert.equal(parsePolished("not json").size, 0);
});

test("polish keeps only safe, changed edits and sends the issues it found", async () => {
  let sent: { posts: { id: string; issues: string[] }[] } | undefined;
  const edits = await polish(
    [{ id: "story", text: DRAFT }, { id: "short", text: "We cut onboarding from 7 steps to 2. Let that sink in." }, { id: "list", text: FIXED }],
    SOURCE,
    {
      generate: async (system, user) => {
        assert.equal(system, POLISH_SYSTEM);
        sent = JSON.parse(user);
        return JSON.stringify({ posts: [
          { id: "story", text: FIXED },
          { id: "short", text: "We cut onboarding from 9 steps to 2." }, // changed figure: must be dropped
          { id: "list", text: FIXED },                                      // unchanged: not reported
        ] });
      },
    },
  );
  assert.deepEqual([...edits.keys()], ["story"]);
  assert.equal(edits.get("story"), FIXED);
  assert.ok(sent!.posts.find((p) => p.id === "short")!.issues.includes("Let that sink in"));
});

test("polish never blocks: errors and timeouts return no edits", async () => {
  assert.equal((await polish([{ id: "a", text: DRAFT }], SOURCE, { generate: async () => { throw new Error("down"); } })).size, 0);
  const slow = polish([{ id: "a", text: DRAFT }], SOURCE, { timeoutMs: 20, generate: () => new Promise((r) => setTimeout(() => r(JSON.stringify({ posts: [{ id: "a", text: FIXED }] })), 500)) });
  assert.equal((await slow).size, 0);
  assert.equal((await polish([], SOURCE)).size, 0);
});
