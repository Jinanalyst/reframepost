import { eq } from "drizzle-orm";
import { requirePaidUser } from "@/lib/session";
import { db, schema } from "@/lib/db";
import { getHistory, getProfile, pendingEdits } from "@/lib/voice-dna/server";
import VoiceSettings from "@/components/voice/VoiceSettings";

export const metadata = { title: "Voice DNA — Reframe" };

export default async function VoicePage() {
  const u = await requirePaidUser();
  const tz = u.timezone || "UTC";
  const [prof, history, pending, x] = await Promise.all([
    getProfile(u.id), getHistory(u.id), pendingEdits(u.id),
    db.select({ username: schema.xAccounts.username }).from(schema.xAccounts).where(eq(schema.xAccounts.userId, u.id)).limit(1).then((r) => r[0]),
  ]);
  const fmt = (d: Date) => new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }).format(d);
  return (
    <>
      <h1 className="text-[34px] leading-tight">Voice DNA</h1>
      <p className="mt-1.5 text-base text-muted">How you write, learned from your posts. Every LinkedIn version is written with it. Edit anything that&apos;s off.</p>
      <VoiceSettings
        profile={prof?.profile ?? null}
        meta={prof ? { source: prof.source, posts: prof.postsAnalyzed, analyzedAt: fmt(prof.analyzedAt) } : null}
        history={history.map((h) => ({ id: h.id, reason: h.reason, summary: h.summary, at: fmt(h.createdAt), canRevert: !!h.beforeProfile && !h.revertedAt, reverted: !!h.revertedAt }))}
        pendingEdits={pending}
        xUsername={x?.username ?? null}
      />
    </>
  );
}
