import { Activity, ArrowRight, PlusCircle, UserCheck } from "lucide-react";
import {
  formatVietnamTime,
  ROLE_LABELS,
  STATUS_LABELS,
} from "@/lib/constants";
import type { TicketEventItem } from "@/types";

export function TicketTimeline({ events }: { events: TicketEventItem[] }) {
  if (!events || events.length === 0) {
    return (
      <p className="text-sm text-slate-500">Chưa có lịch sử xử lý nào.</p>
    );
  }

  return (
    <ol className="relative ml-3 space-y-5 border-l-2 border-slate-200 py-1">
      {events.map((ev) => {
        const Icon =
          ev.eventType === "CREATED"
            ? PlusCircle
            : ev.eventType === "ASSIGNED"
            ? UserCheck
            : Activity;

        const dotColor =
          ev.eventType === "CREATED"
            ? "bg-sky-100 text-sky-700 border-sky-200"
            : ev.eventType === "ASSIGNED"
            ? "bg-indigo-100 text-indigo-700 border-indigo-200"
            : "bg-emerald-100 text-emerald-700 border-emerald-200";

        const hasStatusTransition =
          ev.fromStatus && ev.toStatus && ev.fromStatus !== ev.toStatus;
        const hasTechTransfer =
          ev.eventType === "ASSIGNED" &&
          ev.fromTechnician &&
          ev.toTechnician &&
          ev.fromTechnician.id !== ev.toTechnician.id;

        return (
          <li key={ev.id} className="ml-6">
            <span
              className={`absolute -left-3.5 flex h-7 w-7 items-center justify-center rounded-full border ${dotColor}`}
            >
              <Icon className="h-3.5 w-3.5" />
            </span>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
              {(hasStatusTransition || hasTechTransfer) && (
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                  {hasStatusTransition && ev.fromStatus && ev.toStatus && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-blue-700">
                      <span>{STATUS_LABELS[ev.fromStatus]}</span>
                      <ArrowRight className="h-3 w-3" />
                      <span>{STATUS_LABELS[ev.toStatus]}</span>
                    </span>
                  )}
                  {hasTechTransfer && ev.fromTechnician && ev.toTechnician && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-indigo-700">
                      <span>Điều chuyển: {ev.fromTechnician.fullName}</span>
                      <ArrowRight className="h-3 w-3" />
                      <span>{ev.toTechnician.fullName}</span>
                    </span>
                  )}
                </div>
              )}

              <p className="text-sm font-medium text-slate-900">{ev.note}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span className="font-semibold text-slate-700">
                  {ev.actor.fullName}
                </span>
                <span>•</span>
                <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                  {ROLE_LABELS[ev.actor.role]}
                </span>
                <span>•</span>
                <span>{formatVietnamTime(ev.createdAt)}</span>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
