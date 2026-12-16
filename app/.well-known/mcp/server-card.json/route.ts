import { card } from "@/lib/mcp";

export const dynamic = "force-static";
export function GET() {
  return Response.json(card, { headers: {
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=3600",
  } });
}
