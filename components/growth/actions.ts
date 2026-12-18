"use server";
import { db } from "@/lib/db";
import { eq } from "drizzle-orm";
import { currentUser, hasAccess } from "@/lib/session";
import { profiles } from "@/lib/growth-db";
import { fields, goals, type Profile } from "@/lib/growth";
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
