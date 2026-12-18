import DraftLab from "@/components/DraftLab";
import { requirePaidUser } from "@/lib/session";

export const metadata = { title: "Hook Lab — Reframe" };

export default async function HookLabPage() {
  await requirePaidUser();
  return (
    <>
      <h1 className="text-[34px] leading-tight">Hook Lab</h1>
      <p className="mt-2 max-w-2xl text-muted">Paste a LinkedIn draft or tweet to check your writing, compare openings and edit the full post. No connected account needed.</p>
      <DraftLab />
    </>
  );
}
