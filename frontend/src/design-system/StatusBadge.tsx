import type { CSSProperties } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CircleDashed,
  Radio,
  ShieldAlert,
  UserCheck,
  WifiOff,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type StatusBadgeStatus =
  | "filled"
  | "missing"
  | "conflict"
  | "needs_human"
  | "hazard"
  | "ok"
  | "offline"
  | "live";

export interface StatusBadgeProps {
  status: StatusBadgeStatus;
  label?: string;
  className?: string;
}

const STATUS_META: Record<
  StatusBadgeStatus,
  {
    defaultLabel: string;
    tokenKey: string;
    Icon: typeof CheckCircle2;
  }
> = {
  filled: { defaultLabel: "Filled", tokenKey: "filled", Icon: CheckCircle2 },
  missing: { defaultLabel: "Missing", tokenKey: "missing", Icon: CircleDashed },
  conflict: { defaultLabel: "Conflict", tokenKey: "conflict", Icon: AlertTriangle },
  needs_human: { defaultLabel: "Needs Human", tokenKey: "human", Icon: UserCheck },
  hazard: { defaultLabel: "Hazard", tokenKey: "hazard", Icon: ShieldAlert },
  ok: { defaultLabel: "OK", tokenKey: "ok", Icon: Check },
  offline: { defaultLabel: "Offline", tokenKey: "offline", Icon: WifiOff },
  live: { defaultLabel: "Live", tokenKey: "live", Icon: Radio },
};

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const { defaultLabel, tokenKey, Icon } = STATUS_META[status];
  const style: CSSProperties = {
    color: `var(--fp-status-${tokenKey})`,
    backgroundColor: `var(--fp-status-${tokenKey}-bg)`,
    borderColor: `var(--fp-status-${tokenKey}-border)`,
  };

  return (
    <span
      style={style}
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5 whitespace-nowrap",
        className
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label ?? defaultLabel}</span>
    </span>
  );
}
