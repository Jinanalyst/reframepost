/** Editorial rubrics for LinkedIn drafts, not predictions about reach or conversions. */
export type ScoreCheck = { label: string; passed: boolean; points: number; suggestion: string };
type Score = { value: number; checks: ScoreCheck[] };
export type ScoreContext = { audience?: string; painPoints?: string; cta?: string; trackingBase: string };
const words = (text: string) => text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const stop = new Set("a an and are for from have into is it of on or our the their them then this those to was what which will with you your can how when who use users people business".split(" "));
const meaningful = (text: string) => words(text).filter((w) => w.length >= 3 && !stop.has(w));
const hasOverlap = (left: string, right: string) => {
  const tokens = new Set(meaningful(left));
  return meaningful(right).some((w) => tokens.has(w));
};
const check = (label: string, passed: boolean, points: number, suggestion: string): ScoreCheck =>
  ({ label, passed, points, suggestion });
const total = (checks: ScoreCheck[]): Score => ({
  checks, value: checks.reduce((n, c) => n + (c.passed ? c.points : 0), 0),
});
const actions: RegExp = /^(?:sign up|try|book|download|read|join|start|see|visit|get|reply|request|contact|watch|register|apply|subscribe|send|compare|open|test)\b/i;

export function scoreDraft(text: string, context: ScoreContext) {
  const source = text.trim();
  if (!source) return null;
  const urls = [...source.matchAll(/https?:\/\/[^\s<>"'`]+/gi)].map((m) => m[0].replace(/[.,;!?\])]+$/, ""));
  const clean = source.replace(/https?:\/\/\S+/gi, "").replace(/\r\n?/g, "\n").trim();
  if (!meaningful(clean).length) return null;
  const lines = clean.split("\n").map((l) => l.trim()).filter(Boolean);
  const opening = lines[0];
  const paragraphs = clean.split(/\n\s*\n/);
  const profile = [context.audience, context.painPoints].filter(Boolean).join(" ");
  const relevance = !!profile && hasOverlap(clean, profile);
  const explicitNextSteps = lines.filter((line, i) => i > 0 && actions.test(line));
  const closing = lines.at(-1) ?? "";
  const configured = context.cta?.trim();
  const usesConfiguredCta = !!configured && closing.toLowerCase().includes(configured.toLowerCase());
  const cta = (usesConfiguredCta && explicitNextSteps.length <= 1) ||
    (explicitNextSteps.length === 1 && explicitNextSteps[0] === closing);
  const trackingLinks = new Set(urls.filter((url) => {
    try {
      const parsed = new URL(url);
      const base = new URL(context.trackingBase);
      return parsed.origin === base.origin && /^\/r\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\/?$/i.test(parsed.pathname);
    } catch { return false; }
  }));
  const viral = total([
    check("Focused opening", words(opening).length >= 4 && opening.length <= 160, 30, "Open with one clear idea that fits in the first two lines."),
    check("Audience language", hasOverlap(opening, profile), 25, profile ? "Name the reader or a problem they recognize in the opening." : "Fill in the target audience and customer pain points in Business Profile."),
    check("Concrete takeaway", /\b(?:for example|here(?:'|’)s how|step\s+\d|before and after|try this|checklist)\b|(?:^|\n)\s*(?:[-•]|\d[.)])\s+\S/im.test(clean), 25, "Add an example, a checklist or a step a reader can reuse."),
    check("Easy to scan", paragraphs.length >= 2 && paragraphs.every((p) => p.trim().length <= 380), 20, "Split the draft into shorter paragraphs, with one point per paragraph."),
  ]);
  const conversion = total([
    check("Audience and problem fit", relevance, 30, profile ? "Use language from your audience or their stated problem so readers know the offer is for them." : "Set your audience and pain points in Business Profile first."),
    check("One explicit next step", cta, 40, "End with one action, such as “Book a demo”, or use the call to action from your Business Profile."),
    check("One Reframe tracking link", trackingLinks.size === 1, 30, "Add one Reframe tracking link for this post’s next step. Use Analytics to measure what happens after the click."),
  ]);
  return { viral, conversion };
}
