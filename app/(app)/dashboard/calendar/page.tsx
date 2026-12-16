import { requirePaidUser } from "@/lib/session";
import { linkedinStatus } from "@/lib/linkedin";
import { utcToLocal } from "@/lib/publish";
import Calendar from "@/components/calendar/Calendar";

export const metadata = { title: "Calendar — Reframe" };
export default async function CalendarPage() {
  const u = await requirePaidUser();
  const tz = u.timezone || "UTC";
  const li = await linkedinStatus(u.id);
  return (
    <Calendar
      tz={tz}
      today={utcToLocal(new Date(), tz).slice(0, 10)}
      linkedin={{
        connected: li.connected && !li.expired, name: li.name,
        expiresLocal: li.expiresAt ? utcToLocal(li.expiresAt, tz) : null,
        expired: li.connected && li.expired,
      }}
    />
  );
}
