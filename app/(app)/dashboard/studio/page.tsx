import { readVoice } from "@/lib/voice";
import { profileOf, tracking } from "@/lib/growth-db";
import { requirePaidUser } from "@/lib/session";
import Studio from "@/components/studio/Studio";

export const metadata = { title: "Content Studio — Reframe" };
export default async function StudioPage() {
  const u = await requirePaidUser();
  const profile = await profileOf(u.id);
  const business = profile?.profile;
  return <Studio scoreContext={{
    audience: business?.["Target Audience"], painPoints: business?.["Customer Pain Points"],
    cta: business?.["Call to Action"], trackingBase: tracking(""),
  }} website={business?.["Website URL"] ?? null} tz={u.timezone || "UTC"} voice={readVoice(u.voiceSamples).samples.some((s) => s.trim())} />;
}
