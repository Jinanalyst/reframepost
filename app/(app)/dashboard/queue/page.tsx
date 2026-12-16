import { requirePaidUser } from "@/lib/session";
import { DEFAULT_SLOTS, fmtDay, fmtTime, slotSummary } from "@/lib/slots";
import { listForUser, NOT_APPROVED, postText, utcToLocal } from "@/lib/publish";
import QueueList from "@/components/QueueList";
import { imageCounts } from "@/lib/images";
import { isImageFailure } from "@/lib/linkedin";

export const metadata = { title: "Queue — Reframe" };
export default async function QueuePage() {
  const u = await requirePaidUser();
  const tz = u.timezone || "UTC";
  const slots = u.slots ?? DEFAULT_SLOTS;
  const [upcoming, done] = await Promise.all([listForUser(u.id, ["draft", "pending", "processing"]), listForUser(u.id, ["posted", "failed"])]);
  const when = (d: Date) => `${fmtDay(d, tz)} ${fmtTime(d, tz)}`;
  const recentRows = done.reverse().slice(0, 20);
  const imgs = await imageCounts([...upcoming, ...recentRows].map((r) => r.draft.id));
  return (
    <QueueList
      summary={slotSummary(slots, tz)} slots={slots} tz={tz}
      items={upcoming.map(({ post, draft }) => ({
        id: post.id, text: postText(draft), status: post.status, day: fmtDay(post.scheduledAt, tz), time: fmtTime(post.scheduledAt, tz),
        local: utcToLocal(post.scheduledAt, tz), retrying: post.status === "pending" && post.attempts > 0 ? `Retry ${post.attempts}/3: ${post.lastError ?? ""}` : null,
        note: post.mode === "manual" ? "Manual publishing: you post this yourself, then record it in the Calendar."
          : post.status === "draft" && post.lastError && post.lastError !== NOT_APPROVED ? `Last attempt failed: ${post.lastError}` : null,
        images: imgs.get(draft.id) ?? 0,
      }))}
      recent={recentRows.map(({ post, draft }) => ({
        id: post.id, text: postText(draft), status: post.status, error: post.lastError, attempts: post.attempts,
        images: imgs.get(draft.id) ?? 0, imageFailed: post.status === "failed" && isImageFailure(post.lastError),
        when: post.postedAt ? when(post.postedAt) : when(post.scheduledAt),
        url: post.postUrl ?? (post.linkedinPostUrn ? `https://www.linkedin.com/feed/update/${post.linkedinPostUrn}` : ""),
      }))}
    />
  );
}
