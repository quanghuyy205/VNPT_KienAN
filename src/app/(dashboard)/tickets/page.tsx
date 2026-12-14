"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Filter,
  Loader2,
  PlusCircle,
  RefreshCw,
  Search,
  Ticket as TicketIcon,
} from "lucide-react";
import { apiGetTickets, ApiRequestError } from "@/client/api";
import { useAuth } from "@/client/auth-context";
import {
  CategoryBadge,
  PriorityBadge,
  StatusBadge,
} from "@/components/StatusBadge";
import {
  formatVietnamTime,
  STATUS_LABELS,
  TICKET_STATUSES,
} from "@/lib/constants";
import type { TicketListItem } from "@/types";

function TicketListContent() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialStatus = searchParams.get("status") || "";
  const initialQuery = searchParams.get("q") || "";

  const [qInput, setQInput] = useState(initialQuery);
  const [appliedQuery, setAppliedQuery] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState(initialStatus);

  const [tickets, setTickets] = useState<TicketListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const s = searchParams.get("status") || "";
    const q = searchParams.get("q") || "";
    setStatusFilter(s);
    setQInput(q);
    setAppliedQuery(q);
  }, [searchParams]);

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiGetTickets({
        q: appliedQuery,
        status: statusFilter,
      });
      setTickets(data);
    } catch (err) {
      setError(
        err instanceof ApiRequestError
          ? err.message
          : "Không thể tải danh sách yêu cầu hỗ trợ."
      );
    } finally {
      setLoading(false);
    }
  }, [appliedQuery, statusFilter]);

  useEffect(() => {
    void fetchTickets();
  }, [fetchTickets]);

  function syncUrl(nextQ: string, nextStatus: string) {
    const params = new URLSearchParams();
    if (nextQ.trim()) params.set("q", nextQ.trim());
    if (nextStatus.trim()) params.set("status", nextStatus.trim());
    const qs = params.toString();
    router.replace(`/tickets${qs ? `?${qs}` : ""}`);
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = qInput.trim();
    setAppliedQuery(trimmed);
    syncUrl(trimmed, statusFilter);
  }

  function handleStatusChange(nextStatus: string) {
    const trimmed = qInput.trim();
    setAppliedQuery(trimmed);
    setStatusFilter(nextStatus);
    syncUrl(trimmed, nextStatus);
  }

  function handleResetFilters() {
    setQInput("");
    setAppliedQuery("");
    setStatusFilter("");
    router.replace("/tickets");
  }

  if (!user) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Danh sách yêu cầu hỗ trợ
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Tra cứu, lọc trạng thái và theo dõi tiến độ xử lý từng phiếu yêu cầu
            kỹ thuật.
          </p>
        </div>

        {user.role === "CUSTOMER" && (
          <Link
            href="/tickets/new"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Tạo yêu cầu mới</span>
          </Link>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <form onSubmit={handleSearchSubmit} className="flex flex-1 gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={qInput}
                onChange={(e) => setQInput(e.target.value)}
                placeholder="Tìm theo mã phiếu (TK-000001) hoặc tiêu đề sự cố..."
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-3 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="shrink-0 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              Tìm kiếm
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Filter className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                aria-label="Lọc theo trạng thái"
                value={statusFilter}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white py-2.5 pr-8 pl-9 text-sm font-medium text-slate-700 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
              >
                <option value="">Tất cả trạng thái</option>
                {TICKET_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>

            {(appliedQuery || statusFilter) && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
              >
                Xóa lọc
              </button>
            )}

            <button
              type="button"
              onClick={() => void fetchTickets()}
              title="Làm mới danh sách"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" />
              <span className="hidden sm:inline">Làm mới</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
              <span>Đang tải danh sách yêu cầu...</span>
            </div>
          </div>
        ) : tickets.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <TicketIcon className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-semibold text-slate-900">
              Không tìm thấy yêu cầu phù hợp
            </h3>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              {appliedQuery || statusFilter
                ? "Hãy thử thay đổi từ khóa tìm kiếm hoặc xóa bộ lọc trạng thái."
                : "Hiện chưa có yêu cầu hỗ trợ kỹ thuật nào trong phạm vi hiển thị."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-5 py-3.5">Mã phiếu</th>
                  <th className="px-5 py-3.5">Tiêu đề sự cố</th>
                  <th className="px-5 py-3.5">Danh mục</th>
                  <th className="px-5 py-3.5">Khách hàng</th>
                  <th className="px-5 py-3.5">Kỹ thuật viên</th>
                  <th className="px-5 py-3.5">Ưu tiên</th>
                  <th className="px-5 py-3.5">Trạng thái</th>
                  <th className="px-5 py-3.5">Tiếp nhận</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {tickets.map((t) => (
                  <tr key={t.id} className="transition hover:bg-slate-50/80">
                    <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-semibold text-blue-700">
                      <Link
                        href={`/tickets/${t.id}`}
                        className="hover:underline"
                      >
                        {t.code}
                      </Link>
                    </td>
                    <td className="max-w-xs px-5 py-4 font-medium text-slate-900">
                      <Link
                        href={`/tickets/${t.id}`}
                        className="line-clamp-2 hover:text-blue-700"
                      >
                        {t.title}
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <CategoryBadge category={t.category} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                      {t.customer.fullName}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                      {t.technician ? (
                        <span className="font-medium text-slate-800">
                          {t.technician.fullName}
                        </span>
                      ) : (
                        <span className="italic text-slate-400">
                          Chưa phân công
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <PriorityBadge priority={t.priority} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                      {formatVietnamTime(t.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function TicketsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16">
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            <span>Đang tải danh sách...</span>
          </div>
        </div>
      }
    >
      <TicketListContent />
    </Suspense>
  );
}
