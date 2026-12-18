import Link from "next/link";

export const metadata = { title: "Today — Reframe" };
export default function Today() {
  return (
    <>
      <h1 className="text-[34px] leading-tight">Today</h1>
      <p className="mt-2 text-muted"><Link className="text-brand" href="/app/create">Create a post →</Link></p>
    </>
  );
}
