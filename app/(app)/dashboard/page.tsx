import Reframer from "@/components/Reframer";
import { requirePaidUser } from "@/lib/session";
import { nextSlots, DEFAULT_SLOTS, fmtDay, fmtTime } from "@/lib/slots";

export const metadata = { title: "Reframe — dashboard" };
export default async function Dashboard() {
  const u = await requirePaidUser();
  const tz = u.timezone || "UTC";
  const n = nextSlots(u.slots ?? DEFAULT_SLOTS, tz, 1)[0];
  return (
    <>
      <h1 className="text-4xl">Ready to reframe</h1>
      <p className="mt-2 text-lg text-muted">Paste a tweet that did well and pick a LinkedIn version.</p>
      <Reframer nextSlot={n ? `${fmtDay(n, tz)} ${fmtTime(n, tz)}` : "none set"} />
    </>
  );
}
