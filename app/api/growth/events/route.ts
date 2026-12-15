import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { events } from "@/lib/growth";
import { digest, token, links, facts } from "@/lib/growth-db";
import { timingSafeEqual } from "node:crypto";
const schema = z
  .object({
    link: z.uuid(),
    event: z.enum(events),
    eventId: z.uuid(),
    visitorId: z.uuid(),
  })
  .strict();
export async function POST(req: Request) {
  const data = schema.safeParse(await req.json().catch(() => null));
  if (!data.success) return new Response(null, { status: 400 });
  const { link, event, eventId, visitorId } = data.data;
  const key = req.headers.get("Authorization") || "";
  if (
    !/^Bearer [a-f0-9]{64}$/.test(key) ||
    !timingSafeEqual(Buffer.from(key.slice(7)), Buffer.from(token(link)))
  )
    return new Response(null, { status: 401 });
  const [url] = await db
    .select()
    .from(links)
    .where(eq(links.id, link))
    .limit(1);
  if (!url) return new Response(null, { status: 404 });
  const id = digest("event", url.userId, eventId);
  await db
    .insert(facts)
    .values({
      id,
      userId: url.userId,
      linkId: url.id,
      kind: event,
      amount: 1,
      visitor: digest("visitor", url.userId, visitorId),
      at: new Date(),
    })
    .onDuplicateKeyUpdate({ set: { id } });
  return new Response(null, { status: 204 });
}
