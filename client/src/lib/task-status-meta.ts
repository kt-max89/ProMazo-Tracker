import { Clock, AlertCircle, Flag, CheckCircle2 } from "lucide-react";

export const STATUSES = [
  {
    value: "not_started",
    label: "Not started",
    icon: Clock,
    badgeColor: "border-slate-300 bg-slate-100/80 text-slate-700 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-300",
    columnBg: "bg-card/85 dark:bg-card/90",
    columnBorder: "border-border",
    headerColor: "text-slate-600 dark:text-slate-400",
  },
  {
    value: "in_progress",
    label: "In progress",
    icon: AlertCircle,
    badgeColor: "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
    columnBg: "bg-card/85 dark:bg-card/90",
    columnBorder: "border-border",
    headerColor: "text-blue-700 dark:text-blue-400",
  },
  {
    value: "needs_review",
    label: "Needs review",
    icon: Flag,
    badgeColor: "border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300",
    columnBg: "bg-card/85 dark:bg-card/90",
    columnBorder: "border-border",
    headerColor: "text-purple-700 dark:text-purple-400",
  },
  {
    value: "done",
    label: "Done",
    icon: CheckCircle2,
    badgeColor: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
    columnBg: "bg-card/85 dark:bg-card/90",
    columnBorder: "border-border",
    headerColor: "text-green-700 dark:text-green-400",
  },
] as const;

export type StatusValue = (typeof STATUSES)[number]["value"];

export function statusMeta(value: string) {
  return STATUSES.find(s => s.value === value) ?? STATUSES[0];
}
