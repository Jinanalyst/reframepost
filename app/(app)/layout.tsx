import { requireUser } from "@/lib/session";
import Workspace from "@/components/Workspace";

export const dynamic = "force-dynamic";

// Signed-in users only. Free users see Today, Results and Business Profile; each paid page calls requirePaidUser itself.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  return <Workspace user={await requireUser()}>{children}</Workspace>;
}
