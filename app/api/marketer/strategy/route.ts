import { NextResponse } from "next/server";
import { route, tzOf } from "@/lib/marketer/http";
import { generateStrategy } from "@/lib/marketer/server";

export const maxDuration = 120;
export const POST = route(async (u) => NextResponse.json(await generateStrategy(u.id, tzOf(u))), { ai: true });
