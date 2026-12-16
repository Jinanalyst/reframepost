import { test } from "node:test";
import assert from "node:assert/strict";
import { compare, display } from "../lib/analytics/evidence.ts";
import { buildReport, type Row } from "../lib/analytics/core.ts";
const now=Date.now(), at=new Date(now-100);
const row=(kind:string,amount=1,value:number|null=null,linkId="a"):Row=>({id:crypto.randomUUID(),linkId,at,kind,amount,value,visitor:null});
function report(rows:Row[]){
  return buildReport({now,rows,days:7,posts:[],profile:null,dayOf:d=>d.toISOString().slice(0,10),
    links:["a","b"].map(id=>({id,created:at,destination:"https://test.com?utm_source=x",title:id,draftId:null}))}).content;
}
test("evidence isolates links and counts leads, clicks, purchases and cents",()=>{
 const [a,b]=report([row("Impressions",2000),row("Click",20),row("Contact Inquiry"),row("Demo Request"),row("Purchase",1,2000),row("Impressions",1000,null,"b"),row("Click",30,null,"b"),row("Purchase",1,1500,"b")]);
 assert.deepEqual(compare(a,b).map(r=>r.change),[-1000,2,null,.5,500]);
 assert.equal(compare(a,b)[2].x,1);
 assert.equal(display(4,500,true),"+$5");
 assert.throws(()=>compare(a,a));
});
test("missing price, no impressions and zero impressions never produce false lifts",()=>{
 const [a,b]=report([row("Purchase",1,500),row("Purchase"),row("Impressions",0)]);
 assert.equal(a.revenue,null);
 assert.ok(compare(a,b).every(r=>r.change===null));
});
