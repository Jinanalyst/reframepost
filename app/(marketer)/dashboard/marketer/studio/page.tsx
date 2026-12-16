import { redirect } from "next/navigation";
import Demo from "@/components/Demo";
import Studio from "@/components/marketer/Studio";
import { requireAccount, hasAccess } from "@/lib/session";
import { linkedinStatus } from "@/lib/linkedin";
import { nextFreeSlot, utcToLocal } from "@/lib/publish";
import { DEFAULT_SLOTS, fmtDay, fmtTime } from "@/lib/slots";
import { profileReady } from "@/lib/marketer/core";
import { getProfile, listContent, profileFacts, weekStrip } from "@/lib/marketer/server";

export const metadata = { title: "Content Studio — AI Marketer" };

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const u = await requireAccount();
  if (!hasAccess(u)) return <main className="p-6"><h1 className="text-3xl font-semibold">Studio</h1><Demo /></main>;
  const tz = u.timezone || "UTC";
  const profile = await getProfile(u.id);
  if (!profileReady(profile)) redirect("/dashboard/marketer/profile");
  const [content, week, li, slot] = await Promise.all([listContent(u.id), weekStrip(u.id, tz, u.slots), linkedinStatus(u.id), nextFreeSlot(u.id, u.slots, tz)]);
  const slots = u.slots ?? DEFAULT_SLOTS;
  const [h, m] = slots.time.split(":").map(Number);
  const slotTime = new Date(Date.UTC(2000, 0, 1, h, m)).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
  return (
    <Studio
      selected={(await searchParams).id ?? null}
      tz={tz}
      slotTime={slotTime}
      week={week}
      nextSlot={slot ? { label: `${fmtDay(slot, tz)}, ${fmtTime(slot, tz)}`, local: utcToLocal(slot, tz) } : null}
      linkedin={li.connected && !li.expired ? { name: li.name } : null}
      facts={profileFacts(profile)}
      items={content.map(({ c, post, taskTitle }) => ({
        id: c.id, kind: c.kind, channel: c.channel, title: c.title, text: c.text, status: c.status, source: c.source, sourceNote: c.sourceNote,
        taskTitle, updatedAt: c.updatedAt.toISOString(),
        post: post?.status ? { status: post.status, scheduledAt: post.scheduledAt!.toISOString(), urn: post.urn, error: post.error } : null,
      }))}
    />
  );
}
