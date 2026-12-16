import { NextRequest, NextResponse } from "next/server";
import { markdown } from "./lib/discovery";
import { SITE } from "./lib/site";

function prefersMarkdown(accept: string) {
  const quality = new Map<string, number>();
  for (const item of accept.toLowerCase().split(",")) {
    const [type, ...params] = item.split(";").map(s => s.trim());
    const q = params.find(p => p.startsWith("q="));
    quality.set(type, q ? Number(q.slice(2)) : 1);
  }
  const md = quality.get("text/markdown") ?? 0;
  return md > 0 && md >= (quality.get("text/html") ?? 0);
}

export function middleware(request: NextRequest) {
  const useMarkdown = ["GET", "HEAD"].includes(request.method) &&
    !request.headers.has("rsc") && prefersMarkdown(request.headers.get("accept") ?? "");
  const response = useMarkdown
    ? new NextResponse(request.method === "HEAD" ? null : markdown, {
        headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "no-store" },
      })
    : NextResponse.next();
  response.headers.set("Link", `<${SITE}/index.md>; rel="alternate"; type="text/markdown", <${SITE}/llms.txt>; rel="describedby"; type="text/plain"`);
  response.headers.append("Vary", "Accept, RSC");
  return response;
}

export const config = { matcher: "/" };
