/** Founder launch offer: $100 list price, 60% off with a Polar discount code (first 50 buyers). */
export const FOUNDER_CODE = "FOUNDER60";
export const FOUNDER_PRICE = 40;
export const LIST_PRICE = 100;

export default function FounderPrice() {
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <span className="text-lg font-semibold">Lifetime</span>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">First 50 founders only</span>
      </div>
      <div className="mt-4 flex items-baseline gap-3">
        <span className="font-display text-6xl font-bold tracking-tight sm:text-7xl">${FOUNDER_PRICE}</span>
        <s className="font-display text-2xl font-semibold text-muted">${LIST_PRICE}</s>
        <span className="text-base text-muted">one-time</span>
      </div>
      <div className="mt-6 flex items-center justify-between gap-4 rounded-xl border border-dashed border-[#1d3fbf] bg-[#eef1fb] px-5 py-3.5">
        <div className="text-sm leading-snug">
          <div>Use code at checkout</div>
          <div className="text-muted">60% off · 50 uses total</div>
        </div>
        <code className="font-mono text-xl font-bold tracking-wide text-[#1d3fbf] sm:text-2xl">{FOUNDER_CODE}</code>
      </div>
      <p className="mt-5 text-xs text-muted">Only 50 founder seats. After that, it&rsquo;s ${LIST_PRICE}.</p>
    </>
  );
}

/** Checkout button styling from the founder-offer design: full width, 10px radius, deep blue. */
export const checkoutBtn =
  "mt-6 flex w-full items-center justify-center rounded-[10px] bg-[#1d3fbf] px-6 py-4 text-base font-semibold text-white transition hover:bg-[#1a37a8] disabled:cursor-not-allowed disabled:opacity-50";
