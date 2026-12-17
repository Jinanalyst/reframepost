import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { generate } from "@/lib/ai/provider";
import { genericPost, voicePost } from "@/lib/ai/rewrite";
import { logCall } from "@/lib/calls";
import { engagement, stripLinks, syncX, XError } from "@/lib/x";
import {
  describeChanges, editDiff, EDITS_PER_LEARNING, isRealEdit, MIN_PASTED_POSTS, MIN_X_POSTS, normalizeDna, parseDnaJson,
  realSamples, selectPosts, simpleFromDna, voiceEligible, type VoiceDna,
} from "./core";
import { readVoice } from "@/lib/voice";
import { ANALYZE_SYSTEM, analyzeUser, LEARN_SYSTEM } from "./prompts";

const { voiceProfiles, voiceProfileHistory, voiceEdits, xAccounts, tweets, users } = schema;
export type VoiceProfileRow = typeof voiceProfiles.$inferSelect;
export type HistoryRow = typeof voiceProfileHistory.$inferSelect;

/** need_more: too few posts to learn from (offer paste). x: X failed (offer paste). ai: the model failed. */
export class VoiceError extends Error {
  constructor(msg: string, public code: "need_more" | "x" | "no_x" | "ai" | "bad_input", public extra: Record<string, unknown> = {}) { super(msg); }
}

// Until migrations/0008_voice_dna.sql has run on the app's database, the Voice DNA tables don't exist. Reads then
// behave as "no Voice DNA yet" so pages and draft generation keep working; the log says what to run.
const MISSING_SCHEMA = new Set(["ER_NO_SUCH_TABLE", "ER_BAD_FIELD_ERROR"]);
let warnedMissing = false;
const errCode = (e: unknown) => { const x = e as { code?: unknown; cause?: { code?: unknown } }; return String(x?.cause?.code ?? x?.code ?? ""); };
async function tolerant<T>(read: () => Promise<T>, empty: T): Promise<T> {
  try { return await read(); } catch (e) {
    if (!MISSING_SCHEMA.has(errCode(e))) throw e;
    if (!warnedMissing) { warnedMissing = true; console.error(`Voice DNA tables are missing (${errCode(e)}): run migrations/0008_voice_dna.sql on the database in DATABASE_URL.`); }
    return empty;
  }
}

export async function getProfile(userId: string): Promise<VoiceProfileRow | undefined> {
  return tolerant(async () => (await db.select().from(voiceProfiles).where(eq(voiceProfiles.userId, userId)).limit(1))[0], undefined);
}
export async function getHistory(userId: string, limit = 30): Promise<HistoryRow[]> {
  return tolerant(() => db.select().from(voiceProfileHistory).where(eq(voiceProfileHistory.userId, userId)).orderBy(desc(voiceProfileHistory.createdAt)).limit(limit), []);
}

type Reason = "analysis" | "manual" | "learned" | "revert";
/**
 * Saves a new profile and logs the change (with the profile before it, so it can be reverted). Unless syncSimple is false,
 * the simple voice settings (users.voice_samples: Create page quick settings + draft checks) are updated to match.
 */
export async function saveProfile(userId: string, dna: VoiceDna, reason: Reason, opts: { source?: "x" | "paste"; posts?: number; summary?: string; syncSimple?: boolean } = {}) {
  const prev = await getProfile(userId);
  const saved = opts.syncSimple === false ? null : (await db.select({ v: users.voiceSamples }).from(users).where(eq(users.id, userId)).limit(1))[0]?.v ?? null;
  const now = new Date();
  const summary = (opts.summary || describeChanges(prev?.profile ?? null, dna) || (reason === "analysis" ? "Learned your voice" : "No changes")).slice(0, 1000);
  await db.transaction(async (tx) => {
    const fresh = reason === "analysis" || !prev;
    await tx.insert(voiceProfiles).values({
      userId, profile: dna, source: opts.source ?? prev?.source ?? "x", postsAnalyzed: opts.posts ?? prev?.postsAnalyzed ?? 0,
      analyzedAt: fresh ? now : prev!.analyzedAt, updatedAt: now,
    }).onDuplicateKeyUpdate({
      set: { profile: dna, updatedAt: now, ...(fresh ? { analyzedAt: now, source: opts.source ?? "x", postsAnalyzed: opts.posts ?? 0 } : {}) },
    });
    await tx.insert(voiceProfileHistory).values({ id: randomUUID(), userId, reason, summary, beforeProfile: prev?.profile ?? null, afterProfile: dna, createdAt: now });
    if (opts.syncSimple !== false) {
      const simple = simpleFromDna(dna, readVoice(saved).profile);
      await tx.update(users).set({ voiceSamples: { samples: dna.sample_posts.slice(0, 3), profile: simple } }).where(eq(users.id, userId));
    }
  });
  return dna;
}

