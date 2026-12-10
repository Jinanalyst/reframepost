// X API calls for Autopilot (docs.x.com, read 2026-12-10). Tokens are never logged.
//   POST /2/media/upload   multipart: media (bytes) + media_category=tweet_image → data.id    (scope: media)
//   POST /2/media/metadata alt text, best effort (body shape not on the docs page; failure doesn't stop the post)
//   POST /2/tweets         JSON { text, media: { media_ids } } → 201 data.id                 (scope: tweet.write)
//   GET  /2/tweets?ids=    public_metrics: like_count, reply_count, repost_count, impression_count
import { classifyXError, classifyXResponse, type XOutcome } from "./core.ts";
import { X_TIMEOUT_MS } from "./config.ts";

const API = "https://api.x.com/2";
type Img = { data: Buffer; mime: string; alt: string };

async function call(token: string, path: string, init: RequestInit) {
  return fetch(`${API}${path}`, {
    ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(X_TIMEOUT_MS), redirect: "error",
  });
}
const body = (r: Response) => r.json().catch(() => ({}));

/**
 * Upload (if any) then create. Before the create request is sent, nothing can be live, so a timeout there is a
 * plain failure. A timeout or 5xx on the create itself is "unknown": the post may exist.
 */
export async function publishToX(token: string, text: string, image: Img | null): Promise<XOutcome> {
  let mediaId: string | undefined;
  if (image) {
    try {
      const form = new FormData();
      form.append("media", new Blob([new Uint8Array(image.data)], { type: image.mime }), image.mime === "image/png" ? "image.png" : "image.jpg");
      form.append("media_category", "tweet_image");
      const r = await call(token, "/media/upload", { method: "POST", body: form });
      const j = await body(r);
      if (!r.ok || !j?.data?.id) {
        const o = classifyXResponse(r.status, r.headers, j);
        return o.kind === "unknown" ? { kind: "failed", error: `Image upload failed, nothing was posted. ${o.error}` } : o;
      }
      mediaId = String(j.data.id);
    } catch (e) {
      return { kind: "failed", error: `Image upload didn't finish, nothing was posted. ${(e as Error)?.name ?? ""}`.trim() };
    }
    if (image.alt.trim()) {
      await call(token, "/media/metadata", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: mediaId, metadata: { alt_text: { text: image.alt.trim().slice(0, 1000) } } }),
      }).then((r) => { if (!r.ok) console.warn(`[autopilot] alt text not saved (X ${r.status})`); })
        .catch(() => console.warn("[autopilot] alt text not saved (no answer)"));
    }
  }
  try {
    const r = await call(token, "/tweets", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, ...(mediaId ? { media: { media_ids: [mediaId] } } : {}) }),
    });
    const j = await body(r);
    if (r.ok && j?.data?.id) return { kind: "posted", id: String(j.data.id) };
    if (r.ok) return { kind: "unknown", error: `X answered ${r.status} without a post id. It may be live: check X.` };
    return classifyXResponse(r.status, r.headers, j);
  } catch (e) {
    return classifyXError(e);
  }
}

export type Metrics = { likes: number; replies: number; reposts: number; views: number };
/** Public metrics for up to 100 posts. X bills each post returned. */
export async function fetchMetrics(token: string, ids: string[]): Promise<Map<string, Metrics>> {
  const out = new Map<string, Metrics>();
  if (!ids.length) return out;
  const qs = new URLSearchParams({ ids: ids.slice(0, 100).join(","), "tweet.fields": "public_metrics" });
  const r = await call(token, `/tweets?${qs}`, { method: "GET" });
  const j = await body(r);
  if (!r.ok) {
    const o = classifyXResponse(r.status, r.headers, j);
    throw new Error(o.kind === "posted" ? `X ${r.status}` : o.error);
  }
  for (const t of (j.data ?? []) as { id: string; public_metrics?: Record<string, number> }[]) {
    const m = t.public_metrics ?? {};
    out.set(t.id, { likes: m.like_count ?? 0, replies: m.reply_count ?? 0, reposts: m.repost_count ?? m.retweet_count ?? 0, views: m.impression_count ?? 0 });
  }
  return out;
}
