import { redirect } from "next/navigation";
import { currentUser, hasAccess } from "@/lib/session";
import { fields, missions, goals, periodRows, stats, week } from "@/lib/growth";
import { profileOf, records } from "@/lib/growth-db";
import { complete, save } from "./actions";
import Logo from "@/components/Logo";
import Strategy, { weekly } from "./Strategy";
import Links from "./Links";
import { logOut } from "@/app/(app)/actions";
export const dynamic = "force-dynamic";
export const maxDuration = 90;
const nav = [
  "Overview",
  "Create",
  "Content Strategy",
  "Calendar",
  "Analytics",
  "Conversions",
  "Growth Coach",
  "Voice DNA",
  "Settings",
  "30-Day Growth Plan",
];
const href = (view: string) => "/growth?view=" + encodeURIComponent(view);
const plan = nav[9];
export default async function Growth({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string;
    days?: string;
    next?: string;
    error?: string;
  }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/signup");
  const paid = hasAccess(user),
    id = user.id;
  const q = await searchParams;
  const row = await profileOf(id),
    p = row?.profile;
  const view =
    p && nav.includes(q.view || "") ? q.view! : p ? "Overview" : "Settings";
  const paths: Record<string, string> = {
    Create: paid ? "/dashboard" : "/#try",
    Calendar: paid ? "/dashboard/queue" : "/paywall",
    "Voice DNA": paid ? "/dashboard#voice-panel" : "/#voice",
  };
  const days =
    view === "Growth Coach"
      ? 7
      : [7, 30, 90].includes(Number(q.days))
        ? Number(q.days)
        : 7;
  const data =
    p && view !== "Settings" && view !== plan
      ? await records(id, days)
      : { posts: [], events: [], urls: [] };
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
      ? await weekly(id, p, week(), performance, paid, true)
      : null;
  const today = row
    ? Math.min(30, 1 + Math.floor((now - +row.started) / 864e5))
    : 1;
  const tasks = missions.flatMap((w) => w.slice(1));
  const rate = (n: number | null, k = "") =>
    n === null
      ? "—"
      : n.toLocaleString("en-US") +
        (k === "Conversion Rate"
          ? "%"
          : k === "Estimated Time Saved"
            ? " min"
            : "");
  return (
    <div className="mx-auto grid max-w-[1360px] gap-5 px-4 py-6 lg:grid-cols-[225px_1fr] lg:gap-10 lg:px-8">
      <aside className="min-w-0">
        <div className="sticky top-6">
          <div className="flex items-center justify-between px-2">
            <Logo href="/growth" />
            <form action={logOut}>
              <button className="text-xs text-muted">Log out</button>
            </form>
          </div>
          <nav className="mt-6 flex gap-1 overflow-x-auto lg:grid">
            {nav.map((n) => (
              <a
                key={n}
                href={paths[n] || href(n)}
                aria-current={view === n ? "page" : undefined}
                className="shrink-0 rounded-xl px-4 py-3 text-sm font-medium hover:bg-white aria-[current=page]:bg-ink aria-[current=page]:text-white"
              >
                {n}
              </a>
            ))}
          </nav>
          <a
            className="mt-4 hidden px-4 text-sm text-brand lg:block"
            href={paid ? "/dashboard/billing" : "/paywall"}
          >
            {paid ? "Account & connections" : "Explore lifetime access →"}
          </a>
        </div>
      </aside>
      <main className="grid min-w-0 grid-cols-1 content-start gap-6 pb-12 [overflow-wrap:anywhere]">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="eyebrow">
              {p?.["Business Name"] || "Welcome to Reframe"} ·{" "}
              {paid ? "Lifetime" : "Free plan"}
            </div>
            <h1 className="mt-2 text-4xl">
              {view === "Settings" ? "Business Profile" : view}
            </h1>
          </div>
          {["Analytics", "Overview", "Conversions"].includes(view) && (
            <div className="flex rounded-full border border-line bg-white p-1">
              {[7, 30, 90].map((n) => (
                <a
                  key={n}
                  href={href(view) + "&days=" + n}
                  className={
                    "rounded-full px-4 py-2 text-sm " +
                    (days === n ? "bg-ink text-white" : "")
                  }
                >
                  {n} days
                </a>
              ))}
            </div>
          )}
        </header>
        {view === "Settings" && (
          <>
            <p>
              Set the audience and goal for your drafts. Use public business
              details only. AI providers may process these fields.
            </p>
            {q.error && (
              <p role="alert">
                Check your fields and use a valid HTTPS website.
              </p>
            )}
            <form action={save} className="card grid gap-5 p-6 sm:grid-cols-2">
              {fields.map((name, i) => {
                const options =
                  i === 7
                    ? goals
                    : i === 9
                      ? ["1", "2", "3", "4", "5", "6", "7"]
                      : null;
                const props = {
                  name,
                  required: true,
                  className: "field mt-2",
                  defaultValue: p?.[name] ?? (i === 9 ? "3" : ""),
                };
                return (
                  <label className="text-sm font-medium" key={name}>
                    {name}
                    {options ? (
                      <select {...props}>
                        {options.map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    ) : [3, 4, 5, 6].includes(i) ? (
                      <textarea {...props} maxLength={500} />
                    ) : (
                      <input
                        {...props}
                        type={i === 1 ? "url" : "text"}
                        pattern={i === 1 ? "https://.+" : undefined}
                        maxLength={500}
                      />
                    )}
                  </label>
                );
              })}
              <button className="btn btn-blue">Save Business Profile →</button>
            </form>
            <a
              className="text-brand"
              href={paid ? "/dashboard/billing" : "/paywall"}
            >
              {paid
                ? "Manage connections and billing"
                : "Lifetime features & pricing"}{" "}
              →
            </a>
          </>
        )}
        {p && view === "Content Strategy" && (
          <Strategy
            id={id}
            p={p}
            paid={paid}
            next={q.next === "1"}
            performance={performance}
          />
        )}
        {p && view === "Overview" && (
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-ink p-7 text-white">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-blue-200">
                Day {today} of 30 · {p["Main Business Goal"]}
              </div>
              <h2 className="my-2 text-2xl">{tasks[today - 1]}</h2>
              <a href={href(plan)} className="text-sm underline">
                {row.completed.length}/30 missions completed →
              </a>
            </div>
            <a className="btn btn-blue" href={href(nav[2])}>
              Plan this week →
            </a>
          </section>
        )}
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
              <a className="btn btn-blue" href={paths.Create}>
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
            <a className="btn btn-blue" href={href(nav[2]) + "&next=1"}>
              Generate Next Week’s Content →
            </a>
          </>
        )}
        {view === plan && row && (
          <>
            <p>
              Day {today} · {Math.round((row.completed.length / 30) * 100)}%
              complete · Today: {tasks[today - 1]}
            </p>
            {missions.map(([title, ...items], i) => {
              const count = items.filter((_, j) =>
                row.completed.includes(i * 7 + j + 1),
              ).length;
              return (
                <section key={title} className="card p-6">
                  <h2 className="text-xl">
                    Week {i + 1} · {title}
                  </h2>
                  <progress
                    className="my-3 w-full accent-brand"
                    value={count}
                    max={items.length}
                  />
                  <p>
                    {Math.round((100 * count) / items.length)}% · {count}/
                    {items.length}
                  </p>
                  {items.map((task, j) => {
                    const day = i * 7 + j + 1;
                    return (
                      <form action={complete} key={day}>
                        <button
                          className={
                            "mt-2 w-full rounded-xl p-2 text-left " +
                            (day === today ? "bg-blue-50" : "")
                          }
                          name="day"
                          value={day}
                          aria-pressed={row.completed.includes(day)}
                        >
                          {row.completed.includes(day) ? "✓" : "○"} Day {day} ·{" "}
                          {task}
                        </button>
                      </form>
                    );
                  })}
                </section>
              );
            })}
          </>
        )}
      </main>
    </div>
  );
}
