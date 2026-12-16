import { requirePaidUser } from "@/lib/session";
import Workspace from "@/components/Workspace";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  return <Workspace user={await requirePaidUser()}>{children}</Workspace>;
}
