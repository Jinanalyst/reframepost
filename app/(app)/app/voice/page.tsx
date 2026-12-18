import Link from "next/link";
import { eq } from "drizzle-orm";
import { hasAccess, requireUser } from "@/lib/session";
import { db, schema } from "@/lib/db";
import { getHistory, getProfile } from "@/lib/voice-dna/server";
import VoiceProfile from "@/components/voice/VoiceProfile";

export const metadata = { title: "Voice DNA — Reframe" };

const UNDO: Record<string, string> = { analysis: "re-read", manual: "your edit", learned: "learned change" };

export default async function Voice() {
  const u = await requireUser();
  if (!hasAccess(u)) {
    return (
      <>
        <h1 className="text-[34px] leading-tight">Voice DNA</h1>
        <div className="card mt-7 max-w-3xl p-8">
          <p className="text-muted">Reframe reads your posts, tells you how you write, and writes every LinkedIn post in that tone. Comes with lifetime access.</p>
          <Link className="btn btn-blue mt-4" href="/paywall">See lifetime access →</Link>
        </div>
      </>
    );
  }
  const tz = u.timezone || "UTC";
  const [prof, history, x] = await Promise.all([
    getProfile(u.id), getHistory(u.id, 1),
    db.select({ username: schema.xAccounts.username }).from(schema.xAccounts).where(eq(schema.xAccounts.userId, u.id)).limit(1).then((r) => r[0]),
  ]);
  const fmt = (d: Date) => new Intl.DateTimeFormat("en-US", { timeZone: tz, month: "short", day: "numeric", year: "numeric" }).format(d);
  const last = history[0];
  return (
    <>
      <h1 className="text-[34px] leading-tight">Voice DNA</h1>
      <p className="mt-1.5 text-base text-muted">How you write, read from your own posts. Reframe writes every post in this tone.</p>
      <VoiceProfile
        profile={prof?.profile ?? null}
        meta={prof ? { source: prof.source, posts: prof.postsAnalyzed, analyzedAt: fmt(prof.analyzedAt) } : null}
        xUsername={x?.username ?? null}
        undo={last && last.beforeProfile && !last.revertedAt && UNDO[last.reason] ? { id: last.id, label: UNDO[last.reason] } : null}
      />
    </>
  );
}
