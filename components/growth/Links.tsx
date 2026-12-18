import { tracking, token, records } from "@/lib/growth-db";
import LinkEditor, { CopyLink } from "./LinkEditor";
import { unpackDestination, manual, events, stats, type Fact } from "@/lib/growth";
import { record, undo } from "./actions";
export default function Links({
  data,
  rows,
  paid,
  edit, manage = false, query = "",
}: {
  data: Awaited<ReturnType<typeof records>>;
  rows: (Fact & { id: string })[];
  paid: boolean;
  edit: boolean;
  manage?: boolean;
  query?: string;
}) {
  const search = query.trim().toLowerCase();
  const visible = data.urls.filter(l => !search || [l.title, l.destination, unpackDestination(l.destination).campaign].some(value => value.toLowerCase().includes(search)));
  return (
    <>
      <h2 className="text-2xl">Tracking links</h2>
      {search && !visible.length && <p>No links match your search.</p>}
      {!data.urls.length && manage && <p>Create your first link above to start tracking clicks.</p>}
      {!data.urls.length && !manage && !search && (
        <section className="card p-6">
          {paid
            ? "In Create, generate a draft, open Add tracking link and enter your website URL. Approve the post to connect it to reporting."
            : "Track links and website events with lifetime access. Your free plan includes missions and content ideas."}{" "}
          <a className="text-brand" href={paid ? "/app/create" : "/paywall"}>
            {paid ? "Open Create" : "See plans"} →
          </a>
        </section>
      )}
      {visible.map((l) => {
        const target = unpackDestination(l.destination);
        const list = rows.filter((r) => r.linkId === l.id);
        const clicks = list.filter((r) => r.kind === "Click");
        const uniques = new Set(clicks.map((r) => r.visitor).filter(Boolean))
          .size;
        const post = data.posts.find((d) => d.id === l.draftId);
        return (
          <article
            key={l.id}
            className="card grid [overflow-wrap:anywhere] min-w-0 grid-cols-1 gap-4 p-6 text-sm"
          >
            <div className="eyebrow">
              {post?.format || "LinkedIn"} ·{" "}
              {l.draftId ? "Attached to draft" : "Not scheduled"}
            </div>
            <h3 className="text-lg">{l.title}</h3>
            {post?.title && post.title !== l.title && <p className="text-muted">Post · {post.title}</p>}
            <p>{target.url} · Campaign · <strong>{target.campaign}</strong></p>
            <CopyLink url={tracking(l.id)} />
            {manage && <LinkEditor id={l.id} title={l.title} {...target} />}
            <p>
              {clicks.length} clicks · {uniques || "—"} estimated daily unique
              visitors · {stats(list, 0)["Website Visitors"] ?? "—"} reported
              website visitors
            </p>
            <p>
              {events
                .slice(1)
                .map(
                  (e) =>
                    e +
                    " " +
                    (list.some((r) => r.kind === e)
                      ? list.reduce(
                          (a, r) => a + (r.kind === e ? r.amount : 0),
                          0,
                        )
                      : "—"),
                )
                .join(" · ")}
            </p>
            <details>
              <summary className="cursor-pointer font-semibold text-brand">
                Destination with UTM parameters
              </summary>
              <p className="my-2 select-all">{l.destination}</p>
            </details>
            {edit && paid && (
              <>
                <form action={record} className="flex flex-wrap gap-2">
                  <input type="hidden" name="link" value={l.id} />
                  <select
                    aria-label="Event"
                    className="field flex-1"
                    name="kind"
                  >
                    {manual.map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                  <input
                    className="field max-w-28"
                    aria-label="Count"
                    name="amount"
                    type="number"
                    min="0"
                    max="100000000"
                    defaultValue="1"
                    required
                  />
                  <button className="btn">Add now</button>
                </form>
                <p>
                  Enter increments only. Avoid duplicating server events. Count
                  new visitors and first purchases once.
                </p>
                {list
                  .filter((r) => r.id.length === 36 && r.kind !== "Click")
                  .map((r) => (
                    <form key={r.id} action={undo}>
                      <input type="hidden" name="id" value={r.id} />
                      {r.at.toISOString().slice(0, 10)} · Manual {r.kind} +
                      {r.amount} <button className="text-brand">Undo</button>
                    </form>
                  ))}
                <details>
                  <summary className="cursor-pointer text-brand">
                    Server event setup
                  </summary>
                  <p>
                    Keep this bearer token on your server. Save utm_content on
                    arrival. POST JSON to {new URL(tracking(l.id)).origin}
                    /api/growth/events with Authorization: Bearer{" "}
                    <code className="select-all">{token(l.id)}</code>
                  </p>
                  <code>
                    {JSON.stringify({
                      link: l.id,
                      event: "Website Visit",
                      eventId: "new UUID per event",
                      visitorId: "stable random UUID per visitor",
                    })}
                  </code>
                  <p>
                    Reuse eventId on retries. Send each real event separately.
                    Supported events include {events.join(", ")}. Never send
                    email addresses or names.
                  </p>
                </details>
              </>
            )}
          </article>
        );
      })}
      {data.urls.length > 0 && (
        <p className="text-xs text-muted">
          Click estimates sum daily per-link identifiers when trusted proxy data
          is configured. Preview filters can miss bots. A redirect alone never
          counts as a website visit.
        </p>
      )}
    </>
  );
}
