import { sql } from "drizzle-orm";
import { db, schema } from "./db";

export const LIMITS = { user: 50 }; // per paid user per day; visitors use /api/demo (lib/demo.ts)
const today = () => new Date().toISOString().slice(0, 10);

export async function getCount(key: string) {
  const r = await db.select().from(schema.usage).where(sql`${schema.usage.key} = ${key} AND ${schema.usage.day} = ${today()}`).limit(1);
  return r[0]?.count ?? 0;
}
/** Atomically reserves one use; returns false when over the limit. */
export async function consume(key: string, limit: number) {
  await db.execute(sql`INSERT INTO \`usage\` (\`key\`, \`day\`, \`count\`) VALUES (${key}, ${today()}, 1) ON DUPLICATE KEY UPDATE \`count\` = \`count\` + 1`);
  const c = await getCount(key);
  return c <= limit;
}
