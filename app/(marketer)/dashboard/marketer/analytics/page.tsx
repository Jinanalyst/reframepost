import { requireAccount, hasAccess } from "@/lib/session";
import { periodRows, stats, week, growthTarget } from "@/lib/growth";
import { profileOf, records } from "@/lib/growth-db";
import { coach } from "@/app/growth/Strategy";
import Links from "@/app/growth/Links";
export const maxDuration = 90;
export default async function Analytics({searchParams}: {
  searchParams: Promise<{ view?: string; days?: string }>;
}) {
  const user = await requireAccount();
  const id = user.id, paid = hasAccess(user);
  const p = (await profileOf(id))?.profile;
  const q = await searchParams;
  const view = q.view === "Conversions" || q.view === "Growth Coach" ? q.view : "Analytics";
  const href = (name: string) => growthTarget(name, q.days);
  const days =
    view === "Growth Coach"
      ? 7
      : [7, 30, 90].includes(Number(q.days))
        ? Number(q.days)
        : 7;
  const data = await records(id, days);
  const now = Date.now(),
    rows = periodRows(data.events, now, days);
  const summary = (end: number) =>
    stats(
      periodRows(data.events, end, days),
      periodRows(data.posts, end, days).length,
    );
  const current = summary(now),
    prev = summary(now - days * 864e5);
  const ranked = periodRows(data.posts, now, days)
    .map((post) => {
      const ids = new Set(
        data.urls.filter((l) => l.draftId === post.id).map((l) => l.id),
      );
      return {
        title: (post.title || post.source).slice(0, 160),
        format: post.format,
        clicks: rows.filter((r) => r.kind === "Click" && ids.has(r.linkId))
          .length,
        tracked: ids.size > 0,
      };
    })
    .filter((post) => post.tracked)
    .sort((a, b) => b.clicks - a.clicks);
  const formats = new Map<string, number>();
  for (const post of ranked)
    if (post.format)
      formats.set(post.format, (formats.get(post.format) || 0) + post.clicks);
  const byFormat = [...formats.entries()].sort((a, b) => b[1] - a[1]);
  const enough =
    ranked.length >= 2 &&
    ranked[0].clicks >= 3 &&
    ranked[0].clicks > ranked[1].clicks;
  const performance = { current, prev, topics: ranked.slice(0, 5) };
  const advice =
    view === "Growth Coach" && p && enough
      ? await coach(id, p, week(), performance, paid)
      : null;

  const rate = (n: number | null, k = "") =>
    n === null
      ? "—"
      : n.toLocaleString("en-US") +
        (k === "Conversion Rate"
          ? "%"
          : k === "Estimated Time Saved"
            ? " min"
            : "");

  return <main className="mx-auto grid max-w-6xl gap-5 p-6 lg:p-10">
    <h1 className="text-3xl font-semibold">Analytics</h1>
    <nav className="flex flex-wrap gap-2">
      {["Analytics","Conversions","Growth Coach"].map((name,i) =>
        <a key={name} className={view === name ? "btn btn-dark" : "btn"} href={href(name)}>
          {["Overview","Links & events","Coach"][i]}</a>)}
    </nav>
    {view !== "Growth Coach" && <div className="flex gap-3">
      {[7,30,90].map(n => <a key={n} className={n === days ? "font-bold underline" : ""}
        href={growthTarget(view,String(n))}>{n} days</a>)}
    </div>}
        {["Overview", "Analytics"].includes(view) && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {Object.entries(current).map(([k, n]) => (
                <section className="card p-5" key={k}>
                  <h2 className="text-sm text-muted">{k}</h2>
                  <div className="my-2 text-3xl font-semibold">
                    {rate(n, k)}
                  </div>
                  <p className="text-xs text-muted">
                    Previous {days} days ·{" "}
                    {rate(prev[k as keyof typeof prev], k)}
                  </p>
                </section>
              ))}
            </div>
            <p className="text-sm text-muted">
              Rolling {days} days · — means unavailable. Published posts count
              Reframe publications. Impressions and time saved are manual. Leads
              count demo and inquiry events. Record one first purchase per
              customer. Conversion rate measures visitors with a matching signup
              ID in the period. Manual visitors are additive and excluded from
              this rate.
            </p>
            <div className="flex flex-wrap gap-3">
              <a className="btn btn-blue" href={"/dashboard/marketer/studio"}>
                Create post →
              </a>
              <a className="btn" href={href("Conversions")}>
                Record events
              </a>
              {paid && (
                <a className="btn" href="/onboarding">
                  Connect X &amp; LinkedIn
                </a>
              )}
            </div>
          </>
        )}
        {["Overview", "Analytics", "Conversions"].includes(view) && (
          <Links
            data={data}
            rows={rows}
            paid={paid}
            edit={view === "Conversions"}
          />
        )}

        {view === "Growth Coach" && (
          <>
            <p>
              Last seven days ·{" "}
              {enough
                ? "Click comparison across tracked posts"
                : "Insufficient comparable click data. Treat suggestions as experiments."}
            </p>
            {Object.entries({
              "What worked": enough
                ? ranked[0].title + " · " + ranked[0].clicks + " clicks"
                : null,
              "What didn’t work": enough
                ? "Fewest observed clicks · " +
                  ranked.at(-1)!.title +
                  " · " +
                  ranked.at(-1)!.clicks
                : null,
              "Best performing topics": enough ? ranked[0].title : null,
              "Best performing formats":
                enough && byFormat.length > 1 && byFormat[0][1] > byFormat[1][1]
                  ? byFormat
                      .map(([name, n]) => name + " · " + n + " clicks")
                      .join(" / ")
                  : null,
              "Conversion analysis":
                "Visits " +
                rate(current["Website Visitors"]) +
                " · Signups " +
                rate(current.Signups) +
                " · Matched rate " +
                rate(current["Conversion Rate"], "Conversion Rate"),
              "Areas for improvement":
                current["Conversion Rate"] === null
                  ? "Connect visits and signups with a consistent visitor ID."
                  : "Compare the call to action across posts with similar reach.",
              "Next week’s action plan":
                advice?.join(" ") ||
                "Test a checklist against a story on the same topic. Use separate links and compare visits after seven days.",
            }).map(([k, v]) => (
              <section key={k} className="card p-5">
                <h2 className="mb-2 text-lg">{k}</h2>
                {v || "No clear comparison yet."}
              </section>
            ))}
            <a className="btn btn-blue" href={growthTarget("Content Strategy", undefined, "1")}>
              Review strategy →
            </a>
          </>
        )}

  </main>;
}
