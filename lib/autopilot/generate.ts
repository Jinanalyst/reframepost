// "Write 30 posts": drafts from the project's brief and status note, through the existing AI chain
// (lib/ai/provider: NVIDIA → Groq → Claude, whichever keys are set). Output is only ever saved as drafts.
import { generate } from "@/lib/ai/provider";
import { emojiCount, findDuplicate, generationMix, hashtags, links, openingLine, KIND_LABELS, type Kind } from "./core.ts";
import { MAX_POST_LEN } from "./config.ts";

type Project = { name: string; brief: string; statusNote: string; audience: string; tone: string; neverSay: string[] };
type GenKind = Exclude<Kind, "import">;

const KIND_RULES: Record<GenKind, string> = {
  build: "Build in public: what the solo developer is building, deciding, fixing or learning this week. Only steps the brief or status note supports.",
  explain: "Useful explanation: teach one mechanic from the brief (launch cost, the price curve, the 85 SOL move to a Raydium pool, locked liquidity, creator share) in plain words.",
  question: "Question: ask the audience one honest question they would want to answer. Short.",
  product: "Product: say plainly what the site does and what works today (devnet practice). Never say mainnet is live.",
};

function system(p: Project) {
  return `You write original posts for the X account of "${p.name}". Return ONLY JSON: {"posts": [{"text": string}]}.

Facts you may use (the ONLY facts; never add others):
${p.brief}

Current status (always true; never contradict it):
${p.statusNote}

Audience: ${p.audience}
Tone: ${p.tone}

Never say: ${p.neverSay.join("; ")}.

Rules for every post:
- Max ${MAX_POST_LEN} characters. Most should be 80 to 220.
- English only. Plain text.
- No hashtags. No links or web addresses (the website is in the bio, never in posts). No @mentions. At most one emoji, usually none.
- Use only facts from the brief and status note. If a post needs a personal story, a date or a number the brief doesn't give, write the blank [FILL IN: what is needed] instead. Never invent users, numbers, results, quotes or events.
- No price talk, no "easy money", no promised earnings, no buy calls, nothing that says or hints that mainnet is live.
- Every post has a different opening line and a different idea. Don't start two posts the same way.`;
}

async function batch(p: Project, kind: GenKind, n: number, avoid: string[]) {
  const user = `Write ${n} posts of this type:\n${KIND_RULES[kind]}\n\nDon't reuse any of these opening lines or ideas:\n${avoid.slice(-80).map((a) => `- ${a}`).join("\n") || "- (none yet)"}`;
  const raw = await generate(system(p), user, { temperature: 0.8, maxTokens: 3000 });
  const json = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)) as { posts?: { text?: string }[] };
  return (json.posts ?? []).map((x) => String(x.text ?? "").trim()).filter(Boolean).map((text) => ({ text, kind }));
}

/** Clean-up the model can't be trusted with: drop hashtags; posts with links or emoji walls are dropped. */
function tidy(text: string) {
  let t = text.replace(/^["“]|["”]$/g, "").trim();
  for (const h of hashtags(t)) t = t.replace(h, "");
  t = t.replace(/[ \t]{2,}/g, " ").replace(/[ \t]+\n/g, "\n").trim();
  if (links(t).length || emojiCount(t) > 2) return null;
  return t;
}

export async function writePosts(p: Project, n: number, existing: { id: string; text: string }[]) {
  const mix = generationMix(n);
  const avoid = existing.map((e) => openingLine(e.text)).filter(Boolean);
  const kinds = (Object.keys(mix) as GenKind[]).filter((k) => mix[k] > 0);
  const results = await Promise.allSettled(kinds.map((k) => batch(p, k, mix[k], avoid)));
  const out: { text: string; kind: GenKind }[] = [];
  let dropped = 0;
  const errors: string[] = [];
  results.forEach((r, i) => {
    if (r.status === "rejected") { errors.push(`${KIND_LABELS[kinds[i]]}: ${r.reason instanceof Error ? r.reason.message : "failed"}`); return; }
    for (const g of r.value.slice(0, mix[kinds[i]])) {
      const text = tidy(g.text);
      if (!text || findDuplicate(text, [...existing, ...out.map((o, j) => ({ id: `new:${j}`, text: o.text }))])) { dropped++; continue; }
      out.push({ text, kind: g.kind });
    }
  });
  if (!out.length && errors.length) throw new Error(`Couldn't write posts. ${errors.join(" ")}`);
  return { posts: out, dropped, errors };
}
