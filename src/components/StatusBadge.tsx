import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { ItemStatus } from "@/lib/types";

interface StatusBadgeProps {
  status: ItemStatus;
}

const STATUS_CONFIG: Record<
  ItemStatus,
  {
    label: string;
    classes: string;
    Icon: typeof CheckCircle2;
  }
> = {
  confirmed: {
    label: "Confirmed",
    classes: "bg-green-50 text-green-800 border-green-300",
    Icon: CheckCircle2,
  },
  unclear: {
    label: "Unclear",
    classes: "bg-amber-50 text-amber-800 border-amber-300",
    Icon: AlertTriangle,
  },
  missing: {
    label: "Missing",
    classes: "bg-red-50 text-red-800 border-red-300",
    Icon: XCircle,
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const { label, classes, Icon } = STATUS_CONFIG[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-sm font-medium ${classes}`}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
