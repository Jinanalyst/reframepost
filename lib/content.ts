import { guard, review, type Profile } from "./voice.ts";

export const angles = ["Curiosity","Specifics","Personal","Question","Direct","Improved"] as const;
export type Option = { angle: typeof angles[number]; hook: string; text: string };

export function contentScore(source: string, draft: string) {
  const text = draft.trim();
  const lines = text.split(/\n+/).map(s=>s.trim()).filter(Boolean);
  const first = lines[0] ?? "";
  const checks = review(source,text);
  const detail = /\d|\b(?:shipped|built|launched|removed|cut|fixed|wrote|sold|paid|customer|users?|hours?|days?)\b|출시|고객|만들|수정|줄였|개발/i;
  const filler = /^(?:i(?:'|’)m (?:excited|thrilled)|here(?:'|’)s|just wanted|quick update|today i want|안녕하세요|오늘은 )/i;
  const words = text.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
  const unique = new Set(words);
  const longest = lines.reduce((n,s)=>Math.max(n,s.length),0);
  const rows: [string,number,string][] = [
    ["Opening", (first.length>=8 && first.length<=120 ? 10:0) + (!filler.test(first) && /[\p{L}]/u.test(first) ? 5:0) + (detail.test(first)||/[?？]/.test(first)?5:0),
      "Lead with the action, a concrete result or a question. Keep line one between 8 and 120 characters."],
    ["Specificity", (detail.test(text)?10:0) + (words.length>=6 && !checks.added.length && !checks.missing.length ? 10:0),
      "Use an action or detail from the source. Check that all figures still match."],
    ["Readability", (longest<=180?10:0) + (text.length<=150 || lines.length>1?5:0) + (text.length<=3000 && !/[!?！？]{2,}/.test(text)?5:0),
      "Break long lines into short paragraphs and trim repeated punctuation."],
    ["Original wording", (unique.size>=5 && unique.size/words.length>=0.55?10:0) + (!checks.flags.length?10:0),
      "Trim repetition and review the phrases flagged by Anti-Slop Guard."],
    ["Reader context", (lines.length>1 && lines.at(-1)!==first?10:0) + (/\b(?:because|so|instead|when|if|but|after|before|by|why|how|from|to)\b|때문|그래서|대신|이후|전에|덕분|이유/i.test(text)?10:0),
      "Follow the opening with a specific reason, contrast or consequence when the source supports it."],
  ];
  const metrics = rows.map(([label,points,tip])=>({label,points:words.length>=3?points:0,tip}));
  return {metrics,total:metrics.reduce((sum,m)=>sum+m.points,0)};
}

// Each opening travels with its own body. Only accept distinct, checked whole posts.
export function parseOptions(raw:string,source:string,draft:string,profile:Profile):Option[] {
  const json=raw.match(/\{[\s\S]*\}/)?.[0];
  if(!json) return [];
  let data;
  try {data=JSON.parse(json);} catch {return [];}
  const seen=new Set<string>();
  const options:Option[]=[];
  for(const angle of angles) {
    const item=data?.[angle];
    if(typeof item?.hook!=="string" || typeof item.body!=="string") continue;
    const hook=item.hook.trim(), body=item.body.trim();
    const key=hook.toLowerCase().replace(/\s+/g," ");
    const text=[hook,body].filter(Boolean).join("\n\n");
    if(!hook || hook.length>180 || hook.includes("\n") || text.length>3000 || text===draft.trim()) continue;
    if(angle!=="Improved" && seen.has(key)) continue;
    if(!guard(source,text,profile)) continue;
    seen.add(key);
    options.push({angle,hook,text});
  }
  return options;
}