/** Restores the profile as it was before a logged change. */
export async function revertChange(userId: string, historyId: string) {
  const h = (await db.select().from(voiceProfileHistory).where(and(eq(voiceProfileHistory.id, historyId), eq(voiceProfileHistory.userId, userId))).limit(1))[0];
  if (!h) throw new VoiceError("Change not found.", "bad_input");
  if (!h.beforeProfile) throw new VoiceError("This was the first analysis: there is nothing before it to go back to.", "bad_input");
  if (h.revertedAt) throw new VoiceError("This change was already reverted.", "bad_input");
  await saveProfile(userId, h.beforeProfile, "revert", { summary: `Reverted: ${h.summary}`.slice(0, 1000) });
  await db.update(voiceProfileHistory).set({ revertedAt: new Date() }).where(eq(voiceProfileHistory.id, h.id));
}

// ---------- analysis ----------

async function extractDna(userId: string, top: string[], rest: string[]): Promise<VoiceDna> {
  const user = analyzeUser(top, rest);
  let feedback = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    await logCall(userId, "ai_voice_analyze");
    // accept: a provider whose answer is not a valid profile counts as failed, so the next provider is tried.
    const raw = await generate(ANALYZE_SYSTEM, user + feedback, { temperature: 0.3, maxTokens: 3000, accept: (t) => !!parseDnaJson(t) }).catch((e) => {
      console.error("voice analysis call failed", e instanceof Error ? e.message : e);
      return "";
    });
    const dna = parseDnaJson(raw);
    if (dna) return { ...dna, sample_posts: realSamples(dna.sample_posts, top) };
    // Invalid JSON: one retry.
    feedback = "\n\nYour previous answer was not valid JSON in the required shape. Return ONLY the JSON object.";
  }
  throw new VoiceError("We couldn't finish learning your voice. Try again in a moment.", "ai");
}

/** Friendly text for an X failure; the flow always falls back to pasting posts. */
export function xMessage(e: unknown) {
  if (e instanceof XError && e.rateLimited) return `${e.message} Or paste a few of your posts instead.`;
  if (e instanceof XError && e.disconnected) return "Your X connection expired. Reconnect X, or paste a few of your posts instead.";
  return "We couldn't reach X right now. You can paste a few of your posts instead.";
}

/** Learns the voice from the user's synced X posts (fetching them first if this is the first time). */
export async function analyzeFromX(userId: string) {
  const acct = (await db.select().from(xAccounts).where(eq(xAccounts.userId, userId)).limit(1))[0];
  if (!acct) throw new VoiceError("Connect X first, or paste a few of your posts.", "no_x");
  let rows = await db.select().from(tweets).where(eq(tweets.userId, userId));
  // Nothing stored yet (the import on connect failed or never ran): import now. Stored posts are never fetched again.
  if (!rows.length && !acct.newestTweetId) {
    try { await syncX(userId); } catch (e) { throw new VoiceError(xMessage(e), "x", { rateLimited: e instanceof XError && e.rateLimited }); }
    rows = await db.select().from(tweets).where(eq(tweets.userId, userId));
  }
  const sel = selectPosts(rows.map((t) => ({ text: t.text, score: engagement(t), createdAt: t.createdAt })));
  if (sel.usable < MIN_X_POSTS) throw new VoiceError("We need a bit more to learn your voice", "need_more", { count: sel.usable });
  const dna = await extractDna(userId, sel.top, sel.rest);
  await saveProfile(userId, dna, "analysis", { source: "x", posts: sel.usable });
  return { profile: dna, posts: sel.usable };
}

/** Learns the voice from posts the user pasted (few X posts, or X unavailable). */
export async function analyzeFromPaste(userId: string, posts: string[]) {
  const clean = posts.map((p) => p.replace(/\r\n?/g, "\n").trim()).filter(voiceEligible).map((p) => p.slice(0, 1500));
  const unique = [...new Set(clean)];
  if (unique.length < MIN_PASTED_POSTS) throw new VoiceError(`Paste at least ${MIN_PASTED_POSTS} posts (you have ${unique.length}).`, "bad_input", { count: unique.length });
  const sel = selectPosts(unique.map((text, i) => ({ text, score: unique.length - i })), { top: 50, rest: 0 });
  const dna = await extractDna(userId, sel.top, []);
  await saveProfile(userId, dna, "analysis", { source: "paste", posts: unique.length });
  return { profile: dna, posts: unique.length };
}

// ---------- comparison ----------

