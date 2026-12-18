// AI-slop detector (lib/slop.ts). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { SLOP_PHRASES, blockHits, findSlop, scrubSlop, slopPrompt, staccato, stockPhrases } from "../lib/slop.ts";
import { review } from "../lib/voice.ts";
import { guard as studioGuard } from "../lib/studio/guard.ts";
import { BANNED_PHRASES } from "../lib/voice-dna/banned.ts";

const labels = (text: string, source = "") => findSlop(text, source).map((h) => h.label);

test("block phrases are caught in English and Korean", () => {
  const cases: [string, string][] = [
    ["I'm thrilled to announce our seed round.", "Thrilled / excited to announce"],
    ["We leverage AI to ship faster.", "Leverage"],
    ["It's not about the tools. It's about the team.", "It's not just X, it's Y"],
    ["Pricing was a pivotal moment.", "Pivotal / paramount / transformative"],
    ["Let me know in the comments what you'd do.", "Comment below"],
    ["What's your take on this?", "What do you think?"],
    ["The truth is, nobody reads onboarding emails.", "The truth is"],
    ["오늘 새로운 여정의 시작을 알립니다.", "놀라운 여정 / 새로운 여정의 시작"],
    ["여러분의 생각은 어떠신가요", "여러분의 생각은?"],
  ];
  for (const [text, label] of cases) assert.ok(blockHits(text).includes(label), `${label} in ${JSON.stringify(text)}`);
});

test("plain founder writing has no hits", () => {
  const post = "We cut onboarding from 7 steps to 2.\n\nActivation went from 18% to 41% in three weeks. People didn't want to configure anything before seeing value.";
  assert.deepEqual(findSlop(post), []);
  assert.deepEqual(blockHits("We had no leverage in that negotiation."), []); // the noun is fine
});

test("a phrase the source already uses is the author's own words", () => {
  assert.deepEqual(blockHits("Honestly a game-changer for us.", "this was a game-changer"), []);
  assert.deepEqual(labels("Hot take: retention beats traffic.", "Hot take: retention beats traffic"), []);
  assert.ok(labels("Hot take: retention beats traffic.").includes("Unpopular opinion / hot take"));
});

test("warn patterns: self-answered questions, colon bridges, intensifiers, exclamations", () => {
  assert.ok(labels("We shipped late. The result? 23 upgrades.").includes("Self-answered question"));
  assert.ok(labels("Here's what I learned:\n\nShip early.").includes("Here's why / how / what"));
  assert.ok(labels("It was really, truly, incredibly hard.").includes("stacked intensifiers (really, truly…)"));
  assert.ok(labels("We did it! Finally! Wow.").includes("exclamation marks"));
  assert.deepEqual(labels("We did it!", "so proud!"), []);
  for (const h of findSlop("We shipped late. The result? 23 upgrades.")) assert.equal(h.level, "warn");
});

test("staccato: every sentence on its own line, but not lists or real paragraphs", () => {
  const broetry = "Fewer steps.\nHigher activation.\n7 steps to 2.\n18% to 41%.\nThree weeks.\nNo setup.\nJust value.";
  assert.equal(staccato(broetry), true);
  assert.ok(labels(broetry).includes("one sentence per line throughout"));
  const list = "What changed:\n\n• Onboarding went from 7 steps to 2\n• Activation went from 18% to 41%\n• Setup moved after the first project\n• Fewer emails\n• No tour\n• One default template";
  assert.equal(staccato(list), false);
  const prose = "We cut onboarding from 7 steps to 2.\n\nActivation went from 18% to 41% in three weeks, and support tickets about setup stopped.";
  assert.equal(staccato(prose), false);
  // The author's own rhythm is allowed.
  assert.deepEqual(labels(broetry, broetry), []);
});

test("scrubSlop removes fixable phrases and keeps the sentence readable", () => {
  const out = scrubSlop("Here's the thing: speed wins — always — no matter what.\n\nThe truth is, we supercharge onboarding.\n\nThoughts?");
  assert.deepEqual(blockHits(out), []);
  assert.match(out, /^Speed wins, always, no matter what\./);
  assert.match(out, /We speed up onboarding\./);
  assert.ok(!/Thoughts/.test(out));
  // Source phrases survive.
  assert.match(scrubSlop("A game-changer.", "game-changer"), /game-changer/);
});

test("every check reads the same list", () => {
  assert.deepEqual(BANNED_PHRASES.map((r) => r.label), SLOP_PHRASES.filter((r) => r.level === "block").map((r) => r.label));
  // review() flags stock phrases (as written) but not the author's own.
  assert.ok(review("We shipped.", "We shipped. Let that sink in.").flags.some((f) => f.includes("Let that sink in")));
  assert.deepEqual(review("let that sink in, we shipped", "We shipped. Let that sink in.").flags, []);
  // Studio's Anti-Slop Guard flags the same phrases, lowercased.
  assert.deepEqual(studioGuard("We supercharge onboarding.", "We shipped.").cliches, ["supercharge"]);
  assert.deepEqual(stockPhrases("No issues here."), []);
});

test("slopPrompt lists every block rule and the habits", () => {
  const p = slopPrompt();
  for (const r of SLOP_PHRASES) assert.ok(p.includes(r.label), r.label);
  assert.match(p, /one sentence per line/);
});

test("contrast pairs, dash swaps, lesson lines and assistant words are caught", () => {
  const block: [string, string][] = [
    ["This isn't a pricing problem. It's a trust problem.", "This isn't X. It's Y."],
    ["Growth isn't about traffic. It's about retention.", "X isn't about Y. It's about Z."],
    ["That's the real lesson.", "That's the real lesson"],
    ["We need a robust process.", "Robust"],
    ["It helps teams streamline reviews.", "Streamline"],
  ];
  for (const [text, label] of block) assert.ok(blockHits(text).includes(label), `${label} in ${JSON.stringify(text)}`);
  assert.ok(labels("Ship small, not perfect.").includes("X, not Y"));
  assert.ok(labels("Not luck. Practice.").includes("Not X. Y."));
  assert.ok(blockHits("We spent 3 weeks – then quit – and restarted.").includes("em dash (—) overuse"));
  assert.ok(blockHits("We spent 3 weeks - then quit - and restarted.").includes("em dash (—) overuse"));
  assert.ok(!/ – | - /.test(scrubSlop("We spent 3 weeks – then quit – and restarted.")));
  // Plain writing stays clean.
  assert.deepEqual(blockHits("This is the point where we stopped. It isn't done yet. We still need tests."), []);
});
