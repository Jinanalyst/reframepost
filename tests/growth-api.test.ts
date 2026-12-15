import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createHash, randomUUID } from "node:crypto";
import ts from "typescript";
import * as growth from "../lib/growth.ts";
const native = createRequire(import.meta.url);
const digest = (...args: string[]) =>
  createHash("sha256").update(JSON.stringify(args)).digest("hex");
const link = randomUUID(),
  owner = "owner";
const stored = new Map<
  string,
  { visitor: string; userId: string; kind: string }
>();
const mocks: Record<string, unknown> = {
  "@/lib/growth": growth,
  "@/lib/growth-db": { links: { id: "id" }, facts: {}, token: digest, digest },
  "drizzle-orm": { eq: (_: unknown, id: string) => id },
  "@/lib/db": {
    db: {
      select: () => ({
        from: () => ({
          where: (id: string) => ({
            limit: () =>
              id === link
                ? [{ id, userId: owner, destination: "https://example.org/" }]
                : [],
          }),
        }),
      }),
      insert: () => ({
        values: (row: {
          id: string;
          userId: string;
          visitor: string;
          kind: string;
        }) => {
          stored.set(row.id, row);
          return { onDuplicateKeyUpdate: () => null };
        },
      }),
    },
  },
};
function route(path: string) {
  const handlers: Record<
    string,
    (req: Request, ctx: unknown) => Promise<Response>
  > = {};
  const code = readFileSync(
    new URL("../app/" + path + "/route.ts", import.meta.url),
    "utf8",
  );
  const js = ts.transpileModule(code, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  new Function("exports", "require", js)(
    handlers,
    (key: string) => mocks[key] ?? native(key),
  );
  return handlers;
}
test("server events are scoped to a link token, reject extra fields and generate stable retry keys", async () => {
  const { POST } = route("api/growth/events");
  const body = {
    link,
    eventId: randomUUID(),
    visitorId: randomUUID(),
    event: "Signup",
  };
  const send = (token: string, extra = {}) =>
    POST(
      new Request("https://example.org", {
        method: "POST",
        body: JSON.stringify({ ...body, ...extra }),
        headers: { Authorization: "Bearer " + token },
      }),
      {},
    );
  assert.equal((await send(digest(randomUUID()))).status, 401);
  assert.equal((await send(digest(link), { userId: "another" })).status, 400);
  assert.equal((await send(digest(link), { event: "Click" })).status, 400);
  assert.equal(stored.size, 0);
  assert.equal((await send(digest(link))).status, 204);
  assert.equal((await send(digest(link))).status, 204);
  assert.equal(stored.size, 1);
  const row = [...stored.values()][0];
  assert.equal(row.userId, owner);
  assert.notEqual(row.visitor, body.visitorId);
});
test("preview and HEAD requests redirect without clicks", async () => {
  const { GET } = route("r/[id]");
  const visit = (ua: string, method = "GET", purpose = "") =>
    GET(
      new Request("https://example.org", {
        method,
        headers: { "User-Agent": ua, purpose },
      }),
      { params: Promise.resolve({ id: link }) },
    );
  const before = stored.size;
  assert.equal((await visit("LinkedInBot")).status, 302);
  await visit("Mozilla", "HEAD");
  await visit("Mozilla", "GET", "prefetch");
  assert.equal(stored.size, before);
  assert.equal(
    (await visit("Mozilla")).headers.get("location"),
    "https://example.org/",
  );
  assert.equal(stored.size, before + 1);
});