/** The onboarding "before/after": the same post written by a generic AI prompt and with the user's Voice DNA. */
export async function compare(userId: string) {
  const prof = await getProfile(userId);
  if (!prof) throw new VoiceError("Learn your voice first.", "bad_input");
  // The user's best X post (by engagement); paste users get one of their own pasted posts.
  const rows = await db.select().from(tweets).where(eq(tweets.userId, userId));
  const best = rows.filter((t) => voiceEligible(t.text) && stripLinks(t.text).length >= 60).sort((a, b) => engagement(b) - engagement(a))[0];
  const tweet = best ? stripLinks(best.text) : prof.profile.sample_posts[0];
  if (!tweet) throw new VoiceError("No post to compare with.", "bad_input");
  const saved = (await db.select({ v: users.voiceSamples }).from(users).where(eq(users.id, userId)).limit(1))[0]?.v ?? null;
  await logCall(userId, "ai_voice_compare");
  const [generic, voice] = await Promise.all([
    genericPost(tweet),
    voicePost(tweet, prof.profile, saved, () => { void logCall(userId, "ai_voice_compare"); }),
  ]).catch((e) => {
    console.error("voice compare failed", e instanceof Error ? e.message : e);
    throw new VoiceError("We couldn't write the comparison right now. Try again.", "ai");
  });
  return { tweet, tweetId: best?.id ?? null, generic, voice };
}

// ---------- learning from edits ----------

/** Stores what the user changed in a generated post before approving it, then learns if 5 edits are waiting. */
export async function recordEdit(userId: string, e: { draftId?: string; format?: string; generated: string; final: string }) {
  if (!isRealEdit(e.generated, e.final)) return false;
  await db.insert(voiceEdits).values({
    id: randomUUID(), userId, draftId: e.draftId ?? null, format: e.format?.slice(0, 10) ?? null,
    generatedText: e.generated.slice(0, 4000), finalText: e.final.slice(0, 4000), diff: editDiff(e.generated, e.final), createdAt: new Date(),
  });
  return true;
}



/** Every EDITS_PER_LEARNING approved edits: asks the model what the edits say about the voice and updates the profile. */
export async function maybeLearn(userId: string) {
  const prof = await getProfile(userId);
  if (!prof) return null;
  const token = randomUUID();
  // Claim the oldest waiting edits atomically, so two approvals at once never learn from the same edits.
  await db.execute(sql`UPDATE ${voiceEdits} SET ${voiceEdits.claimToken} = ${token}
    WHERE ${voiceEdits.userId} = ${userId} AND ${voiceEdits.learnedAt} IS NULL AND ${voiceEdits.claimToken} IS NULL
    ORDER BY ${voiceEdits.createdAt} LIMIT ${EDITS_PER_LEARNING}`);
  const batch = await db.select().from(voiceEdits).where(and(eq(voiceEdits.claimToken, token), isNull(voiceEdits.learnedAt))).orderBy(asc(voiceEdits.createdAt));
  const release = () => db.update(voiceEdits).set({ claimToken: null }).where(eq(voiceEdits.claimToken, token));
  if (batch.length < EDITS_PER_LEARNING) { await release(); return null; }
  try {
    const user = `CURRENT PROFILE:\n${JSON.stringify(prof.profile, null, 2)}\n\nEDITS:\n${batch.map((e, i) =>
      `--- Edit ${i + 1} (${e.format ?? "post"}) ---\nGENERATED:\n${e.generatedText}\n\nFINAL:\n${e.finalText}\n\nDIFF: ${JSON.stringify(e.diff)}`).join("\n\n")}`;
    let parsed: { dna: VoiceDna; changes: string[] } | null = null;
    for (let attempt = 0; attempt < 2 && !parsed; attempt++) {
      await logCall(userId, "ai_voice_learn");
      const raw = await generate(LEARN_SYSTEM, user, { temperature: 0.2, maxTokens: 3000 }).catch(() => "");
      let data: { profile?: unknown; changes?: unknown } | null = null;
      try { data = JSON.parse(raw); } catch { const m = raw.match(/\{[\s\S]*\}/); try { data = m ? JSON.parse(m[0]) : null; } catch { data = null; } }
      const dna = normalizeDna(data?.profile);
      if (dna) parsed = { dna, changes: Array.isArray(data?.changes) ? data!.changes.filter((c): c is string => typeof c === "string").slice(0, 8) : [] };
    }
    if (!parsed) { await release(); return null; }
    const next: VoiceDna = { ...parsed.dna, sample_posts: prof.profile.sample_posts };
    const changed = describeChanges(prof.profile, next);
    if (changed) await saveProfile(userId, next, "learned", { summary: (parsed.changes.join(" · ") || changed).slice(0, 1000) });
    await db.update(voiceEdits).set({ learnedAt: new Date(), claimToken: null }).where(eq(voiceEdits.claimToken, token));
    return changed ? next : null;
  } catch (e) {
    await release();
    throw e;
  }
}

/** Edits waiting for the next learning run. */
export async function pendingEdits(userId: string) {
  return tolerant(async () => db.$count(voiceEdits, and(eq(voiceEdits.userId, userId), isNull(voiceEdits.learnedAt))), 0);
}
