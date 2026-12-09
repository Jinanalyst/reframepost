import { defineConfig } from "drizzle-kit";
export default defineConfig({
  dialect: "mysql",
  schema: "./lib/db/schema.ts",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
