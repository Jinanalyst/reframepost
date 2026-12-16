import ProfileForm from "@/components/marketer/ProfileForm";
import { PageHead } from "@/components/marketer/shared";
import { requireAccount } from "@/lib/session";
import { EMPTY_PROFILE, profileReady } from "@/lib/marketer/core";
import { getProfile } from "@/lib/marketer/server";

export const metadata = { title: "Business Profile — AI Marketer" };

export default async function ProfilePage() {
  const u = await requireAccount();
  const profile = await getProfile(u.id);
  const first = !profileReady(profile);
  return (
    <main className="max-w-[920px] px-6 py-10 sm:px-10 lg:px-14">
      <PageHead
        eyebrow={first ? "Getting started · Your context" : "Your context"}
        title={first ? "Tell your Marketer about your business" : "Business Profile"}
        sub={first
          ? "Once. Every plan, mission and draft uses this, so you never explain your business again."
          : "Loaded into every plan, mission, chat answer and draft. Change it when your business, audience or goals change."} />
      <div className="mt-4 flex gap-4 text-sm underline">
        <a href="/dashboard/billing">Account &amp; connections</a>
        <a href="/growth?view=Voice%20DNA">Voice DNA</a>
      </div>
      <div className="mt-8"><ProfileForm initial={profile ?? EMPTY_PROFILE} first={first} /></div>
    </main>
  );
}
