// Pure image helpers (no DB imports), shared by the X sync, the schedule API and tests.

export const MAX_IMAGES = 4;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_ALT = 1000;
export type ImageMime = "image/jpeg" | "image/png";

/** The real type from the first bytes. Ignores the file name and the browser's Content-Type, which the client controls. */
export function sniffImage(b: Uint8Array): ImageMime | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 8 && png.every((v, i) => b[i] === v)) return "image/png";
  return null;
}

export class ImageInputError extends Error {}

/** Checks size and real type of an uploaded file's bytes. */
export function checkImageBytes(b: Uint8Array, label = "Image"): ImageMime {
  if (!b.length) throw new ImageInputError(`${label} is empty.`);
  if (b.length > MAX_IMAGE_BYTES) throw new ImageInputError(`${label} is over 5 MB.`);
  const mime = sniffImage(b);
  if (!mime) throw new ImageInputError(`${label} isn't a JPG or PNG.`);
  return mime;
}

/** Only X's own image host, over https, no credentials or odd ports. Returns null for anything else. */
export function xPhotoUrl(raw: string): URL | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.hostname !== "pbs.twimg.com" || u.port || u.username || u.password) return null;
  if (!u.pathname.startsWith("/media/")) return null;
  return u;
}

/**
 * Downloads one X photo. The URL comes from our own DB (saved by the X sync), never from the request, and must be
 * on pbs.twimg.com. Redirects are refused so the request can't be bounced to another host.
 */
export async function fetchXPhoto(raw: string, fetchImpl: typeof fetch = fetch): Promise<{ data: Buffer; mime: ImageMime }> {
  const u = xPhotoUrl(raw);
  if (!u) throw new ImageInputError("That X image isn't on pbs.twimg.com.");
  u.search = "";
  u.searchParams.set("name", "large"); // up to 2048px, normally well under 5 MB
  const res = await fetchImpl(u, { redirect: "error", signal: AbortSignal.timeout(15_000) });
  if (!res.ok || !res.body) throw new ImageInputError(`Couldn't download the image from X (${res.status}).`);
  const declared = Number(res.headers.get("content-length") || 0);
  if (declared > MAX_IMAGE_BYTES) throw new ImageInputError("An X image is over 5 MB.");
  // Read with a cap, so a wrong or missing Content-Length can't make us buffer more than 5 MB.
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_IMAGE_BYTES) { await reader.cancel(); throw new ImageInputError("An X image is over 5 MB."); }
    chunks.push(value);
  }
  const data = Buffer.concat(chunks);
  return { data, mime: checkImageBytes(data, "The X image") };
}

/** Photos from an X API v2 response: attachments.media_keys → includes.media, type "photo" only (no video or GIF). */
export function photosFromX(
  tweet: { attachments?: { media_keys?: string[] } },
  mediaByKey: Map<string, { media_key: string; type: string; url?: string; alt_text?: string }>,
) {
  const out: { key: string; url: string; alt?: string }[] = [];
  for (const key of tweet.attachments?.media_keys ?? []) {
    const m = mediaByKey.get(key);
    if (!m || m.type !== "photo" || !m.url || !xPhotoUrl(m.url)) continue;
    out.push({ key, url: m.url, ...(m.alt_text ? { alt: m.alt_text.slice(0, MAX_ALT) } : {}) });
    if (out.length === MAX_IMAGES) break;
  }
  return out;
}
