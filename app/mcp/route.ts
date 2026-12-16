import { guide, tool } from "@/lib/discovery";
import { initialization } from "@/lib/mcp";
import { SITE } from "@/lib/site";
import { z } from "zod";

const requestSchema = z.object({
  jsonrpc: z.literal("2.0"),
  id: z.union([z.string(), z.number().int()]).optional(),
  method: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
});
const call = z.object({
  name: z.literal(tool.name),
  arguments: z.strictObject({}).optional(),
});

// Stateless Streamable HTTP. There are no sessions or server-initiated events.
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== SITE) return new Response(null, { status: 403 });
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json")
    return new Response(null, { status: 415 });
  const version = request.headers.get("mcp-protocol-version");
  if (version && version !== initialization.protocolVersion)
    return new Response(null, { status: 400 });

  let id: string | number | null = null;
  const error = (code: number, message: string, status = 200) =>
    Response.json({ jsonrpc: "2.0", id, error: { code, message } }, { status });
  let body;
  try {
    body = await request.json();
  } catch {
    return error(-32700, "Parse error", 400);
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return error(-32600, "Invalid request", 400);
  const rpc = parsed.data;
  if (rpc.id === undefined) return new Response(null, { status: 202 });
  id = rpc.id;
  const reply = (result: unknown) => Response.json({ jsonrpc: "2.0", id, result });
  switch (rpc.method) {
    case "initialize": return reply(initialization);
    case "ping": return reply({});
    case "tools/list": return reply({ tools: [tool] });
    case "tools/call": return call.safeParse(rpc.params).success
      ? reply(guide()) : error(-32602, "Unknown tool or invalid arguments");
    default: return error(-32601, "Method not found");
  }
}
