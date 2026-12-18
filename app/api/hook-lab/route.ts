import {profileOf} from "@/lib/growth-db";
import { z } from "zod";
import { currentUser, hasAccess } from "@/lib/session";
import { aiConfigured, generate } from "@/lib/ai/provider";
import { angles, contentScore, parseOptions } from "@/lib/content";
import { readVoice, rules } from "@/lib/voice";
import { WRITING_GUIDE, slopPrompt } from "@/lib/slop";
import { polish } from "@/lib/ai/polish";

export const maxDuration = 60;
/** The edit pass on "Improved" runs only with this much of the 60 s left (5 s kept in reserve). */
const POLISH_MIN_MS = 8_000;
const input = z.object({source:z.string().trim().min(10).max(4000),draft:z.string().trim().min(10).max(3000)});
const system = "Use business context for audience only. Never add unverified results, testimonials or forced pitches. Edit a LinkedIn draft. Return one JSON object keyed exactly by "+angles.join(", ")+
  '. Every value is {"hook":"single first line under 120 characters","body":"the rest of this complete post"}. '+
  "Use each source number exactly once across each hook and its body combined. Keep the source pronouns and avoid invented personal experiences. Write five distinct openings with tailored bodies. Curiosity opens a gap resolved by the body. Specifics leads with a real number or concrete detail. Personal uses the author's perspective. Question opens with a genuine question. Direct leads with the point. Improved is a separate conservative edit addressing the supplied tips. Keep each version concise, preserve source facts and the draft's intent. Do not repeat the hook in the body. Respect voice preferences; samples are for style only. No performance predictions. "+rules+"\n\n"+WRITING_GUIDE+"\n\n"+slopPrompt();

export async function POST(req:Request) {
  const user=await currentUser();
  if(!user || !hasAccess(user)) return Response.json({error:"Lifetime access required."},{status:401});
  const parsed=input.safeParse(await req.json().catch(()=>null));
  if(!parsed.success) return Response.json({error:"Use a draft of 10–3,000 characters."},{status:400});
  if(!aiConfigured()) return Response.json({error:"Writing service unavailable."},{status:503});
  const started=Date.now();
  const {source,draft}=parsed.data;
  const voice=readVoice(user.voiceSamples);
  const tips=contentScore(source,draft).metrics.filter(m=>m.points<20).map(m=>m.tip);
  try {
    const payload=JSON.stringify({source,draft,voice,tips,business:(await profileOf(user.id))?.profile});
    const raw=await generate(system,payload,{temperature:0.4,maxTokens:4800});
    const options=parseOptions(raw,source,draft,voice.profile);
    if (!options.some(o=>o.angle==="Improved")) {
      const retry = await generate(
        'Return only {"Improved":{"hook":"one short line","body":"remaining paragraphs"}}. Edit the draft for clarity using the tips. Preserve the original pronouns. Keep each figure exactly as often as in the source across hook and body combined. Do not repeat the opening. Follow voice preferences. '+rules,
        payload,{temperature:0.2,maxTokens:1600}
      ).catch(()=>"");
      const edit=parseOptions(retry,source,draft,voice.profile).find(o=>o.angle==="Improved");
      if(edit) options.push(edit);
    }
    // Grammar and leftover slop on the conservative edit only; the other angles are deliberate rewrites.
    const improved=options.find(o=>o.angle==="Improved");
    const left=55_000-(Date.now()-started);
    if(improved?.text && left>=POLISH_MIN_MS) {
      const fixed=(await polish([{id:"improved",text:improved.text}],source,{profile:voice.profile,timeoutMs:Math.min(20_000,left)})).get("improved");
      const hook=fixed?.split("\n")[0].trim();
      if(fixed && hook && hook.length<=180) Object.assign(improved,{hook,text:fixed});
    }
    if(options.length) return Response.json({options});
  } catch { /* Never log the author's text. */ }
  return Response.json({error:"No usable suggestion returned. Your draft is unchanged."},{status:502});
}
