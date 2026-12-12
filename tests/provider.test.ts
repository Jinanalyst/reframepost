import { test } from "node:test";
import assert from "node:assert/strict";
import { generate, aiConfigured } from "../lib/ai/provider.ts";

test("Claude handles demos first and configured backups cover failures", async (t) => {
  const original = process.env;
  process.env = { ...original };
  t.after(() => { process.env = original; });
  for (const key of ["ANTHROPIC_API_KEY", "ANTHROPIC_MODEL", "ANTHROPIC_EFFORT", "ANTHROPIC_BASE_URL", "NVIDIA_API_KEY", "GROQ_API_KEY"]) delete process.env[key];
  assert.equal(aiConfigured(), false);
  await assert.rejects(generate("system", "user"), /No AI provider/);
  process.env.ANTHROPIC_API_KEY = "test-only";
  assert.equal(aiConfigured(), true);
  const calls: string[] = [];
  let truncated = false;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    calls.push(body.model);
    if (String(url).includes("api.anthropic.com")) {
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer test-only");
      assert.equal(body.max_tokens, 1424);
      assert.equal(body.output_config.effort, "low");
      return Response.json({ stop_reason: truncated ? "max_tokens" : "end_turn", content: [{ type: "text", text: "answer" }] });
    }
    return Response.json({ choices: [{ message: { content: "backup" } }] });
  });
  const demo = () => generate("system", "user", { model: "groq-only", maxTokens: 400 });
  assert.equal(await demo(), "answer");
  assert.deepEqual(calls, ["claude-haiku-5-5"]);
  process.env.NVIDIA_API_KEY = "backup";
  truncated = true;
  process.env.ANTHROPIC_MODEL = "override";
  assert.equal(await demo(), "backup");
  delete process.env.ANTHROPIC_API_KEY;
  assert.equal(await demo(), "backup");
  const backup = process.env.NVIDIA_MODEL || "z-ai/glm-5.3-flash";
  assert.deepEqual(calls.slice(1), ["override", backup, backup]);
});
