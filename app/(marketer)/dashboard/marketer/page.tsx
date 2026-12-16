import { redirect } from "next/navigation";
import { count, eq } from "drizzle-orm";
import TodayView from "@/components/marketer/TodayView";
import { requireAccount, hasAccess } from "@/lib/session";
import { aiConfigured } from "@/lib/ai/provider";
import { db, schema } from "@/lib/db";
import { fmtTime } from "@/lib/slots";
import { profileReady } from "@/lib/marketer/core";
import { ensureFixedTask, chatHistory, getProfile, latestStrategy, localDay, tasksFor } from "@/lib/marketer/server";

export const metadata = { title: "Today — AI Marketer" };

export default async function TodayPage() {
  const u = await requireAccount();
  const paid = hasAccess(u);
  const tz = u.timezone || "UTC";
  const profile = await getProfile(u.id);
  if (!profile || (paid && !profileReady(profile))) redirect("/dashboard/marketer/profile");
  const day = localDay(tz);
  await ensureFixedTask(u.id, tz, day, paid);
  if (!paid) {
    const fixed = (await tasksFor(u.id,day)).filter(t => t.source === "fixed");
    return <TodayView paid={false} day={day} planDay={null} plannedAt={null} goal={profile.goals}
      channels={profile.channels} messages={[]} aiReady={false} context={{strategy:false,tweets:0}}
      tasks={fixed.map(t => ({...t, completedAt:undefined, createdAt:undefined}))} />;
  }
  const [tasks, messages, plan, tweets] = await Promise.all([
    tasksFor(u.id, day), chatHistory(u.id), latestStrategy(u.id),
    db.select({ n: count() }).from(schema.tweets).where(eq(schema.tweets.userId, u.id)).then((r) => Number(r[0]?.n ?? 0)),
  ]);
  const daily = tasks.filter((t) => t.source === "daily");
  const planned = daily.length ? daily.reduce((a, t) => (t.createdAt < a ? t.createdAt : a), daily[0].createdAt) : null;
  // "Day N of your growth plan": counted from the day the current strategy was written.
  const total = plan ? plan.strategy.weeks.length * 7 : 0;
  const n = plan ? Math.floor((new Date(`${day}T00:00:00Z`).getTime() - new Date(`${localDay(tz, plan.createdAt)}T00:00:00Z`).getTime()) / 864e5) + 1 : 0;
  return (
    <TodayView paid
      day={day}
      planDay={plan && n <= total ? { n, total } : null}
      plannedAt={planned ? fmtTime(planned, tz) : null}
      goal={profile.goals.split("\n")[0].trim()}
      channels={profile.channels}
      tasks={tasks.map((t) => ({ ...t, completedAt: undefined, createdAt: undefined }))}
      messages={messages.map((m) => ({ id: m.id, role: m.role, content: m.content, actions: m.actions }))}
      context={{ strategy: !!plan, tweets }}
      aiReady={aiConfigured()}
    />
  );
}
