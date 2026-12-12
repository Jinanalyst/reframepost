import { test } from "node:test";
import assert from "node:assert/strict";
import { generate, aiConfigured } from "../lib/ai/provider.ts";

test("Claude handles paid requests first and configured backups cover failures", async (t) => {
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

test("free tools only use Groq and NVIDIA, including invalid output and missing keys", async t=>{
  const original=process.env;
  process.env={...original,ANTHROPIC_API_KEY:"paid-test",GROQ_API_KEY:"free-test",NVIDIA_API_KEY:"backup-test",GROQ_MODEL:"hook-test",NVIDIA_MODEL:"nvidia-test"};
  t.after(()=>{process.env=original;});
  const calls:string[]=[];
  let invalid=false;
  let fail=false;
  t.mock.method(globalThis,"fetch",async (url:string,init:RequestInit)=>{
    const body=JSON.parse(String(init.body));
    calls.push(body.model);
    if(fail) return Response.json({error:"offline"},{status:503});
    const content=invalid && body.model==="hook-test"?"bad":"ok";
    return Response.json({choices:[{message:{content}}]});
  });
  assert.equal(await generate("s","u",{tier:"free",model:"llama-3.1-8b-instant"}),"ok");
  assert.deepEqual(calls.splice(0),["llama-3.1-8b-instant"]);
  invalid=true;
  assert.equal(await generate("s","u",{tier:"free",accept:s=>s==="ok"}),"ok");
  assert.deepEqual(calls.splice(0),["hook-test","nvidia-test"]);
  fail=true;
  await assert.rejects(generate("s","u",{tier:"free"}));
  assert.deepEqual(calls.splice(0),["hook-test","nvidia-test"]);
  delete process.env.GROQ_API_KEY;
  fail=false;
  assert.equal(await generate("s","u",{tier:"free"}),"ok");
  assert.deepEqual(calls.splice(0),["nvidia-test"]);
  delete process.env.NVIDIA_API_KEY;
  assert.equal(aiConfigured("free"),false);
  assert.equal(aiConfigured("paid"),true);
  await assert.rejects(generate("s","u",{tier:"free"}),/No AI provider/);
  assert.deepEqual(calls,[]);
});
