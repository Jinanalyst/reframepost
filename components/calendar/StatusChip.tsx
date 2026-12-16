import { STATUS_LABEL, type DisplayStatus } from "@/lib/calendar/core";

export const STATUS_STYLE: Record<DisplayStatus, string> = {
  draft: "bg-black/5 text-muted",
  awaiting_approval: "bg-amber-50 text-amber-800",
  scheduled: "bg-blue-50 text-brand",
  manual_due: "bg-violet-100 text-violet-800",
  publishing: "bg-amber-100 text-amber-900",
  published: "bg-green-50 text-green-800",
  failed: "bg-red-50 text-red-700",
  cancelled: "bg-black/5 text-muted line-through",
};

export function StatusChip({ status, className = "" }: { status: DisplayStatus; className?: string }) {
  return <span className={`chip !px-2.5 !py-0.5 ${STATUS_STYLE[status]} ${className}`}>{STATUS_LABEL[status]}</span>;
}
