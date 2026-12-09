import { requirePaidUser } from "@/lib/session";
import { DEFAULT_SLOTS, fmtDay, fmtTime, slotSummary } from "@/lib/slots";
import { listForUser, postText, utcToLocal } from "@/lib/publish";
import QueueList from "@/components/QueueList";

export const metadata = { title: "Queue — Reframe" };
export default async function QueuePage() {
  const u = await requirePaidUser();
  const tz = u.timezone || "UTC";
  const slots = u.slots ?? DEFAULT_SLOTS;
  const [upcoming, done] = await Promise.all([listForUser(u.id, ["pending", "processing"]), listForUser(u.id, ["posted", "failed"])]);
  const when = (d: Date) => `${fmtDay(d, tz)} ${fmtTime(d, tz)}`;
  return (
    <QueueList
      summary={slotSummary(slots, tz)} slots={slots} tz={tz}
      items={upcoming.map(({ post, draft }) => ({
        id: post.id, text: postText(draft), status: post.status, day: fmtDay(post.scheduledAt, tz), time: fmtTime(post.scheduledAt, tz),
        local: utcToLocal(post.scheduledAt, tz), retrying: post.attempts > 0 ? `Retry ${post.attempts}/3: ${post.lastError ?? ""}` : null,
      }))}
      recent={done.reverse().slice(0, 20).map(({ post, draft }) => ({
        id: post.id, text: postText(draft), status: post.status, error: post.lastError, attempts: post.attempts,
        when: post.postedAt ? when(post.postedAt) : when(post.scheduledAt),
        url: post.linkedinPostUrn ? `https://www.linkedin.com/feed/update/${post.linkedinPostUrn}` : "",
      }))}
    />
  );
}
