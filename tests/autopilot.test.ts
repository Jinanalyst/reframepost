// X Autopilot tests. Run: npm test   (Node 22.18+ runs TypeScript directly; no extra packages)
// The publisher runs against an in-memory Store whose claim is atomic like the SQL one (one conditional UPDATE per row).
import { test } from "node:test";
import assert from "node:assert/strict";
import { runTick, CAP_NOTICE, type Claimed, type Finish, type Poster, type Store } from "../lib/autopilot/publisher.ts";
import {
  canUseAutopilot, classifyXError, classifyXResponse, findDuplicate, freeSlots, generationMix, localToUtcDate, parseCsv, parsePasted,
  postIssues, xLength, type XOutcome,
} from "../lib/autopilot/core.ts";
import { publishToX } from "../lib/autopilot/xclient.ts";
import { isDryRun } from "../lib/autopilot/config.ts";

type Row = {
  id: string; userId: string; text: string; status: string; approvedAt: Date | null; scheduledAt: Date | null;
  claimToken: string | null; lockedAt: Date | null; xPostId?: string; error?: string | null; dryRun?: boolean;
};
const MIN = 60e3;
const NOW = new Date("2026-12-10T13:00:00Z"); // 22:00 in Seoul

class MemStore implements Store {
  rows = new Map<string, Row>();
  paused = new Map<string, string>();
  rateUntil = new Map<string, Date>();
  notice = new Map<string, string | null>();
  spend = new Map<string, number>();
  seq = 0;
  add(r: Partial<Row> & { id: string }) {
    this.rows.set(r.id, { userId: "u1", text: `Post ${r.id}: shipping the launch page today.`, status: "approved", approvedAt: NOW, scheduledAt: NOW, claimToken: null, lockedAt: null, ...r });
  }
  get(id: string) { return this.rows.get(id)!; }
  async recoverStuck(now: Date, ms: number) {
    let n = 0;
    for (const r of this.rows.values()) if (r.status === "publishing" && r.lockedAt! < new Date(now.getTime() - ms)) { r.status = "needs_check"; r.claimToken = null; n++; }
    return n;
  }
  async rescheduleMissed(now: Date, grace: number) {
    let n = 0;
    for (const r of this.rows.values()) {
      if (r.status !== "approved" || !r.scheduledAt || r.scheduledAt > new Date(now.getTime() - grace) || this.paused.has(r.userId)) continue;
      const taken = new Set([...this.rows.values()].filter((x) => x.scheduledAt).map((x) => Math.floor(x.scheduledAt!.getTime() / MIN)));
      r.scheduledAt = freeSlots(["22:00", "02:00"], 2, "Asia/Seoul", new Date(now.getTime() + MIN), 1, taken)[0]; n++;
    }
    return n;
  }
  async claimDue(now: Date, grace: number, limit: number) {
    // No await between the check and the flip: same guarantee as `UPDATE … WHERE id = ? AND status = 'approved'`.
    const token = `t${++this.seq}`, out: Claimed[] = [];
    const due = [...this.rows.values()].filter((r) => r.status === "approved" && r.approvedAt && r.scheduledAt && r.scheduledAt <= now
      && r.scheduledAt > new Date(now.getTime() - grace) && !this.paused.has(r.userId) && !((this.rateUntil.get(r.userId) ?? new Date(0)) > now));
    for (const r of due.slice(0, limit)) {
      r.status = "publishing"; r.claimToken = token; r.lockedAt = now;
      out.push({ id: r.id, userId: r.userId, text: r.text, claimToken: token, approvedAt: r.approvedAt, image: null });
    }
    return out;
  }
  async reserveSpend(userId: string, month: string, usd: number, cap: number, test: boolean) {
    const k = `${userId}:${month}:${test}`, cur = this.spend.get(k) ?? 0;
    if (cur + usd > cap + 1e-9) return false;
    this.spend.set(k, cur + usd); return true;
  }
  async refundSpend(userId: string, month: string, usd: number, test: boolean) {
    const k = `${userId}:${month}:${test}`; this.spend.set(k, Math.max(0, (this.spend.get(k) ?? 0) - usd));
  }
  async finish(id: string, token: string, f: Finish) {
    const r = this.get(id);
    if (r.claimToken !== token) return;
    r.status = f.status; r.claimToken = null;
    if (f.status === "posted") { r.xPostId = f.xPostId; r.dryRun = f.dryRun; } else r.error = f.error;
  }
  async release(id: string, token: string, note: string | null) {
    const r = this.get(id);
    if (r.claimToken === token && r.status === "publishing") { r.status = "approved"; r.claimToken = null; if (note) r.error = note; }
  }
  async pause(userId: string, reason: string) { this.paused.set(userId, reason); }
  async setRateLimit(userId: string, until: Date) { this.rateUntil.set(userId, until); }
  async setNotice(userId: string, n: string | null) { this.notice.set(userId, n); }
  async neverSay() { return ["easy money"]; }
}

