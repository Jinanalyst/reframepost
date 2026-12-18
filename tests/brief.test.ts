// Message brief and reference library: pure logic. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { inSource, parseBrief } from "../lib/ai/brief-core.ts";
import { copiesReference, cosine, fromBlob, parseShape, pickReferences, sharedRun, toBlob, type ReferenceRow } from "../lib/references-core.ts";

const TWEET = "Shipped the new onboarding last week. 3 testers finished setup in under 2 minutes. Before it took 11. Still don't know if they'll stay.";

test("parseBrief keeps only specifics that are in the source", () => {
  const raw = JSON.stringify({
    message: "The new onboarding cut setup time, but retention is unknown.",
    kind: "result", stance: "tentative",
    specifics: ["3 testers finished setup in under 2 minutes", "Before it took 11", "Retention went up 40%", "made by the best team in SaaS"],
    missing: ["a lesson for founders", "who the product is for"],
    lead_with: "3 testers finished setup in under 2 minutes", cta_fit: "weak", cta_hint: "trying the new setup",
  });
  const b = parseBrief("Sure:\n" + raw, TWEET);
  assert.ok(b);
  assert.deepEqual(b.specifics, ["3 testers finished setup in under 2 minutes", "Before it took 11"]);
  assert.equal(b.stance, "tentative");
  assert.equal(b.lead_with, "3 testers finished setup in under 2 minutes");
  assert.equal(b.cta_hint, "trying the new setup");
});

test("parseBrief rejects unusable answers and fills safe defaults", () => {
  assert.equal(parseBrief("no json here", TWEET), null);
  assert.equal(parseBrief(JSON.stringify({ message: "x", specifics: ["Revenue doubled to $40k"] }), TWEET), null);
  const b = parseBrief(JSON.stringify({ message: "Setup got faster.", specifics: ["Before it took 11"], kind: "weird", cta_fit: "none", cta_hint: "ignored", lead_with: "invented" }), TWEET)!;
  assert.equal(b.kind, "update");
  assert.equal(b.cta_hint, "");
  assert.equal(b.lead_with, "Before it took 11");
});

test("inSource: numbers must match, wording may differ a little, Korean particles are fine", () => {
  assert.ok(inSource("3 testers finished setup in under 2 minutes", TWEET));
  assert.ok(!inSource("4 testers finished setup", TWEET));
  assert.ok(inSource("상품 페이지를 3번 고쳤다", "이번 주에 상품 페이지를 3번 고쳤다. 전환은 그대로."));
  assert.ok(!inSource("매출이 두 배가 됐다", "이번 주에 상품 페이지를 3번 고쳤다."));
});

test("copy check: 6 words in a row from a reference, unless the source has them too", () => {
  const ref = "I rewrote the pricing page three times before anyone noticed the button was broken.";
  assert.equal(sharedRun("We changed the pricing page three times this month.", ref), 5);
  assert.ok(!copiesReference("We changed the pricing page three times this month.", [ref]));
  assert.ok(copiesReference("Honestly, I rewrote the pricing page three times before launch.", [ref]));
  assert.ok(!copiesReference("I rewrote the pricing page three times. Then we launched.", [ref], "I rewrote the pricing page three times"));
});

test("parseShape keeps structure and drops moves that copy the post", () => {
  const post = "We lost our biggest client on Monday. By Friday we had rebuilt the pipeline from scratch.";
  const s = parseShape(JSON.stringify({ opening: "event", paragraphs: 3.4, hook_alone: true, list: false, length: "short", moves: ["the event that started it", "we lost our biggest client", "what the author did next"], ending: "the last result, no lesson" }), post)!;
  assert.deepEqual(s.moves, ["the event that started it", "what the author did next"]);
  assert.equal(s.paragraphs, 3);
  assert.equal(parseShape(JSON.stringify({ moves: ["only one"] })), null);
});

test("pickReferences: similarity threshold, own posts first on ties, different kinds", () => {
  const shape = { opening: "event" as const, paragraphs: 2, hook_alone: false, list: false, length: "short" as const, moves: ["a", "b"], ending: "" };
  const row = (id: string, embedding: number[], kind: string, origin: "curated" | "own" = "curated"): ReferenceRow => ({ id, origin, kind, message: id, shape, embedding });
  const rows = [row("a", [1, 0], "story"), row("b", [0.95, 0.05], "story"), row("c", [0.9, 0.1], "result", "own"), row("far", [0, 1], "tip")];
  assert.deepEqual(pickReferences([1, 0], rows, 2).map((r) => r.id), ["c", "a"]);
  assert.deepEqual(pickReferences([1, 0], rows).map((r) => r.id), ["c", "a", "b"]);
  assert.ok(Math.abs(cosine([1, 0], [0, 1])) < 1e-9);
  assert.deepEqual(pickReferences([0, 0], rows), []);
});

test("embeddings round-trip through the BLOB format", () => {
  const v = [0.25, -1.5, 3];
  assert.deepEqual(fromBlob(toBlob(v)), v);
  assert.deepEqual(fromBlob(null), []);
});
