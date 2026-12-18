"use server";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentUser, isAdmin } from "@/lib/session";
import { addReference, deleteReference, isMissingTable, reembedMissing, ReferenceError, setReferenceStatus } from "@/lib/references";

const back = (msg: string, tone: "ok" | "error" = "ok"): never => redirect(`/admin/references?${new URLSearchParams({ msg, tone })}`);

async function guard() {
  if (!isAdmin(await currentUser())) notFound();
}

/** Admin: add a post to the reference library (pending until approved). */
export async function addReferenceAction(form: FormData) {
  await guard();
  const text = String(form.get("text") || "");
  const url = String(form.get("url") || "");
  let msg = "";
  try {
    const r = await addReference({ text, url, origin: "curated" });
    msg = r.embedded ? "Added. Check the structure card, then approve it." : "Added, but without an embedding (VOYAGE_API_KEY is not set or Voyage failed). It won't be picked until it has one.";
  } catch (e) {
    if (e instanceof ReferenceError) back(e.message, "error");
    if (isMissingTable(e)) back("The reference_posts table is missing. Run migrations/0009_reference_posts.sql in phpMyAdmin first.", "error");
    console.error("Add reference failed:", e);
    back("Couldn't add the post. Check the server log.", "error");
  }
  revalidatePath("/admin/references");
  back(msg);
}

export async function setReferenceStatusAction(form: FormData) {
  await guard();
  const id = String(form.get("id") || "");
  const status = String(form.get("status") || "");
  if (!id || !["approved", "rejected", "pending"].includes(status)) return;
  await setReferenceStatus(id, status as "approved" | "rejected" | "pending");
  revalidatePath("/admin/references");
}

export async function deleteReferenceAction(form: FormData) {
  await guard();
  const id = String(form.get("id") || "");
  if (id) await deleteReference(id);
  revalidatePath("/admin/references");
}

export async function reembedAction() {
  await guard();
  const n = await reembedMissing();
  revalidatePath("/admin/references");
  back(n ? `Embedded ${n} post${n === 1 ? "" : "s"}.` : "Nothing to embed (or VOYAGE_API_KEY is not set).");
}
