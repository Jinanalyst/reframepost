/** The "before/after" of Voice DNA: the same tweet as a generic AI writes it and in the user's own voice. */
export default function CompareView({ tweet, generic, voice }: { tweet: string; generic: string; voice: string }) {
  return (
    <div>
      <div className="rounded-2xl bg-bg p-4">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted">Your top post on X</div>
        <p className="mt-1.5 line-clamp-4 whitespace-pre-line break-words text-sm leading-[1.5] text-[#3F444C]">{tweet}</p>
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <section aria-label="Generic AI version" className="rounded-2xl border border-line bg-[#FAFAF8] p-5">
          <div className="flex items-center gap-2">
            <span className="chip bg-[#ECECE8] text-[#5B6068]">Generic AI</span>
            <span className="text-xs text-muted">no Voice DNA</span>
          </div>
          <p className="mt-4 whitespace-pre-line break-words text-sm leading-relaxed text-[#5B6068]">{generic}</p>
        </section>
        <section aria-label="Your voice version" className="rounded-2xl border-2 border-brand bg-white p-5 shadow-[0_8px_30px_rgba(10,102,194,0.10)]">
          <div className="flex items-center gap-2">
            <span className="chip bg-[#E8F1FB] text-brand">Your voice</span>
            <span className="text-xs text-muted">with your Voice DNA</span>
          </div>
          <p className="mt-4 whitespace-pre-line break-words text-sm leading-relaxed text-ink">{voice}</p>
        </section>
      </div>
    </div>
  );
}
