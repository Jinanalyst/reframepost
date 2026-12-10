import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/session";
import { canUseAutopilot, KINDS } from "@/lib/autopilot/core";
import { ImageInputError } from "@/lib/image-check";
import * as ap from "@/lib/autopilot/server";
import { writePosts } from "@/lib/autopilot/generate";
import { db, schema } from "@/lib/db";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // "Write 30 posts" waits on the AI

// X Autopilot API. Admin only: everyone else, signed in or not, gets the same 404 as a missing route.
const notFound = () => NextResponse.json({ error: "Not found" }, { status: 404 });
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
async function gate() {
  const u = await currentUser();
  return canUseAutopilot(u) ? u! : null;
}

const Id = z.string().uuid();
const Text = z.string().max(2000);
const Project = z.object({
  name: z.string().trim().min(1).max(120), website: z.string().trim().max(255), brief: z.string().trim().min(1).max(5000),
  audience: z.string().trim().max(2000), tone: z.string().trim().max(2000), neverSay: z.array(z.string().max(200)).max(50),
  statusNote: z.string().trim().max(2000), timezone: z.string().min(1).max(64), postTimes: z.array(z.string()).max(4),
  postsPerDay: z.number().int().min(1).max(4), active: z.boolean(),
});
const Candidate = z.object({
  text: Text, kind: z.enum(KINDS).optional(), date: z.string().max(20).optional(), time: z.string().max(10).optional(),
  image: z.string().max(255).optional(), error: z.string().max(200).optional(),
});
const Op = z.discriminatedUnion("op", [
  z.object({ op: z.literal("project"), id: Id.nullable(), project: Project }),
  z.object({ op: z.literal("preview"), projectId: Id, items: z.array(Candidate).max(200) }),
  z.object({ op: z.literal("generate"), projectId: Id, count: z.number().int().min(1).max(40) }),
  z.object({ op: z.literal("edit"), id: Id, text: Text }),
  z.object({ op: z.literal("approve"), ids: z.array(Id).min(1).max(200) }),
  z.object({ op: z.literal("unapprove"), id: Id }),
  z.object({ op: z.literal("delete"), id: Id }),
  z.object({ op: z.literal("redraft"), id: Id }),
  z.object({ op: z.literal("check"), id: Id, live: z.boolean(), url: z.string().max(300) }),
  z.object({ op: z.literal("move"), id: Id, local: z.string().max(20).nullable() }),
  z.object({ op: z.literal("fill"), projectId: Id }),
  z.object({ op: z.literal("pause"), paused: z.boolean() }),
  z.object({ op: z.literal("clearNotice") }),
  z.object({ op: z.literal("resetTest"), projectId: Id }),
  z.object({ op: z.literal("results") }),
]);
const SaveItem = z.object({ text: Text, kind: z.enum(KINDS), at: z.string().datetime().nullable(), file: z.number().int().min(0).max(199).nullable(), alt: z.string().max(1000) });
const Save = z.object({ op: z.literal("save"), projectId: Id, items: z.array(SaveItem).min(1).max(200) });
const ImageOp = z.object({ op: z.literal("image"), id: Id, alt: z.string().max(1000), remove: z.boolean() });

export async function POST(req: NextRequest) {
  const u = await gate();
  if (!u) return notFound();
  try {
    // Multipart: saving previewed posts with their images, or one post's image.
    if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
      const form = await req.formData();
      const payload = JSON.parse(String(form.get("payload") ?? "{}"));
      const files = form.getAll("files").filter((f): f is File => f instanceof File);
      if (payload.op === "save") {
        const p = Save.parse(payload);
        return NextResponse.json(await ap.savePosts(u.id, p.projectId, p.items, files));
      }
      const p = ImageOp.parse(payload);
      await ap.setImage(u.id, p.id, files[0] ?? null, p.alt, p.remove);
      return NextResponse.json({ ok: true });
    }
    const b = Op.parse(await req.json());
    switch (b.op) {
      case "project": return NextResponse.json({ id: await ap.saveProject(u.id, b.id, b.project) });
      case "preview": return NextResponse.json({ items: await ap.previewCandidates(u.id, b.projectId, b.items) });
      case "generate": {
        const pr = (await db.select().from(schema.autopilotProjects).where(eq(schema.autopilotProjects.id, b.projectId)).limit(1))[0];
        if (!pr || pr.userId !== u.id) return bad("Project not found.");
        const existing = (await db.select({ id: schema.autopilotPosts.id, text: schema.autopilotPosts.text }).from(schema.autopilotPosts)
          .where(eq(schema.autopilotPosts.userId, u.id)));
        const g = await writePosts(pr, b.count, existing);
        const items = await ap.previewCandidates(u.id, b.projectId, g.posts);
        return NextResponse.json({ items, dropped: g.dropped, errors: g.errors });
      }
      case "edit": await ap.editPost(u.id, b.id, b.text); break;
      case "approve": return NextResponse.json(await ap.approve(u.id, b.ids));
      case "unapprove": await ap.unapprove(u.id, b.id); break;
      case "delete": await ap.deletePost(u.id, b.id); break;
      case "redraft": await ap.backToDraft(u.id, b.id); break;
      case "check": await ap.resolveCheck(u.id, b.id, b.live, b.url); break;
      case "move": await ap.moveTo(u.id, b.id, b.local); break;
      case "fill": return NextResponse.json(await ap.fillCalendar(u.id, b.projectId));
      case "pause": await ap.setPaused(u.id, b.paused); break;
      case "clearNotice": await ap.clearNotice(u.id); break;
      case "resetTest": return NextResponse.json({ reset: await ap.resetTestPosts(u.id, b.projectId) });
      case "results": return NextResponse.json(await ap.refreshResults(u.id));
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof ap.ApError || e instanceof ImageInputError) return bad(e.message);
    if (e instanceof z.ZodError) return bad("Invalid request.");
    console.error("autopilot API error", e instanceof Error ? e.message : e);
    return bad(e instanceof Error && /Couldn't write posts/.test(e.message) ? e.message : "Server error. Please try again.", 500);
  }
}

/** A post's image, for the thumbnails in the review screen. */
export async function GET(req: NextRequest) {
  const u = await gate();
  if (!u) return notFound();
  const id = req.nextUrl.searchParams.get("image") ?? "";
  if (!Id.safeParse(id).success) return notFound();
  const img = await ap.imageBytes(u.id, id);
  if (!img) return notFound();
  return new NextResponse(new Uint8Array(img.data), { headers: { "Content-Type": img.mime, "Cache-Control": "private, max-age=60" } });
}
