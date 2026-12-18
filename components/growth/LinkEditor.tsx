"use client";

import { useState, useTransition } from "react";
import { saveTrackingLink } from "./actions";

export function CopyLink({ url }: { url: string }) {
  const [label, setLabel] = useState("Copy link");
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <code className="min-w-0 select-all break-all">{url}</code>
      <button type="button" className="font-semibold text-brand" aria-live="polite"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setLabel("Copied");
          } catch {
            setLabel("Select the URL to copy manually");
          }
          setTimeout(() => setLabel("Copy link"), 3000);
        }}>{label}</button>
    </div>
  );
}

export default function LinkEditor({ id, title, url, campaign, suggestions = [] }: {
  id?: string; title?: string; url: string; campaign?: string; suggestions?: string[];
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  if (!open) return (
    <div className="grid justify-items-start gap-2">
      <button type="button" className={id ? "font-semibold text-brand" : "btn btn-blue"}
        onClick={() => { setOpen(true); setSaved(""); setError(""); }}>
        {id ? "Edit link" : "+ New tracking link"}
      </button>
      {saved && <div role="status">{id ? "Changes saved" : "Link created"}<CopyLink url={saved} /></div>}
    </div>
  );
  return (
    <form className="card grid gap-4 p-5 text-sm" onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      setError("");
      start(async () => {
        try {
          const result = await saveTrackingLink(form);
          if (!result.url) return setError(result.error || "Could not save link.");
          setSaved(result.url);
          setOpen(false);
        } catch {
          setError("Could not confirm the save. Refresh to check your links.");
        }
      });
    }}>
      <h3 className="text-lg">{id ? "Edit tracking link" : "New tracking link"}</h3>
      <input type="hidden" name="id" value={id || ""} />
      <fieldset disabled={pending} className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label>Link name<input className="field mt-1" name="title" defaultValue={title} placeholder="Pricing page" maxLength={200} required /></label>
        <label>UTM campaign<input className="field mt-1" name="campaign" defaultValue={campaign} placeholder="winter-launch" maxLength={80} required /></label>
        <label className="sm:col-span-2">Destination URL
          <input className="field mt-1" name="url" type="url" defaultValue={url} list={id ? undefined : "saved-sites"} maxLength={2000} required />
        </label>
        {!id && <datalist id="saved-sites">{suggestions.map(site => <option key={site} value={site} />)}</datalist>}
      </fieldset>
      <p className="text-muted">{id
        ? "Changes apply to shared links immediately. Past events stay with this link. Create a new link to measure a different campaign separately."
        : "Use an HTTPS page on any site you manage. We add LinkedIn campaign tags automatically."}</p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-blue" disabled={pending}>{pending ? "Saving…" : id ? "Save changes" : "Create link"}</button>
        <button className="btn" type="button" disabled={pending} onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}