/** Fake X: records every publish call; `answer` decides the outcome; `delayMs` keeps the call open. */
function fakeX(answer: (n: number) => XOutcome = (n) => ({ kind: "posted", id: `9${n}` }), delayMs = 0) {
  const calls: string[] = [];
  const poster: Poster = {
    async token() { return { ok: true, token: "tok", username: "minimumtostart" }; },
    async publish(_t, postId) {
      calls.push(postId);
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      return answer(calls.length);
    },
  };
  return { poster, calls };
}
const quiet = () => {};
const real = { now: NOW, dryRun: false, cap: 5, log: quiet };

test("two overlapping cron runs publish a post once", async () => {
  const s = new MemStore();
  s.add({ id: "p1" });
  const x = fakeX(undefined, 30);
  const [a, b] = await Promise.all([runTick(s, x.poster, real), runTick(s, x.poster, real)]);
  assert.equal(x.calls.length, 1);
  assert.equal(a.posted + b.posted, 1);
  assert.equal(s.get("p1").status, "posted");
  assert.equal(s.get("p1").xPostId, "91");
  // And a third run later doesn't post it again.
  await runTick(s, x.poster, { ...real, now: new Date(NOW.getTime() + 5 * MIN) });
  assert.equal(x.calls.length, 1);
});

test("two overlapping cron runs in test mode log a post once", async () => {
  const s = new MemStore();
  s.add({ id: "p1" });
  const logs: string[] = [];
  const x = fakeX();
  await Promise.all([runTick(s, x.poster, { ...real, dryRun: true, log: (m) => logs.push(m) }), runTick(s, x.poster, { ...real, dryRun: true, log: (m) => logs.push(m) })]);
  assert.equal(logs.length, 1);
  assert.equal(x.calls.length, 0, "test mode never calls X");
  assert.equal(s.get("p1").status, "posted");
  assert.equal(s.get("p1").dryRun, true);
});

test("a timeout becomes needs_check and is never retried", async () => {
  const s = new MemStore();
  s.add({ id: "p1" });
  const timeout = Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
  const x = fakeX(() => classifyXError(timeout));
  await runTick(s, x.poster, real);
  assert.equal(s.get("p1").status, "needs_check");
  await runTick(s, x.poster, { ...real, now: new Date(NOW.getTime() + 5 * MIN) });
  await runTick(s, x.poster, { ...real, now: new Date(NOW.getTime() + 60 * MIN) });
  assert.equal(x.calls.length, 1);
  assert.equal(s.get("p1").status, "needs_check");
});

test("publishToX: timeout on create is unknown; timeout on image upload is a plain failure", async () => {
  const orig = globalThis.fetch;
  const timeout = () => Promise.reject(Object.assign(new Error("aborted"), { name: "TimeoutError" }));
  try {
    globalThis.fetch = (() => timeout()) as typeof fetch;
    assert.equal((await publishToX("tok", "hello", null)).kind, "unknown");
    assert.equal((await publishToX("tok", "hello", { data: Buffer.from([0xff, 0xd8, 0xff]), mime: "image/jpeg", alt: "" })).kind, "failed");
    globalThis.fetch = (async () => new Response(JSON.stringify({ data: { id: "123", text: "hello" } }), { status: 201 })) as typeof fetch;
    assert.deepEqual(await publishToX("tok", "hello", null), { kind: "posted", id: "123" });
    globalThis.fetch = (async () => new Response("{}", { status: 503 })) as typeof fetch;
    assert.equal((await publishToX("tok", "hello", null)).kind, "unknown");
  } finally { globalThis.fetch = orig; }
});

