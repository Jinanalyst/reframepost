// Voice DNA: pure logic. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  describeChanges, dnaWithSimple, editDiff, findBanned, isRealEdit, normalizeDna, parseDnaJson, realSamples, scrubBanned, selectPosts, simpleFromDna, voiceEligible, voicePrompt,
} from "../lib/voice-dna/core.ts";

const DNA = {
  tone: "direct, dry, self-deprecating", sentence_length: "short", formality: 2,
  hook_patterns: ["Unpopular opinion: X"], closing_patterns: ["One-line verdict"], signature_phrases: ["ship it", "boring wins"],
  formatting: { uses_line_breaks: true, uses_lists: false, emoji_frequency: "none", capitalization: "lowercase" },
  topics: ["bootstrapping"], avoid: ["hashtags"], sample_posts: ["ship it. then fix it.", "boring wins. every time."],
};

test("normalizeDna keeps a valid profile and coerces bad values", () => {
  const d = normalizeDna(DNA)!;
  assert.equal(d.sentence_length, "short");
  assert.equal(d.formatting.capitalization, "lowercase");
  const bad = normalizeDna({ ...DNA, formality: 9, sentence_length: "huge", formatting: { emoji_frequency: "LOTS", uses_lists: "true" }, topics: "ai" })!;
  assert.equal(bad.formality, 5);
  assert.equal(bad.sentence_length, "mixed");
  assert.equal(bad.formatting.emoji_frequency, "rare");
  assert.equal(bad.formatting.uses_lists, true);
  assert.deepEqual(bad.topics, ["ai"]);
  assert.equal(normalizeDna({}), null);
  assert.equal(normalizeDna([1, 2]), null);
});

test("parseDnaJson reads plain, fenced and wrapped JSON; rejects garbage", () => {
  assert.ok(parseDnaJson(JSON.stringify(DNA)));
  assert.ok(parseDnaJson("Sure! ```json\n" + JSON.stringify(DNA) + "\n```"));
  assert.ok(parseDnaJson(JSON.stringify({ profile: DNA })));
  assert.equal(parseDnaJson("not json"), null);
  assert.equal(parseDnaJson('{"tone": '), null);
});

test("voiceEligible skips bare links and fragments", () => {
  assert.equal(voiceEligible("https://t.co/abc"), false);
  assert.equal(voiceEligible("look 👉 https://t.co/abc"), false);
  assert.equal(voiceEligible("Shipped the new pricing page today. https://t.co/abc"), true);
});

test("selectPosts puts top engagement first and drops link-only posts", () => {
  const posts = [
    { text: "low engagement post about nothing much", score: 1 },
    { text: "https://t.co/only-a-link", score: 999 },
    { text: "the best post I ever wrote, honestly", score: 50 },
  ];
  const s = selectPosts(posts, { top: 1, rest: 5 });
  assert.equal(s.usable, 2);
  assert.deepEqual(s.top, ["the best post I ever wrote, honestly"]);
  assert.deepEqual(s.rest, ["low engagement post about nothing much"]);
});

test("realSamples keeps only real posts, word for word", () => {
  const sources = ["Ship it. Then fix it. That's the whole playbook.", "Nobody reads your landing page. They skim it.", "Third post here, about pricing."];
  const out = realSamples(["ship it then fix it thats the whole playbook", "An invented post the model wrote"], sources, 3);
  assert.equal(out[0], sources[0]); // matched, replaced by the exact original
  assert.ok(!out.includes("An invented post the model wrote"));
  assert.ok(out.length >= 3 || out.length === sources.length);
});

test("findBanned catches the default list", () => {
  const cases: [string, string][] = [
    ["Here's the thing: nobody cares.", "Here's the thing"],
    ["Let's dive in.", "Let's dive in"],
    ["This is a game-changer for founders.", "game-changer"],
    ["In today's fast-paced world, speed matters.", "In today's fast-paced world"],
    ["Unlock your potential.", "Unlock"],
    ["Elevate your brand.", "Elevate"],
    ["Let me delve into it.", "Delve"],
    ["It's not just a tool, it's a mindset.", "It's not just X, it's Y"],
    ["Ship fast.\n\nAgree? 👇", "Agree? 👇"],
    ["Ship fast.\n\nThoughts?", "Thoughts?"],
    ["One — two — three.", "em dash (—) overuse"],
    ["🚀 Ship\n💡 Learn\n🔥 Repeat", "emoji bullets"],
  ];
  for (const [text, label] of cases) assert.ok(findBanned(text).includes(label), `${label} in ${JSON.stringify(text)}`);
  assert.deepEqual(findBanned("I shipped the pricing page.\n\nWhat would you change?"), []);
  assert.deepEqual(findBanned("One idea — just one."), []); // a single em dash is fine
});

test("a phrase the author's own tweet uses is allowed", () => {
  assert.deepEqual(findBanned("Honestly a game-changer.", "this was a game-changer for us"), []);
});

test("scrubBanned removes what the regeneration left in", () => {
  const out = scrubBanned("Here's the thing: speed wins — always — no matter what.\n\nThoughts?");
  assert.deepEqual(findBanned(out), []);
  assert.match(out, /^Speed wins/);
  assert.doesNotMatch(out, /Thoughts\?/);
});

test("editDiff and isRealEdit describe what the user changed", () => {
  const d = editDiff("Big news 🚀 we shipped!\n\n#startup #growth", "we shipped.");
  assert.equal(d.emojiBefore, 1);
  assert.equal(d.emojiAfter, 0);
  assert.equal(d.hashtagsBefore, 2);
  assert.ok(d.removedWords.includes("news"));
  assert.equal(isRealEdit("a  b\n", "a b"), false);
  assert.equal(isRealEdit("a b", "a c"), true);
});

test("describeChanges lists only fields that changed", () => {
  const a = normalizeDna(DNA)!;
  const b = { ...a, formatting: { ...a.formatting, emoji_frequency: "rare" as const } };
  assert.equal(describeChanges(a, b), "Emoji: none → rare");
  assert.equal(describeChanges(a, a), "");
});

test("voicePrompt carries the profile and the real posts", () => {
  const p = voicePrompt(normalizeDna(DNA)!);
  assert.match(p, /boring wins\. every time\./);
  assert.match(p, /Capitalization: lowercase/);
  assert.doesNotMatch(p, /"sample_posts"/); // samples go in as examples, not inside the JSON
});

test("Voice DNA sets the simple voice settings the draft checks use", () => {
  const simple = simpleFromDna(normalizeDna(DNA)!, { tone: "conversational", length: "long", noEmoji: false, noQuestions: false, noTags: false, notes: "say customers" });
  assert.equal(simple.tone, "direct"); // "direct, dry, self-deprecating"
  assert.equal(simple.length, "short");
  assert.equal(simple.noEmoji, true); // emoji_frequency none
  assert.equal(simple.noTags, true); // avoid: hashtags
  assert.equal(simple.notes, "say customers"); // the user's own notes are kept
});

test("a habit remembered in the simple settings updates Voice DNA", () => {
  const dna = normalizeDna({ ...DNA, formatting: { ...DNA.formatting, emoji_frequency: "rare" }, avoid: [] })!;
  const before = { tone: "direct" as const, length: "mixed" as const, noEmoji: false, noQuestions: false, noTags: false, notes: "" };
  const next = dnaWithSimple(dna, before, { ...before, noEmoji: true, noQuestions: true })!;
  assert.equal(next.formatting.emoji_frequency, "none");
  assert.ok(next.avoid.includes("closing questions"));
  assert.equal(dnaWithSimple(dna, before, before), null);
});
