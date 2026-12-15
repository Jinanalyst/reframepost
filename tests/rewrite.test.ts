import {test} from "node:test";
import assert from "node:assert/strict";
import {rewrite} from "../lib/ai/rewrite.ts";

test("retry only failed formats and never relabel another draft",async t=>{
  const original=process.env;
  process.env={...original,ANTHROPIC_API_KEY:"test-only"};
  delete process.env.ANTHROPIC_BASE_URL;
  t.after(()=>{ process.env=original; });
  const prompts:string[]=[];
  const responses=[
    {story:"We replaced three tabs.",insight:"We replaced three tabs.",list:"- Four tabs."},
    {insight:"Three tabs are gone.",list:"- Four tabs."},
    {versions:[{format:"list",hook:"Changes",body:"- Removed three tabs"}]},
  ];
  t.mock.method(globalThis,"fetch",async (_url:string,init:RequestInit)=>{
    prompts.push(JSON.parse(String(init.body)).system);
    return Response.json({stop_reason:"end_turn",content:[{type:"text",text:JSON.stringify(responses.shift())}]});
  });
  const source="We replaced three tabs.";
  const result=await rewrite(source);
  assert.deepEqual(result.outputs,{story:source,insight:"Three tabs are gone."});
  assert.deepEqual(result.fallback,["list","contrarian","short"]);
  assert.match(result.reasons.list!,/accuracy/);
  assert.equal(result.reasons.insight,undefined);
  assert.equal(result.versions.length,2);
  const requested=(prompt:string)=>JSON.parse(prompt.split("\n")[1]).versions.map((v:{format:string})=>v.format);
  assert.deepEqual(requested(prompts[1]),["insight","list","contrarian","short"]);
  const retry=await rewrite(source,null,1,undefined,"list");
  assert.deepEqual(retry.outputs,{list:"Changes\n\n- Removed three tabs"});
  assert.deepEqual(requested(prompts[2]),["list"]);
  assert.equal(prompts.length,3);
});
