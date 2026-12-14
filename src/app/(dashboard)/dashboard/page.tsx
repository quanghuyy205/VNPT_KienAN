"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  Archive,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  Inbox,
  Loader2,
  PlusCircle,
  UserCheck,
} from "lucide-react";
import {
  apiGetDashboardSummary,
  apiGetTickets,
  ApiRequestError,
} from "@/client/api";
import { useAuth } from "@/client/auth-context";
import {
  CategoryBadge,
  PriorityBadge,
  StatusBadge,
} from "@/components/StatusBadge";
import { formatVietnamTime, ROLE_LABELS } from "@/lib/constants";
import type { DashboardSummary, TicketListItem, TicketStatus } from "@/types";

export default function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [recentTickets, setRecentTickets] = useState<TicketListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadData() {
      setLoading(true);
      setError(null);
      try {
        const [sumData, ticketsData] = await Promise.all([
          apiGetDashboardSummary(),
          apiGetTickets(),
        ]);
        if (!active) return;
        setSummary(sumData);
        setRecentTickets(ticketsData.slice(0, 5));
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof ApiRequestError
            ? err.message
            : "Không thể tải dữ liệu thống kê tổng quan."
        );
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadData();
    return () => {
      active = false;
    };
  }, []);

  if (!user) return null;

  const scopeSubtitle =
    user.role === "ADMIN"
      ? "Thống kê toàn bộ yêu cầu hỗ trợ kỹ thuật trên địa bàn VNPT Kiến An – Hải Phòng."
      : user.role === "TECHNICIAN"
      ? "Thống kê các yêu cầu hỗ trợ kỹ thuật đang được phân công cho bạn."
      : "Theo dõi trạng thái xử lý các yêu cầu hỗ trợ kỹ thuật của bạn.";

  const statCards: Array<{
    title: string;
    value: number;
    href: string;
    icon: typeof ClipboardList;
    colorClass: string;
    status?: TicketStatus;
  }> = [
    {
      title: "Tổng số yêu cầu",
      value: summary?.total ?? 0,
      href: "/tickets",
      icon: ClipboardList,
      colorClass: "bg-blue-600 text-white",
    },
    {
      title: "Mới tiếp nhận",
      value: summary?.byStatus.NEW ?? 0,
      href: "/tickets?status=NEW",
      icon: Inbox,
      colorClass: "bg-sky-100 text-sky-700",
      status: "NEW",
    },
    {
      title: "Đã phân công",
      value: summary?.byStatus.ASSIGNED ?? 0,
      href: "/tickets?status=ASSIGNED",
      icon: UserCheck,
      colorClass: "bg-indigo-100 text-indigo-700",
      status: "ASSIGNED",
    },
    {
      title: "Đang xử lý",
      value: summary?.byStatus.IN_PROGRESS ?? 0,
      href: "/tickets?status=IN_PROGRESS",
      icon: Clock,
      colorClass: "bg-amber-100 text-amber-700",
      status: "IN_PROGRESS",
    },
    {
      title: "Đã xử lý",
      value: summary?.byStatus.RESOLVED ?? 0,
      href: "/tickets?status=RESOLVED",
      icon: CheckCircle2,
      colorClass: "bg-emerald-100 text-emerald-700",
      status: "RESOLVED",
    },
    {
      title: "Đã đóng",
      value: summary?.byStatus.CLOSED ?? 0,
      href: "/tickets?status=CLOSED",
      icon: Archive,
      colorClass: "bg-slate-200 text-slate-700",
      status: "CLOSED",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            <span>Vai trò: {ROLE_LABELS[user.role]}</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            Xin chào, {user.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{scopeSubtitle}</p>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          {user.role === "CUSTOMER" ? (
            <Link
              href="/tickets/new"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Tạo yêu cầu hỗ trợ</span>
            </Link>
          ) : (
            <Link
              href="/tickets"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              <span>Quản lý danh sách ticket</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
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

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16">
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            <span>Đang tải số liệu thống kê...</span>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {statCards.map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.title}
                  href={card.href}
                  className="group flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-300 hover:shadow-md"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-500 group-hover:text-blue-700">
                      {card.title}
                    </div>
                    <div className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
                      {card.value}
                    </div>
                    <div className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-blue-600">
                      <span>Xem danh sách</span>
                      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </div>
                  </div>
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl ${card.colorClass}`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                </Link>
              );
            })}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Yêu cầu hỗ trợ gần đây
                </h2>
                <p className="text-xs text-slate-500">
                  5 yêu cầu mới nhất thuộc phạm vi quản lý của bạn
                </p>
              </div>
              <Link
                href="/tickets"
                className="inline-flex items-center gap-1 text-sm font-semibold text-blue-600 hover:text-blue-700"
              >
                <span>Xem tất cả</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            {recentTickets.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500">
                Hiện chưa có yêu cầu hỗ trợ nào.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                    <tr>
                      <th className="px-6 py-3">Mã phiếu</th>
                      <th className="px-6 py-3">Tiêu đề sự cố</th>
                      <th className="px-6 py-3">Danh mục</th>
                      <th className="px-6 py-3">Ưu tiên</th>
                      <th className="px-6 py-3">Trạng thái</th>
                      <th className="px-6 py-3">Thời gian tạo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {recentTickets.map((t) => (
                      <tr
                        key={t.id}
                        className="transition hover:bg-slate-50/80"
                      >
                        <td className="whitespace-nowrap px-6 py-3.5 font-mono text-xs font-semibold text-blue-700">
                          <Link
                            href={`/tickets/${t.id}`}
                            className="hover:underline"
                          >
                            {t.code}
                          </Link>
                        </td>
                        <td className="px-6 py-3.5 font-medium text-slate-900">
                          <Link
                            href={`/tickets/${t.id}`}
                            className="line-clamp-1 hover:text-blue-700"
                          >
                            {t.title}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-6 py-3.5">
                          <CategoryBadge category={t.category} />
                        </td>
                        <td className="whitespace-nowrap px-6 py-3.5">
                          <PriorityBadge priority={t.priority} />
                        </td>
                        <td className="whitespace-nowrap px-6 py-3.5">
                          <StatusBadge status={t.status} />
                        </td>
                        <td className="whitespace-nowrap px-6 py-3.5 text-xs text-slate-500">
                          {formatVietnamTime(t.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
