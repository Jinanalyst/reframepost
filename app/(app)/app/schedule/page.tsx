import Link from "next/link";
import { requirePaidUser } from "@/lib/session";
import { linkedinStatus, isImageFailure } from "@/lib/linkedin";
import { listForUser, postText, utcToLocal } from "@/lib/publish";
import { DEFAULT_SLOTS, fmtDay, fmtTime, slotSummary } from "@/lib/slots";
import { imageCounts } from "@/lib/images";
import { readVoice } from "@/lib/voice";
import { profileOf, tracking, savedDestinations } from "@/lib/growth-db";
import Studio from "@/components/studio/Studio";
import Calendar from "@/components/calendar/Calendar";
import SlotEditor from "@/components/schedule/SlotEditor";
import PublishedList from "@/components/schedule/PublishedList";
import Toast from "@/components/Toast";

export const metadata = { title: "Schedule — Reframe" };

const TABS = [["drafts", "Drafts"], ["calendar", "Calendar"], ["published", "Published"]] as const;
type Tab = (typeof TABS)[number][0];

export default async function Schedule({ searchParams }: { searchParams: Promise<{ tab?: string; day?: string }> }) {
  const u = await requirePaidUser();
  const sp = await searchParams;
  const tab: Tab = TABS.some(([k]) => k === sp.tab) ? (sp.tab as Tab) : "drafts";
  const tz = u.timezone || "UTC";

  return (
    <>
      <h1 className="text-[34px] leading-tight">Schedule</h1>
      <nav aria-label="Schedule" className="mt-5 flex gap-1 border-b border-line">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/app/schedule?tab=${k}`} aria-current={tab === k ? "page" : undefined}
            className="-mb-px inline-flex h-11 items-center border-b-2 border-transparent px-4 text-sm font-semibold text-muted hover:text-ink aria-[current=page]:border-ink aria-[current=page]:text-ink">{l}</Link>
        ))}
      </nav>
      <div className="mt-6">
        {tab === "drafts" && <DraftsTab userId={u.id} tz={tz} voiceSamples={u.voiceSamples} />}
        {tab === "calendar" && <CalendarTab userId={u.id} tz={tz} slots={u.slots ?? DEFAULT_SLOTS} day={/^\d{4}-\d{2}-\d{2}$/.test(sp.day ?? "") ? sp.day : undefined} />}
        {tab === "published" && <PublishedTab userId={u.id} tz={tz} />}
      </div>
      <Toast />
    </>
  );
}

async function DraftsTab({ userId, tz, voiceSamples }: { userId: string; tz: string; voiceSamples: Parameters<typeof readVoice>[0] }) {
  const business = (await profileOf(userId))?.profile;
  return <Studio destinations={await savedDestinations(userId)} scoreContext={{
    audience: business?.["Target Audience"], painPoints: business?.["Customer Pain Points"],
    cta: business?.["Call to Action"], trackingBase: tracking(""),
  }} website={business?.["Website URL"] ?? null} tz={tz} voice={readVoice(voiceSamples).samples.some((s) => s.trim())} />;
}

async function CalendarTab({ userId, tz, slots, day }: { userId: string; tz: string; slots: { days: number[]; time: string }; day?: string }) {
  const li = await linkedinStatus(userId);
  return (
    <Calendar
      tz={tz}
      today={utcToLocal(new Date(), tz).slice(0, 10)}
      initialDay={day}
      actions={<SlotEditor slots={slots} tz={tz} summary={slotSummary(slots, tz)} />}
      linkedin={{
        connected: li.connected && !li.expired, name: li.name,
        expiresLocal: li.expiresAt ? utcToLocal(li.expiresAt, tz) : null,
        expired: li.connected && li.expired,
      }}
    />
  );
}

async function PublishedTab({ userId, tz }: { userId: string; tz: string }) {
  const done = await listForUser(userId, ["posted", "failed"]);
  const rows = done.reverse().slice(0, 50);
  const imgs = await imageCounts(rows.map((r) => r.draft.id));
  const when = (d: Date) => `${fmtDay(d, tz)} ${fmtTime(d, tz)}`;
  return (
    <>
      <p className="text-muted">Posts that went out, and ones that failed. Times are in {tz}.</p>
      <PublishedList items={rows.map(({ post, draft }) => ({
        id: post.id, text: postText(draft), status: post.status, error: post.lastError, attempts: post.attempts,
        images: imgs.get(draft.id) ?? 0, imageFailed: post.status === "failed" && isImageFailure(post.lastError),
        when: post.postedAt ? when(post.postedAt) : when(post.scheduledAt),
        url: post.postUrl ?? (post.linkedinPostUrn ? `https://www.linkedin.com/feed/update/${post.linkedinPostUrn}` : ""),
      }))} />
    </>
  );
}
