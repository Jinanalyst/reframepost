// LinkedIn REST calls (no DB imports): images + posts. lib/linkedin.ts loads the account and calls publishPost.

export const RECONNECT_MSG = "Reconnect LinkedIn: your connection expired or was revoked. Reconnect, then retry this post.";
export const IMAGE_FAIL_PREFIX = "Image upload failed";
const API = "https://api.linkedin.com/rest";

/** `fatal`: retrying won't help (auth or content problem). `reconnect`: user must reconnect LinkedIn. */
export class LinkedInError extends Error {
  constructor(msg: string, public reconnect = false, public fatal = reconnect) { super(msg); }
}
/** An image couldn't be uploaded, so nothing was posted. The UI offers "Retry" and "Post without image". */
export class ImageUploadError extends LinkedInError {
  constructor(detail: string) { super(`${IMAGE_FAIL_PREFIX}: ${detail}. Nothing was posted.`); }
}
export const isImageFailure = (msg: string | null | undefined) => !!msg?.startsWith(IMAGE_FAIL_PREFIX);

const monthsAgo = (n: number, from = new Date()) => {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() - n, 1));
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
/** Months between a YYYYMM version and now (NaN if malformed). */
const ageInMonths = (v: string, now = new Date()) =>
  /^\d{6}$/.test(v) ? (now.getUTCFullYear() - +v.slice(0, 4)) * 12 + (now.getUTCMonth() + 1 - +v.slice(4)) : NaN;

/**
 * LinkedIn-Version candidates (YYYYMM), best first. LinkedIn retires each version about a year after release (HTTP 426),
 * so a pinned LINKEDIN_VERSION older than 10 months is ignored instead of breaking posting. Default: last month, since a
 * new month's version isn't always live on the 1st; then a few older months as fallbacks.
 */
export function linkedinVersions(now = new Date()) {
  const pinned = process.env.LINKEDIN_VERSION?.trim() ?? "";
  const age = ageInMonths(pinned, now);
  const list = [...(age >= 0 && age <= 10 ? [pinned] : []), monthsAgo(1, now), monthsAgo(2, now), monthsAgo(3, now)];
  return [...new Set(list)];
}
let workingVersion: string | null = null; // last version LinkedIn accepted in this process
export const linkedinVersion = () => workingVersion ?? linkedinVersions()[0];

// LinkedIn's "little text" format reserves these characters; each must be backslash-escaped in commentary.
const RESERVED = /[\\|{}@[\]()<>#*_~]/g;
export const escapeCommentary = (t: string) => t.replace(RESERVED, (c) => "\\" + c);

export type PostImage = { data: Buffer | Uint8Array; mime: string; alt: string };

/**
 * One publish = one LinkedIn-Version. The first REST call finds an active version (426 = retired, nothing happened,
 * safe to try the next); every later call in the same publish (image inits, the post) reuses it.
 */
class Session {
  version: string | null = null;
  constructor(private token: string, private fetchImpl: typeof fetch) {}

  async rest(path: string, body: unknown): Promise<Response> {
    const versions = this.version ? [this.version] : [...new Set([...(workingVersion ? [workingVersion] : []), ...linkedinVersions()])];
    let res!: Response;
    for (const version of versions) {
      res = await this.fetchImpl(`${API}${path}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json", "LinkedIn-Version": version, "X-Restli-Protocol-Version": "2.0.0" },
        body: JSON.stringify(body),
      });
      if (res.status !== 426) { this.version = version; if (res.ok) workingVersion = version; return res; }
      console.warn(`LinkedIn-Version ${version} is not active, trying an older one`);
    }
    return res;
  }

  /** initializeUpload, then PUT the bytes. No GET /rest/images afterwards: w_member_social can't read images. */
  async uploadImage(owner: string, img: PostImage, n: number): Promise<string> {
    let init: Response;
    try { init = await this.rest("/images?action=initializeUpload", { initializeUploadRequest: { owner } }); }
    catch { throw new ImageUploadError(`image ${n} (network error)`); }
    if (init.status === 401) throw new LinkedInError(RECONNECT_MSG, true);
    const j = (await init.json().catch(() => ({}))) as { value?: { uploadUrl?: string; image?: string }; message?: string };
    const uploadUrl = j.value?.uploadUrl, urn = j.value?.image;
    if (!init.ok || !uploadUrl || !urn) throw new ImageUploadError(`image ${n} (LinkedIn ${init.status}${j.message ? `: ${j.message.slice(0, 120)}` : ""})`);
    let put: Response;
    try {
      put = await this.fetchImpl(uploadUrl, {
        method: "PUT", headers: { Authorization: `Bearer ${this.token}`, "Content-Type": img.mime }, body: new Uint8Array(img.data),
      });
    } catch { throw new ImageUploadError(`image ${n} (network error)`); }
    if (put.status === 401) throw new LinkedInError(RECONNECT_MSG, true);
    if (!put.ok) throw new ImageUploadError(`image ${n} (LinkedIn ${put.status})`);
    return urn;
  }
}

/** Builds the /rest/posts body: 0 images = text only, 1 = content.media, 2-4 = content.multiImage. */
export function postBody(author: string, text: string, images: { id: string; altText: string }[]) {
  const alt = (i: { id: string; altText: string }) => (i.altText ? { id: i.id, altText: i.altText } : { id: i.id });
  return {
    author,
    commentary: escapeCommentary(text),
    visibility: "PUBLIC",
    distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
    ...(images.length === 1 ? { content: { media: alt(images[0]) } } : {}),
    ...(images.length > 1 ? { content: { multiImage: { images: images.map(alt) } } } : {}),
    lifecycleState: "PUBLISHED",
    isReshareDisabledByAuthor: false,
  };
}

/**
 * Uploads every image, then creates the post. If any image fails, throws before the post is created,
 * so a post never goes out with fewer images than the user chose.
 */
export async function publishPost(token: string, memberUrn: string, text: string, images: PostImage[] = [], fetchImpl: typeof fetch = fetch) {
  const s = new Session(token, fetchImpl);
  const uploaded: { id: string; altText: string }[] = [];
  for (const [i, img] of images.entries()) uploaded.push({ id: await s.uploadImage(memberUrn, img, i + 1), altText: img.alt });

  const res = await s.rest("/posts", postBody(memberUrn, text, uploaded));
  if (res.ok) return res.headers.get("x-restli-id") || "";
  const detail = ((await res.json().catch(() => ({}))) as { message?: string }).message?.slice(0, 200) ?? "";
  if (res.status === 401) throw new LinkedInError(RECONNECT_MSG, true);
  if (res.status === 403) throw new LinkedInError(`LinkedIn refused the post (403)${detail ? `: ${detail}` : ""}. Reconnect LinkedIn to re-grant posting permission.`, true);
  if (res.status === 429 || res.status >= 500) throw new LinkedInError(`LinkedIn is busy (${res.status}). Will retry.`);
  throw new LinkedInError(`LinkedIn error ${res.status}${detail ? `: ${detail}` : ""}`, false, true);
}
