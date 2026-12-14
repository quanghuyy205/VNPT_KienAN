import { Phone, Tv, Wifi, Wrench } from "lucide-react";
import {
  CATEGORY_LABELS,
  PRIORITY_BADGE_CLASSES,
  PRIORITY_LABELS,
  STATUS_BADGE_CLASSES,
  STATUS_LABELS,
} from "@/lib/constants";
import type { TicketCategory, TicketPriority, TicketStatus } from "@/types";

export function StatusBadge({ status }: { status: TicketStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE_CLASSES[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TicketPriority }) {
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${PRIORITY_BADGE_CLASSES[priority]}`}
    >
      {PRIORITY_LABELS[priority]}
    </span>
  );
}

export function CategoryBadge({ category }: { category: TicketCategory }) {
  const Icon =
    category === "INTERNET"
      ? Wifi
      : category === "TV"
      ? Tv
      : category === "PHONE"
      ? Phone
      : Wrench;

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
      <Icon className="h-3.5 w-3.5 text-blue-600" />
      {CATEGORY_LABELS[category]}
    </span>
  );
}
