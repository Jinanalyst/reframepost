import { db } from "@/lib/db";
import { eq } from "drizzle-orm";
import { digest, links, facts } from "@/lib/growth-db";
import { previewAgent } from "@/lib/growth";
export const dynamic = "force-dynamic";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const [link] = await db.select().from(links).where(eq(links.id, id)).limit(1);
  if (!link) return new Response(null, { status: 404 });
  const ua = req.headers.get("user-agent") || "";
  if (
    req.method === "GET" &&
    !previewAgent(ua) &&
    !["purpose", "sec-purpose", "x-purpose"].some((k) =>
      /preview|prefetch/i.test(req.headers.get(k) || ""),
    )
  ) {
    const ip = process.env.GROWTH_IP_HEADER
      ? req.headers.get(process.env.GROWTH_IP_HEADER)?.split(",")[0]
      : null;
    try {
      await db
        .insert(facts)
        .values({
          id: crypto.randomUUID(),
          userId: link.userId,
          linkId: link.id,
          kind: "Click",
          amount: 1,
          visitor: ip
            ? digest(
                "click",
                link.id,
                new Date().toISOString().slice(0, 10),
                ip,
                ua,
              )
            : null,
          at: new Date(),
        });
    } catch {
      console.warn("Click not recorded");
    }
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: link.destination,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex",
    },
  });
}
export const HEAD = GET;
