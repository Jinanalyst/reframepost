import { NextRequest, NextResponse } from "next/server";
import { currentUser } from "@/lib/session";

// Sends the buyer to the Polar hosted checkout for "Reframe Lifetime" ($100 one-time).
export async function GET(req: NextRequest) {
  const base = process.env.POLAR_CHECKOUT_URL;
  if (!base) return NextResponse.redirect(new URL("/paywall?error=checkout", req.url));
  const url = new URL(base);
  const u = await currentUser();
  const email = u?.email ?? req.nextUrl.searchParams.get("email");
  if (email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) url.searchParams.set("customer_email", email);
  return NextResponse.redirect(url);
}
