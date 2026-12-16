"use server";
import { db } from "@/lib/db";
import { and, eq } from "drizzle-orm";
import { currentUser, hasAccess } from "@/lib/session";
import { profileOf, links, facts, tracking } from "@/lib/growth-db";
import { manual, destination } from "@/lib/growth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
async function account(paid = false) {
  const user = await currentUser();
  if (!user) redirect("/signup");
  if (paid && !hasAccess(user)) redirect("/paywall");
  return user.id;
}
export async function makeLink(title: string, url: string, campaign: string) {
  const userId = await account(true);
  const profile = (await profileOf(userId))?.profile;
  if (!profile) return { error: "Save a Business Profile in Profile first." };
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
    target = destination(url, profile["Website URL"], id, campaign.trim());
  } catch {
    return { error: "Use an HTTPS URL on your Business Profile website." };
  }
  await db.insert(links).values({
    id,
    userId,
    title: title.slice(0, 200),
    destination: target,
    created: new Date(),
  });
  return { url: tracking(id) };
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
  revalidatePath("/dashboard/marketer/analytics");
}
export async function undo(form: FormData) {
  const userId = await account(true);
  const id = z.uuid().parse(form.get("id"));
  await db.delete(facts).where(and(eq(facts.userId, userId), eq(facts.id, id)));
  revalidatePath("/dashboard/marketer/analytics");
}
