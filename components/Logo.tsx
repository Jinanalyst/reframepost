import Link from "next/link";
export default function Logo({ size = 28, href = "/" }: { size?: number; href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt="" width={size + 6} height={size + 6} />
      <span>Re<span className="text-brand">frame</span></span>
    </Link>
  );
}