test("the monthly spending cap blocks posting and shows a notice", async () => {
  const s = new MemStore();
  s.add({ id: "p1", text: "First post about the price curve." });
  s.add({ id: "p2", text: "Second post: devnet practice works today." });
  const x = fakeX();
  const out = await runTick(s, x.poster, { ...real, cap: 0.02 }); // room for one $0.015 post
  assert.equal(x.calls.length, 1);
  assert.equal(out.capped, true);
  const statuses = [s.get("p1").status, s.get("p2").status].sort();
  assert.deepEqual(statuses, ["approved", "posted"]);
  assert.equal(s.notice.get("u1"), CAP_NOTICE(0.02));
  // Next tick: still capped, still nothing.
  await runTick(s, x.poster, { ...real, cap: 0.02, now: new Date(NOW.getTime() + MIN) });
  assert.equal(x.calls.length, 1);
});

test("a cap of $0.10 blocks a post with a link ($0.20)", async () => {
  const s = new MemStore();
  s.add({ id: "p1", text: "Read more at https://example.com" });
  const x = fakeX();
  await runTick(s, x.poster, { ...real, cap: 0.1 });
  assert.equal(x.calls.length, 0);
  assert.equal(s.get("p1").status, "approved");
});

test("unapproved posts never publish", async () => {
  const s = new MemStore();
  s.add({ id: "draft", status: "draft", approvedAt: null });
  s.add({ id: "edited", status: "draft", approvedAt: null, scheduledAt: new Date(NOW.getTime() - 10 * MIN) });
  s.add({ id: "failed", status: "failed" });
  const x = fakeX();
  const logs: string[] = [];
  await runTick(s, x.poster, real);
  await runTick(s, x.poster, { ...real, dryRun: true, log: (m) => logs.push(m) });
  assert.equal(x.calls.length, 0);
  assert.equal(logs.length, 0);
  assert.equal(s.get("draft").status, "draft");
});

test("a claimed row without an approval time is given back, not posted", async () => {
  const s = new MemStore();
  s.add({ id: "p1" });
  const x = fakeX();
  const store: Store = Object.assign(Object.create(s), { claimDue: async (...a: Parameters<Store["claimDue"]>) => (await s.claimDue(...a)).map((c) => ({ ...c, approvedAt: null })) });
  await runTick(store, x.poster, real);
  assert.equal(x.calls.length, 0);
  assert.equal(s.get("p1").status, "approved");
});

test("a [FILL IN] blank that reached the queue fails instead of posting", async () => {
  const s = new MemStore();
  s.add({ id: "p1", text: "We hit [FILL IN: number] launches." });
  const x = fakeX();
  await runTick(s, x.poster, real);
  assert.equal(x.calls.length, 0);
  assert.equal(s.get("p1").status, "failed");
});

test("rate limit: waits until the reset time", async () => {
  const s = new MemStore();
  s.add({ id: "p1" });
  const until = new Date(NOW.getTime() + 15 * MIN);
  let first = true;
  const x = fakeX(() => (first ? (first = false, { kind: "rate_limited", until, error: "Rate limited" }) : { kind: "posted", id: "1" }));
  await runTick(s, x.poster, real);
  assert.equal(s.get("p1").status, "approved");
  await runTick(s, x.poster, { ...real, now: new Date(NOW.getTime() + 5 * MIN) });
  assert.equal(x.calls.length, 1, "no call before the reset");
  await runTick(s, x.poster, { ...real, now: new Date(NOW.getTime() + 16 * MIN) });
  assert.equal(s.get("p1").status, "posted");
});

test("login expired: pauses everything with the reason", async () => {
  const s = new MemStore();
  s.add({ id: "p1" }); s.add({ id: "p2" });
  const x = fakeX(() => classifyXResponse(401, new Headers(), {}));
  await runTick(s, x.poster, real);
  assert.equal(x.calls.length, 1);
  assert.match(s.paused.get("u1")!, /Reconnect X/);
  assert.equal(s.get("p1").status, "approved");
  assert.equal(s.get("p2").status, "approved");
  await runTick(s, x.poster, { ...real, now: new Date(NOW.getTime() + MIN) });
  assert.equal(x.calls.length, 1, "paused: nothing more");
});

test("a slot missed by more than 2 hours moves to the next free slot", async () => {
  const s = new MemStore();
  s.add({ id: "late", scheduledAt: new Date(NOW.getTime() - 3 * 3600e3) });
  const x = fakeX();
  const out = await runTick(s, x.poster, real);
  assert.equal(out.moved, 1);
  assert.equal(x.calls.length, 0, "no burst");
  // 22:00 Seoul today is now (taken? no): next free slot after now + 1 min is 02:00 Seoul = 17:00 UTC.
  assert.equal(s.get("late").scheduledAt!.toISOString(), "2026-12-10T17:00:00.000Z");
});

