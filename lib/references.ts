// Reference library, server side: Voyage embeddings, the reference_posts table, retrieval for the writer.
// Everything here is optional. With no VOYAGE_API_KEY, no table (migration 0009 not run) or no approved rows,
// retrieval returns [] and generation works exactly as before.
import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { generate } from "@/lib/ai/provider";
import { BRIEF_SYSTEM, parseBrief } from "@/lib/ai/brief-core";
import { blockHits } from "@/lib/slop";
import { fromBlob, parseShape, pickReferences, SHAPE_SYSTEM, toBlob, type ReferenceRow } from "./references-core";

const { referencePosts } = schema;
export type ReferencePostRow = typeof referencePosts.$inferSelect;

const VOYAGE_URL = "https://api.voyageai.com/v1/embeddings";
export const embedModel = () => process.env.VOYAGE_MODEL || "voyage-4-lite";
export const embeddingsConfigured = () => !!process.env.VOYAGE_API_KEY;

/** One embedding, or null when there is no key or the call fails. Never throws. */
export async function embed(text: string, inputType: "query" | "document", timeoutMs = 4000): Promise<number[] | null> {
  const key = process.env.VOYAGE_API_KEY;
  if (!key || !text.trim()) return null;
  try {
    const res = await fetch(VOYAGE_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ input: [text.slice(0, 4000)], model: embedModel(), input_type: inputType }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) { console.error(`Voyage embeddings failed: HTTP ${res.status}`); return null; }
    const data = (await res.json()) as { data?: { embedding?: number[] }[] };
    const v = data.data?.[0]?.embedding;
    return Array.isArray(v) && v.length ? v : null;
  } catch (e) {
    console.error("Voyage embeddings failed:", (e as Error).message);
    return null;
  }
}

// Same pattern as lib/voice-dna/server.ts: until the migration has run, reads behave as "no references".
const MISSING_SCHEMA = new Set(["ER_NO_SUCH_TABLE", "ER_BAD_FIELD_ERROR"]);
let warnedMissing = false;
const errCode = (e: unknown) => { const x = e as { code?: unknown; cause?: { code?: unknown } }; return String(x?.cause?.code ?? x?.code ?? ""); };
export const isMissingTable = (e: unknown) => MISSING_SCHEMA.has(errCode(e));
async function tolerant<T>(read: () => Promise<T>, empty: T): Promise<T> {
  try { return await read(); } catch (e) {
    if (!isMissingTable(e)) throw e;
    if (!warnedMissing) { warnedMissing = true; console.error(`reference_posts table is missing (${errCode(e)}): run migrations/0009_reference_posts.sql.`); }
    return empty;
  }
}

// Approved rows change rarely: keep them in memory for a few minutes instead of reading the table on every generation.
const CACHE_MS = 5 * 60_000;
let cache: { at: number; model: string; rows: ReferenceRow[] } | null = null;
export const clearReferenceCache = () => { cache = null; };

async function approvedRows(): Promise<ReferenceRow[]> {
  const model = embedModel();
  if (cache && cache.model === model && Date.now() - cache.at < CACHE_MS) return cache.rows;
  const rows = await tolerant(() => db.select().from(referencePosts).where(eq(referencePosts.status, "approved")).limit(2000), [] as ReferencePostRow[]);
  const out = rows
    .filter((r) => r.shape && r.embedding && r.embedModel === model)
    .map((r) => ({ id: r.id, origin: (r.origin === "own" ? "own" : "curated") as ReferenceRow["origin"], kind: r.kind, message: r.message, shape: r.shape!, embedding: fromBlob(r.embedding) }));
  cache = { at: Date.now(), model, rows: out };
  return out;
}

/** Raw text of the given references, for the copy check only. Never sent to a model. */
export async function referenceTexts(ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await tolerant(() => db.select({ id: referencePosts.id, rawText: referencePosts.rawText }).from(referencePosts).where(eq(referencePosts.status, "approved")).limit(2000), [] as { id: string; rawText: string }[]);
  return rows.filter((r) => ids.includes(r.id)).map((r) => r.rawText);
}

