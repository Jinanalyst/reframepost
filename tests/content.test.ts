import {test} from "node:test";
import assert from "node:assert/strict";
import {contentScore,parseOptions,angles} from "../lib/content.ts";
import {analyze} from "../lib/voice.ts";

const source="We cut support from 40 tickets to 12.";
const profile=analyze([]);
test("score is transparent, bounded and rewards a clearer opening",()=>{
  assert.equal(contentScore(source,"").total,0);
  const result=contentScore(source,"We cut support from 40 tickets to 12.\n\nWe simplified login.");
  assert.equal(result.metrics.length,5);
  assert.equal(result.total,result.metrics.reduce((n,m)=>n+m.points,0));
  assert.ok(result.total<=100 && result.total>contentScore(source,"Quick update. "+source).total);
});
test("reject malformed, unsafe, overlong or repeated suggestions",()=>{
  const item={hook:"We cut support from 40 tickets to 12.",body:""};
  const input={Curiosity:item,Specifics:item,Question:{hook:"What changed?",body:"We cut support to 5."},Personal:{hook:"I quit my job.",body:source},Direct:{hook:"x".repeat(200),body:source},Improved:{hook:"Thrilled to share!",body:source}};
  assert.deepEqual(parseOptions(JSON.stringify(input),source,"other",profile).map(o=>o.angle),["Curiosity"]);
  assert.deepEqual(parseOptions("invalid",source,"other",profile),[]);
  assert.deepEqual(parseOptions(JSON.stringify(input),source,source,profile),[]);
});
test("preserve complete bodies and keep edit separate from the five hooks",()=>{
  const input=Object.fromEntries(angles.map(angle=>[angle,{hook:angle+" opening",body:source}]));
  const options=parseOptions(JSON.stringify(input),source,source,profile);
  assert.equal(options.length,6);
  assert.equal(options[5].text,"Improved opening\n\n"+source);
});
