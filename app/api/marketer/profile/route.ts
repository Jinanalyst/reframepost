import { NextResponse } from "next/server";
import { z } from "zod";
import { body, fail, route } from "@/lib/marketer/http";
import { saveProfile } from "@/lib/marketer/server";
import { channelName } from "@/lib/marketer/core";

const Profile = z.object({
  businessName: z.string().trim().max(500),
  website: z.string().trim().max(500),
  industry: z.string().trim().max(500).optional(),
  painPoints: z.string().trim().max(500).optional(),
  competitors: z.string().trim().max(500).optional(),
  callToAction: z.string().trim().max(500).optional(),
  weeklyFrequency: z.string().trim().regex(/^[1-7]?$/).optional(),
  description: z.string().trim().min(20, "Describe what you sell in at least a sentence.").max(2000),
  audience: z.string().trim().min(5, "Say who it's for.").max(1500),
  goals: z.string().trim().min(5, "Add at least one goal.").max(1500),
  channels: z.array(z.string().trim().min(1).max(40)).max(10),
  differentiation: z.string().trim().max(1500),
  tone: z.string().trim().max(255),
  pastActivity: z.string().trim().max(3000),
});

export const PUT = route(async (u, req) => {
  const b = Profile.safeParse(await body(req));
  if (!b.success) return fail(b.error.issues[0]?.message ?? "Check the form.");
  await saveProfile(u.id, { ...b.data, channels: [...new Set(b.data.channels.map(channelName))] });
  return NextResponse.json({ ok: true });
}, { signedIn: true });