test("a post stuck in publishing becomes needs_check", async () => {
  const s = new MemStore();
  s.add({ id: "p1", status: "publishing", claimToken: "old", lockedAt: new Date(NOW.getTime() - 30 * MIN) });
  const x = fakeX();
  await runTick(s, x.poster, real);
  assert.equal(s.get("p1").status, "needs_check");
  assert.equal(x.calls.length, 0);
});

test("non-admins can't use Autopilot (the gate behind every 404)", () => {
  const prev = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = "boss@example.com, other@example.com";
  try {
    assert.equal(canUseAutopilot({ email: "boss@example.com" }), true);
    assert.equal(canUseAutopilot({ email: "BOSS@example.com" }), true);
    assert.equal(canUseAutopilot({ email: "customer@example.com" }), false);
    assert.equal(canUseAutopilot({ email: null }), false);
    assert.equal(canUseAutopilot(null), false);
  } finally { process.env.ADMIN_EMAILS = prev; }
});

test("Seoul posting times convert to UTC", () => {
  assert.equal(localToUtcDate("2026-12-11", "22:00", "Asia/Seoul").toISOString(), "2026-12-11T13:00:00.000Z");
  assert.equal(localToUtcDate("2026-12-11", "02:00", "Asia/Seoul").toISOString(), "2026-12-10T17:00:00.000Z");
  const from = new Date("2026-12-10T12:00:00Z"); // 21:00 Seoul
  assert.deepEqual(freeSlots(["22:00", "02:00"], 2, "Asia/Seoul", from, 4).map((d) => d.toISOString()), [
    "2026-12-10T13:00:00.000Z", "2026-12-10T17:00:00.000Z", "2026-12-11T13:00:00.000Z", "2026-12-11T17:00:00.000Z",
  ]);
  const taken = new Set([Math.floor(Date.parse("2026-12-10T13:00:00Z") / MIN)]);
  assert.equal(freeSlots(["22:00", "02:00"], 2, "Asia/Seoul", from, 1, taken)[0].toISOString(), "2026-12-10T17:00:00.000Z");
});

test("rules: length, [FILL IN], links, duplicates, import parsing, mix", () => {
  assert.equal(xLength("a".repeat(280)), 280);
  assert.ok(postIssues("a".repeat(281)).blockers.length);
  assert.ok(postIssues("We launched [FILL IN: date].").blockers.length);
  assert.match(postIssues("See www.minimumtostart.com").warnings.join(), /link/);
  assert.match(postIssues("Mainnet is live now!").warnings.join(), /mainnet/);
  assert.ok(findDuplicate("Launching a coin costs about 0.05 SOL in total.", [{ id: "a", text: "launching a coin costs about 0.05 SOL in total!" }]));
  assert.ok(findDuplicate("Building this alone in Korea with Claude Code. Today: the price curve.", [{ id: "a", text: "Building this alone in Korea with Claude Code. Tomorrow: the Raydium move." }]));
  assert.equal(findDuplicate("What would you name your first coin?", [{ id: "a", text: "Devnet practice works. Mainnet isn't open yet." }]), null);
  assert.deepEqual(parsePasted("one\n---\ntwo\n  ---  \n\nthree\n"), ["one", "two", "three"]);
  assert.deepEqual(parseCsv('text,date,time,image\n"Hello, world",2026-12-11,22:00,a.png\nNo date,,,\n'), [
    { text: "Hello, world", date: "2026-12-11", time: "22:00", image: "a.png" }, { text: "No date" },
  ]);
  assert.deepEqual(generationMix(30), { build: 12, explain: 8, question: 6, product: 4 });
  assert.equal(Object.values(generationMix(7)).reduce((a, b) => a + b, 0), 7);
});

test("test mode is on unless AUTOPILOT_DRY_RUN is exactly false", () => {
  assert.equal(isDryRun({}), true);
  assert.equal(isDryRun({ AUTOPILOT_DRY_RUN: "true" }), true);
  assert.equal(isDryRun({ AUTOPILOT_DRY_RUN: "no" }), true);
  assert.equal(isDryRun({ AUTOPILOT_DRY_RUN: "false" }), false);
  assert.equal(isDryRun({ AUTOPILOT_DRY_RUN: " FALSE " }), false);
});