/**
 * Up to 3 references whose message is close to this one. [] when anything is missing or fails: the caller then writes
 * without references. Never throws.
 */
export async function findReferences(message: string): Promise<ReferenceRow[]> {
  if (!embeddingsConfigured()) return [];
  try {
    const rows = await approvedRows();
    if (!rows.length) return [];
    const q = await embed(message, "query");
    return q ? pickReferences(q, rows) : [];
  } catch (e) {
    console.error("Reference lookup failed:", (e as Error).message);
    return [];
  }
}

export class ReferenceError extends Error {}

/**
 * Adds a post to the library as "pending": rejects slop, extracts its message and shape card, embeds the message.
 * The admin then approves or rejects it.
 */
export async function addReference(input: { text: string; url?: string; origin?: "curated" | "own"; ownerUserId?: string | null }) {
  const text = input.text.replace(/\r\n?/g, "\n").trim();
  if (text.length < 80) throw new ReferenceError("The post is too short to learn a structure from (80 characters at least).");
  if (text.length > 6000) throw new ReferenceError("The post is too long (6,000 characters at most).");
  const slop = blockHits(text);
  if (slop.length) throw new ReferenceError(`This post has AI-slop phrases, so it would teach the writer bad habits: ${slop.slice(0, 4).join(", ")}.`);
  const [briefRaw, shapeRaw] = await Promise.all([
    generate(BRIEF_SYSTEM, JSON.stringify({ source: text, context: {} }), { temperature: 0.2, maxTokens: 900, effort: "low" }),
    generate(SHAPE_SYSTEM, JSON.stringify({ post: text }), { temperature: 0.2, maxTokens: 500, effort: "low" }),
  ]);
  const brief = parseBrief(briefRaw, text);
  const shape = parseShape(shapeRaw, text);
  if (!brief || !shape) throw new ReferenceError("Couldn't read this post's message and structure. Try again.");
  const vector = await embed(brief.message, "document", 8000);
  const now = new Date();
  const id = randomUUID();
  await db.insert(referencePosts).values({
    id, ownerUserId: input.ownerUserId ?? null, origin: input.origin ?? "curated", platform: "linkedin",
    message: brief.message.slice(0, 500), kind: brief.kind, shape, embedding: vector ? toBlob(vector) : null, embedModel: vector ? embedModel() : null,
    sourceUrl: input.url?.trim().slice(0, 500) || null, rawText: text, status: "pending", createdAt: now, updatedAt: now,
  });
  return { id, embedded: !!vector };
}

export async function setReferenceStatus(id: string, status: "approved" | "rejected" | "pending") {
  await db.update(referencePosts).set({ status, updatedAt: new Date() }).where(eq(referencePosts.id, id));
  clearReferenceCache();
}

export async function deleteReference(id: string) {
  await db.delete(referencePosts).where(eq(referencePosts.id, id));
  clearReferenceCache();
}

/** Embeds rows that have no vector for the current model (added before the key was set, or after a model change). */
export async function reembedMissing(limit = 50): Promise<number> {
  if (!embeddingsConfigured()) return 0;
  const model = embedModel();
  const rows = (await db.select({ id: referencePosts.id, message: referencePosts.message, embedModel: referencePosts.embedModel }).from(referencePosts).limit(2000))
    .filter((r) => r.embedModel !== model && r.message).slice(0, limit);
  let done = 0;
  for (const r of rows) {
    const v = await embed(r.message, "document", 8000);
    if (!v) break;
    await db.update(referencePosts).set({ embedding: toBlob(v), embedModel: model, updatedAt: new Date() }).where(eq(referencePosts.id, r.id));
    done++;
  }
  clearReferenceCache();
  return done;
}

/** For the admin screen. Throws the missing-table error so the page can say which migration to run. */
export async function listReferences(limit = 200): Promise<ReferencePostRow[]> {
  return db.select().from(referencePosts).orderBy(desc(referencePosts.createdAt)).limit(limit);
}
