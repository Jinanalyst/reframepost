import { readVoice } from "@/lib/voice";
import { profileOf, tracking } from "@/lib/growth-db";
import { requirePaidUser } from "@/lib/session";
import { DEFAULT_SLOTS } from "@/lib/slots";
import Studio from "@/components/studio/Studio";

export const metadata = { title: "Content Studio — Reframe" };
const ampm = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
export default async function StudioPage() {
  const u = await requirePaidUser();
  const profile = await profileOf(u.id);
  const business = profile?.profile;
  return <Studio scoreContext={{
    audience: business?.["Target Audience"], painPoints: business?.["Customer Pain Points"],
    cta: business?.["Call to Action"], trackingBase: tracking(""),
  }} website={business?.["Website URL"] ?? null} tz={u.timezone || "UTC"} slotTime={ampm((u.slots ?? DEFAULT_SLOTS).time)} voice={readVoice(u.voiceSamples).samples.some((s) => s.trim())} />;
}
