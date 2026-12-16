import { NextResponse } from "next/server";
import { currentUser, hasAccess } from "@/lib/session";
import { aiConfigured } from "@/lib/ai/provider";
import { MarketerError } from "./server";

type U = NonNullable<Awaited<ReturnType<typeof currentUser>>>;
export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Paid by default. Only explicitly shared handlers accept free accounts. Turns MarketerError into its message; anything else is logged and shown as a generic error. */
export function route(fn: (u: U, req: Request) => Promise<Response>, opts: { ai?: boolean; signedIn?: boolean } = {}) {
  return async (req: Request) => {
    const u = await currentUser();
    if (!u || (!opts.signedIn && !hasAccess(u))) return fail("Get lifetime access to use the AI Marketer.", 401);
    if (opts.ai && !aiConfigured()) return fail("AI is not configured on this server.", 503);
    try {
      return await fn(u, req);
    } catch (e) {
      if (e instanceof MarketerError) return fail(e.message, e.status);
      const err = e as { code?: unknown; cause?: { code?: unknown } };
      const code = err?.code ?? err?.cause?.code; // Drizzle wraps the mysql2 error in `cause`
      console.error("marketer route failed", code ?? (e instanceof Error ? e.message : e));
      return NextResponse.json({ error: code === "ER_NO_SUCH_TABLE" ? "AI Marketer tables are missing: run migrations/0007 and 0008." : "Something went wrong on our side. Try again.", code: typeof code === "string" ? code : undefined }, { status: 500 });
    }
  };
}
export const tzOf = (u: U) => u.timezone || "UTC";
export const body = (req: Request) => req.json().catch(() => null);
