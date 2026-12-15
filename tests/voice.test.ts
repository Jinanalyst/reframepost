import {test} from "node:test";
import assert from "node:assert/strict";
import {review,guard,readVoice,analyze,removed,suggestStyle} from "../lib/voice.ts";

test("voice supports earlier sample arrays and explicit preferences",()=>{
  const legacy=readVoice(["I learned this yesterday."]);
  assert.equal(legacy.profile.tone,"reflective");
  assert.equal(legacy.profile.noQuestions,true);
  const saved={...legacy,profile:{...legacy.profile,noQuestions:false,notes:"technical terms"}};
  assert.deepEqual(readVoice(saved),saved);
  assert.equal(analyze(["Who else? 🚀"]).noEmoji,false);
});
test("numbers include signs, currency, percentages, and duplicates",()=>{
  assert.ok(guard("3 clients and $147 MRR.","$147 MRR.\n3 clients."));
  for(const draft of ["3 clients.","3 clients $147%","3 clients $148","3 clients $147 $147","3 clients -$147"])
    assert.equal(guard("3 clients $147",draft),false,draft);
  assert.deepEqual(review("3 clients","three clients").missing,[]);
  assert.equal(guard("지난달 매출 3만원","지난달 매출 3억원"),false);
});
test("reject hype, new quotes, emoji and engagement bait",()=>{
  for(const draft of ["Thrilled to share my milestone.","Agree or disagree?",'A user said "nice".',"🚀 launch","댓글로 알려주세요.", "What do you think?"])
    assert.equal(guard("Launched today.",draft),false,draft);
});
test("only suggest preferences reflected by an actual removal",()=>{
  assert.deepEqual(removed("Hello 🚀 #launch. Thoughts?","Hello."),["noQuestions","noEmoji","noTags"]);
  assert.deepEqual(removed("Hello?","Hello again?"),[]);
  assert.deepEqual(removed("Hello?",""),[]);
});

test("guard catches new experience patterns and enforces explicit style",()=>{
  assert.equal(guard("Launched today.","I quit my job. Launched today."),false);
  assert.equal(guard("Launch 🚀","Launch 🚀",analyze(["Plain text"])),false);
});

test("analyzing new samples keeps both checked and unchecked preferences",()=>{
  const profile={...analyze([]), noEmoji:true, noQuestions:true, noTags:false, notes:"Keep it plain"};
  const next=suggestStyle(profile,["I learned this 🚀. What next?"]);
  assert.deepEqual(next,{...profile,tone:"reflective",length:"short"});
});

import { styleExample } from "../lib/voice-example.ts";
test("the example responds to each tone, length and exclusion",()=>{
  const base=analyze([]);
  const examples=new Set<string>();
  for(const tone of ["direct","reflective","conversational"] as const){
    for(const length of ["short","mixed","long"] as const){
      const p={...base,tone,length};
      const full=styleExample(p);
      examples.add(full);
      for(const key of ["noEmoji","noTags","noQuestions"] as const){
        assert.deepEqual(removed(full,styleExample({...p,[key]:true})),[key]);
      }
    }
  }
  assert.equal(examples.size,9);
});
