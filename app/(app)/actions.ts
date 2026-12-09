"use server";
import { signOut } from "@/auth";

/** Dashboard "Log out": clears the Auth.js session cookie and returns home. */
export async function logOut() {
  await signOut({ redirectTo: "/" });
}
