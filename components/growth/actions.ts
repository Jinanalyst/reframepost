"use server";
import { db } from "@/lib/db";
import { and, eq } from "drizzle-orm";
import { currentUser, hasAccess } from "@/lib/session";
import { profiles, profileOf, links, facts, tracking, savedDestinations } from "@/lib/growth-db";
import { fields, goals, manual, destination, type Profile } from "@/lib/growth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
async function account(paid = false) {
  const user = await currentUser();
  if (!user) redirect("/signup");
  if (paid && !hasAccess(user)) redirect("/paywall");
  return user.id;
}
export async function save(form: FormData) {
  const userId = await account();
  const profile = Object.fromEntries(
    fields.map((k) => [k, String(form.get(k) || "").trim()]),
  ) as Profile;
  if (
    fields.some((k) => !profile[k] || profile[k].length > 500) ||
    !z.enum(goals).safeParse(profile["Main Business Goal"]).success ||
    !/^[1-7]$/.test(profile["Weekly Posting Frequency"]) ||
    !z.url({ protocol: /^https$/ }).safeParse(profile["Website URL"]).success
  )
    return {
      error: "Check each answer and make sure your website uses HTTPS.",
    };
  await db
    .insert(profiles)
    .values({ userId, profile, completed: [], started: new Date() })
    .onDuplicateKeyUpdate({ set: { profile } });
  revalidatePath("/app", "layout");
  return { error: "" };
}
export async function complete(form: FormData) {
  const userId = await account();
  const day = z.coerce.number().int().min(1).max(30).parse(form.get("day"));
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(profiles)
      .where(eq(profiles.userId, userId))
      .for("update");
    const completed = row.completed.includes(day)
      ? row.completed.filter((n) => n !== day)
      : [...row.completed, day];
    await tx
      .update(profiles)
      .set({ completed })
      .where(eq(profiles.userId, userId));
  });
  revalidatePath("/app", "layout");
}
export async function makeLink(title: string, url: string, campaign: string) {
  const userId = await account(true);
  const profile = (await profileOf(userId))?.profile;
  if (!profile) return { error: "Save a Business Profile in Settings first." };
  if (
    !title.trim() ||
    url.length > 2000 ||
    !campaign.trim() ||
    campaign.length > 80
  )
    return { error: "Enter a post, a URL and a campaign." };
  const id = crypto.randomUUID();
  let target;
  try {
    const sites = [profile["Website URL"], ...await savedDestinations(userId)];
    target = destination(url.trim(), sites, id, campaign.trim());
  } catch {
    return { error: "Use HTTPS on a saved site. Add new sites in Settings → Website tracking." };
  }
  await db.insert(links).values({
    id,
    userId,
    title: title.slice(0, 200),
    destination: target,
    created: new Date(),
  });
  revalidatePath("/app/settings");
  return { url: tracking(id) };
}

// Only the paid settings form can register a new origin. Drafts use saved sites.
export async function saveTrackingLink(form: FormData) {
  const userId = await account(true);
  if (!(await profileOf(userId))) return { error: "Save a Business Profile first." };
  const parsed = z.object({
    id: z.union([z.uuid(), z.literal("")]),
    title: z.string().trim().min(1).max(200),
    url: z.string().trim().min(1).max(2000),
    campaign: z.string().trim().min(1).max(80),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the link name, destination and campaign." };
  const { id, title, url, campaign } = parsed.data;
  const linkId = id || crypto.randomUUID();
  let target;
  try {
    target = destination(url, null, linkId, campaign);
    if (target.startsWith(tracking(""))) throw Error("Nested tracking link");
  } catch {
    return { error: "Enter a direct HTTPS destination without login credentials." };
  }
  const values = { title, destination: target };
  if (id) {
    const owned = and(eq(links.userId, userId), eq(links.id, id));
    const [existing] = await db.select({ id: links.id }).from(links).where(owned).limit(1);
    if (!existing) return { error: "Link unavailable." };
    await db.update(links).set(values).where(owned);
  } else {
    await db.insert(links).values({ id: linkId, userId, ...values, created: new Date() });
  }
  revalidatePath("/app", "layout");
  return { url: tracking(linkId) };
}
export async function record(form: FormData) {
  const userId = await account(true);
  const linkId = z.uuid().parse(form.get("link"));
  const [link] = await db
    .select()
    .from(links)
    .where(and(eq(links.userId, userId), eq(links.id, linkId)));
  if (!link) throw Error("Unknown link");
  const kind = z.enum(manual).parse(form.get("kind"));
  const amount = z.coerce
    .number()
    .int()
    .min(0)
    .max(100000000)
    .parse(form.get("amount"));
  await db.insert(facts).values({
    id: crypto.randomUUID(),
    userId,
    linkId,
    kind,
    amount,
    at: new Date(),
  });
  revalidatePath("/app", "layout");
}
export async function undo(form: FormData) {
  const userId = await account(true);
  const id = z.uuid().parse(form.get("id"));
  await db.delete(facts).where(and(eq(facts.userId, userId), eq(facts.id, id)));
  revalidatePath("/app", "layout");
}
