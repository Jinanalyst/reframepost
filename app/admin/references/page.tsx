import { notFound } from "next/navigation";
import Link from "next/link";
import { currentUser, isAdmin } from "@/lib/session";
import { embeddingsConfigured, embedModel, isMissingTable, listReferences, type ReferencePostRow } from "@/lib/references";
import Logo from "@/components/Logo";
import { addReferenceAction, deleteReferenceAction, reembedAction, setReferenceStatusAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reference library — Reframe admin", robots: { index: false } };

const tones: Record<string, string> = { approved: "bg-green-100 text-green-800", pending: "bg-amber-100 text-amber-800", rejected: "bg-gray-100 text-gray-600" };

function Row({ r, model }: { r: ReferencePostRow; model: string }) {
  const s = r.shape;
  return (
    <li className="card p-5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`chip ${tones[r.status] ?? ""}`}>{r.status}</span>
        <span className="chip bg-gray-100">{r.kind}</span>
        <span className="chip bg-gray-100">{r.origin}</span>
        {r.embedModel !== model && <span className="chip bg-red-100 text-red-700">no embedding for {model}</span>}
        {r.sourceUrl && <a href={r.sourceUrl} target="_blank" rel="noreferrer noopener" className="text-muted underline">source</a>}
      </div>
      <p className="mt-3 font-semibold">{r.message}</p>
      {s && (
        <div className="mt-2 text-sm text-muted">
          Opens with a {s.opening}, {s.paragraphs} paragraph{s.paragraphs === 1 ? "" : "s"}, {s.length}{s.list ? ", has a list" : ""}{s.hook_alone ? ", hook on its own line" : ""}.
          <ol className="mt-1 list-decimal pl-5">{s.moves.map((m, i) => <li key={i}>{m}</li>)}</ol>
          {s.ending && <div className="mt-1">Ends: {s.ending}</div>}
        </div>
      )}
      <details className="mt-3 text-sm"><summary className="cursor-pointer text-muted">Post text (admin only, never sent to the writer)</summary><pre className="mt-2 whitespace-pre-wrap font-sans">{r.rawText}</pre></details>
      <div className="mt-4 flex flex-wrap gap-2">
        {r.status !== "approved" && <form action={setReferenceStatusAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="approved" /><button className="btn btn-dark !py-1.5 !text-xs">Approve</button></form>}
        {r.status !== "rejected" && <form action={setReferenceStatusAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="rejected" /><button className="btn !py-1.5 !text-xs">Reject</button></form>}
        <form action={deleteReferenceAction}><input type="hidden" name="id" value={r.id} /><button className="btn !py-1.5 !text-xs text-red-700">Delete</button></form>
      </div>
    </li>
  );
}

export default async function ReferencesPage({ searchParams }: { searchParams: Promise<{ msg?: string; tone?: string }> }) {
  if (!isAdmin(await currentUser())) notFound();
  const sp = await searchParams;
  const model = embedModel();
  let rows: ReferencePostRow[] = [], missing = false;
  try { rows = await listReferences(); } catch (e) { if (!isMissingTable(e)) throw e; missing = true; }
  const approved = rows.filter((r) => r.status === "approved");
  const ready = approved.filter((r) => r.embedModel === model).length;

  return (
    <main className="mx-auto max-w-4xl px-5 py-8">
      <header className="flex items-center justify-between"><Logo /><nav className="flex gap-4 text-sm text-muted"><Link href="/admin" className="hover:underline">← Admin</Link></nav></header>
      <h1 className="mt-8 font-display text-3xl font-bold">Reference library</h1>
      <p className="mt-2 text-sm text-muted">Hand-picked posts that read well. The writer only sees each post&apos;s structure card, never its words, and a draft that repeats 6 words in a row from one is written again.</p>

      {sp.msg && <div className={`card mt-6 p-4 text-sm ${sp.tone === "error" ? "border-red-300 text-red-800" : ""}`}>{sp.msg}</div>}
      {missing && <div className="card mt-6 border-red-300 p-4 text-sm text-red-800">The reference_posts table doesn&apos;t exist yet. Run <code>migrations/0009_reference_posts.sql</code> in phpMyAdmin. Generation works without it.</div>}
      {!embeddingsConfigured() && <div className="card mt-6 border-amber-300 p-4 text-sm text-amber-900">VOYAGE_API_KEY is not set, so references are never picked. Set it in Hostinger&apos;s environment variables; generation works without it.</div>}

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="card p-5"><div className="text-xs font-semibold uppercase tracking-wider text-muted">Approved</div><div className="font-display text-3xl font-bold">{approved.length}</div></div>
        <div className="card p-5"><div className="text-xs font-semibold uppercase tracking-wider text-muted">Ready to pick</div><div className="font-display text-3xl font-bold">{ready}</div><div className="text-sm text-muted">approved with a {model} embedding</div></div>
        <div className="card p-5"><div className="text-xs font-semibold uppercase tracking-wider text-muted">Pending</div><div className="font-display text-3xl font-bold">{rows.filter((r) => r.status === "pending").length}</div></div>
      </div>

      {!missing && (
        <form action={addReferenceAction} className="card mt-8 grid gap-3 p-5">
          <h2 className="text-xl">Add a post</h2>
          <textarea name="text" required minLength={80} maxLength={6000} rows={8} placeholder="Paste a LinkedIn post that reads like a person wrote it" className="w-full rounded-2xl border border-line p-3 text-sm" />
          <input name="url" type="url" placeholder="Source URL (optional)" className="w-full rounded-full border border-line px-4 py-2 text-sm" />
          <div className="flex flex-wrap items-center gap-3"><button className="btn btn-dark">Add and read its structure</button><span className="text-xs text-muted">Posts with AI-slop phrases are rejected automatically.</span></div>
        </form>
      )}
      {!missing && rows.some((r) => r.embedModel !== model) && embeddingsConfigured() && (
        <form action={reembedAction} className="mt-3"><button className="btn !text-xs">Embed posts missing a {model} vector</button></form>
      )}

      <ul className="mt-8 grid gap-4">{rows.map((r) => <Row key={r.id} r={r} model={model} />)}</ul>
    </main>
  );
}
