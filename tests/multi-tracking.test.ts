import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import * as growth from "../lib/growth.ts";

const native = createRequire(import.meta.url);
type Row = { id: string; userId: string; destination: string; title: string };
type Match = (row: Row) => boolean;

test("settings register multiple sites, keep existing IDs on edits and isolate owners", async () => {
  const rows: Row[] = [];
  let userId = "alice";
  const mocks: Record<string, unknown> = {
    "@/lib/growth": growth,
    "@/lib/session": { currentUser: () => ({ id: userId }), hasAccess: () => true },
    "next/cache": { revalidatePath() {} },
    "next/navigation": {},
    "@/lib/growth-db": {
      links: { id: "id", userId: "userId" },
      profileOf: () => ({ profile: { "Website URL": "https://primary.test" } }),
      tracking: (id: string) => "https://reframepost.net/r/" + id,
      savedDestinations: (owner: string) => rows.filter(r => r.userId === owner).map(r => r.destination),
    },
    "drizzle-orm": {
      eq: (key: keyof Row, value: string) => (row: Row) => row[key] === value,
      and: (...checks: Match[]) => (row: Row) => checks.every(check => check(row)),
    },
    "@/lib/db": { db: {
      insert: () => ({ values: (row: Row) => rows.push(row) }),
      select: () => ({ from: () => ({ where: (match: Match) => ({ limit: () => rows.filter(match) }) }) }),
      update: () => ({ set: (values: Partial<Row>) => ({
        where: (match: Match) => rows.filter(match).forEach(row => Object.assign(row, values)),
      }) }),
    } },
  };
  const actions = {} as typeof import("../components/growth/actions.ts");
  const js = ts.transpileModule(readFileSync(new URL("../components/growth/actions.ts", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new Function("exports", "require", js)(actions, (key: string) => mocks[key] ?? native(key));
  const save = (url: string, id = "") => {
    const form = new FormData();
    for (const [key, value] of Object.entries({ id, url, title: "Landing", campaign: "launch" })) form.set(key, value);
    return actions.saveTrackingLink(form);
  };
  const a = await save("https://primary.test/");
  const b = await save("https://second.test/shop?item=2#price");
  assert.ok(a.url && b.url && a.url !== b.url);
  assert.deepEqual(growth.unpackDestination(rows[1].destination), {
    url: "https://second.test/shop?item=2#price", campaign: "launch",
  });
  assert.ok((await actions.makeLink("draft", "https://second.test/new", "promo")).url);
  assert.ok((await actions.makeLink("draft", "https://second.test.evil.test/", "promo")).error);
  assert.equal((await save("https://third.test/", rows[0].id)).url, a.url);
  assert.equal(rows.length, 3);
  for (const row of rows) assert.equal(new URL(row.destination).searchParams.get("utm_content"), row.id);
  for (const bad of ["http://second.test", "https://user@second.test", "javascript:alert(1)", a.url])
    assert.ok((await save(bad)).error);
  userId = "bob";
  assert.ok((await save("https://other.test", rows[0].id)).error);
  assert.equal(new URL(rows[0].destination).hostname, "third.test");
  assert.ok((await actions.makeLink("draft", "https://second.test/new", "promo")).error);
});
