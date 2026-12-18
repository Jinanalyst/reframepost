import * as growth from "../lib/growth.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";

// Execute the actual route handlers with in-memory auth, model and quota doubles.
const requireModule = createRequire(import.meta.url);
function route(name:string, mocks:Record<string,unknown>) {
  mocks={"@/lib/growth":growth,"@/lib/growth-db":{profileOf:async()=>undefined},...mocks};
  const src = readFileSync(new URL("../app/api/"+name+"/route.ts",import.meta.url),"utf8");
  const js = ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const handlers:Record<string,(request:Request)=>Promise<Response>>={};
  new Function("exports","require",js)(handlers,(key:string)=>mocks[key]??requireModule(key));
  return handlers;
}

test("Lifetime AI tools work beyond 50 requests and never consume anonymous allowances",async()=>{
  let account:{plan:string}|null={plan:"lifetime"};
  let attempts=0;
  const exhausted=async()=>{attempts++;return false;};
  const mocks={
    "@/lib/session":{currentUser:async()=>account,hasAccess:(u:typeof account)=>u?.plan==="lifetime"},
    "@/lib/usage":{consume:exhausted,LIMITS:{user:50}},
    "@/lib/ai/provider":{aiConfigured:()=>true,generate:async()=>"{}"},
    "@/lib/ai/rewrite":{rewrite:async()=>({outputs:{story:"Test draft"}})},
    "@/lib/content":{angles:["Direct"],contentScore:()=>({metrics:[]}),parseOptions:()=>[{angle:"Improved"}]},
    "@/lib/voice":{readVoice:()=>({}),rules:""},
    "@/lib/slop":{WRITING_GUIDE:"",slopPrompt:()=>""},
    "@/lib/ai/polish":{polish:async()=>new Map()},
    "@/lib/x":{stripLinks:(s:string)=>s},
    "@/lib/voice-dna/server":{getProfile:async()=>undefined},
    "@/lib/calls":{logCall:async()=>{}},
    "@/lib/demo":{DEMO_COOKIE:"rf_demo",DEMO_MAX_INPUT:500,demoReserve:exhausted,demoRemaining:async()=>0,demoRewrite:async()=>({text:"Test draft"})},
    "@/lib/hook":{HOOK_MAX_INPUT:280,hookReserve:exhausted,hookRemaining:async()=>0,checkHook:async()=>({score:80})},
  };
  const {NextRequest}=requireModule("next/server");
  const request=(variation=0)=>new NextRequest("https://example.org/",{method:"POST",body:JSON.stringify({
    source:"We shipped today.",draft:"We shipped today.",tweet:"We shipped today.",variation
  })});
  const paid=["rewrite","hook-lab"].map(name=>route(name,mocks));
  const publicTools=["demo","hook-check"].map(name=>route(name,mocks));
  for(const handler of publicTools) assert.equal((await (await handler.GET(request())).json()).unlimited,true);
  for(let i=0;i<55;i++) for(const handler of [...paid,...publicTools])
    assert.equal((await handler.POST(request(i))).status,200);
  assert.equal(attempts,0);
  for(const guest of [null,{plan:"free"}]){
    account=guest;
    for(const handler of paid) assert.equal((await handler.POST(request())).status,401);
    for(const handler of publicTools) assert.equal((await handler.POST(request())).status,429);
  }
  assert.equal(attempts,4);
});

test("free drafts allow five successes per UTC day, release failures and isolate accounts",async()=>{
  let file="{}";
  const memory={
    fs:{promises:{readFile:async()=>file,writeFile:async(_:string,value:string)=>{file=value;},mkdir:async()=>{}}},
    "./db":{hasDb:()=>false},"./voice":{},"./ai/provider":{},"./ai/rewrite":{},"./slop":{WRITING_GUIDE:"",slopPrompt:()=>""},
  };
  const code=readFileSync(new URL("../lib/demo.ts",import.meta.url),"utf8");
  const js=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  const demo={} as typeof import("../lib/demo");
  new Function("exports","require",js)(demo,(key:string)=>(memory as Record<string,unknown>)[key]??requireModule(key));
  let ready=false;
  const {NextRequest}=requireModule("next/server");
  const req=()=>new NextRequest("https://example.org/",{method:"POST",body:JSON.stringify({tweet:"A long enough tweet"})});
  const api=route("demo",{
    "@/lib/session":{currentUser:async()=>({id:"member"}),hasAccess:()=>false},
    "@/lib/ai/provider":{aiConfigured:()=>ready},
    "@/lib/x":{stripLinks:(s:string)=>s},
    "@/lib/demo":{...demo,demoRewrite:async()=>({text:"Full post"})},
  });
  assert.equal((await api.POST(req())).status,503);
  ready=true;
  for(let left=4;left>=0;left--){
    const response=await api.POST(req());
    assert.equal(response.status,200);
    assert.equal((await response.json()).remaining,left);
  }
  assert.equal((await api.POST(req())).status,429);
  assert.equal((await (await api.GET(req())).json()).remaining,0);
  assert.equal(await demo.demoRemaining("different","browser","member"),0);
  assert.equal(await demo.demoRemaining("unknown","browser","another"),5);
  assert.equal(await demo.demoRemaining("unknown","browser","member","2099-01-01"),5);
  for(let i=0;i<5;i++) assert.ok(await demo.demoReserve("ip","cookie"));
  assert.equal(await demo.demoReserve("ip","different-cookie"),null);
  assert.equal(await demo.demoReserve("new-ip","cookie"),null);
  assert.equal(await demo.demoRemaining("ip","cookie",undefined,"2099-01-01"),5);
});

test("public endpoints use server-side access and ignore the submitted tier", async()=>{
  let user:{id:string;plan:string}|null=null;
  const seen:string[]=[];
  const record=async (_:string,tier:string)=>{seen.push(tier);return {text:"Draft"};};
  const mocks={
    "@/lib/session":{currentUser:async()=>user,hasAccess:()=>user?.plan==="lifetime"},
    "@/lib/ai/provider":{aiConfigured:(tier:string)=>{seen.push(tier);return true;}},
    "@/lib/x":{stripLinks:(s:string)=>s},
    "@/lib/demo":{DEMO_COOKIE:"rf_demo",DEMO_MAX_INPUT:500,demoReserve:async()=>({remaining:4}),demoRewrite:record},
    "@/lib/hook":{HOOK_MAX_INPUT:280,hookReserve:async()=>true,hookRemaining:async()=>9,checkHook:record},
  };
  const {NextRequest}=requireModule("next/server");
  for(const account of [null,{id:"1",plan:"free"},{id:"2",plan:"lifetime"}]){
    user=account;
    const tier=account?.plan==="lifetime"?"paid":"free";
    for(const name of ["demo","hook-check"]){
      const request=new NextRequest("https://example.org/",{method:"POST",body:JSON.stringify({tweet:"We shipped today.",tier:tier==="paid"?"free":"paid"})});
      assert.equal((await route(name,mocks).POST(request)).status,200);
      assert.deepEqual(seen.splice(0),[tier,tier]);
    }
  }
});
