"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import {
  apiAssignTicket,
  apiGetTechnicians,
  apiGetTicketDetail,
  apiUpdateTicketStatus,
  ApiRequestError,
} from "@/client/api";
import { useAuth } from "@/client/auth-context";
import {
  CategoryBadge,
  PriorityBadge,
  StatusBadge,
} from "@/components/StatusBadge";
import { TicketTimeline } from "@/components/TicketTimeline";
import {
  formatVietnamTime,
  PRIORITY_LABELS,
  TICKET_PRIORITIES,
} from "@/lib/constants";
import type {
  TechnicianOption,
  TicketDetail,
  TicketPriority,
} from "@/types";

export default function TicketDetailPage() {
  const { user } = useAuth();
  const params = useParams<{ id: string }>();
  const ticketId = Number(params.id);

  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [technicians, setTechnicians] = useState<TechnicianOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  const [selectedTechId, setSelectedTechId] = useState<string>("");
  const [selectedPriority, setSelectedPriority] =
    useState<TicketPriority>("NORMAL");
  const [resolutionInput, setResolutionInput] = useState<string>("");
  const [closeNoteInput, setCloseNoteInput] = useState<string>("");

  const [actionLoading, setActionLoading] = useState(false);
  const actionLoadingRef = useRef(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [staleConflict, setStaleConflict] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!Number.isInteger(ticketId) || ticketId <= 0) {
      setPageError("Mã yêu cầu hỗ trợ không hợp lệ.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setPageError(null);
    setStaleConflict(false);
    setActionError(null);
    try {
      const detail = await apiGetTicketDetail(ticketId);
      setTicket(detail);
      setSelectedTechId(detail.technician ? String(detail.technician.id) : "");
      setSelectedPriority(detail.priority);

      if (user?.role === "ADMIN") {
        const techList = await apiGetTechnicians();
        setTechnicians(techList);
        if (!detail.technician && techList.length > 0) {
          setSelectedTechId(String(techList[0].id));
        }
      }
    } catch (err) {
      setPageError(
        err instanceof ApiRequestError
          ? err.message
          : "Không thể tải thông tin chi tiết yêu cầu."
      );
    } finally {
      setLoading(false);
    }
  }, [ticketId, user?.role]);

  useEffect(() => {
    if (user) {
      void loadDetail();
    }
  }, [user, loadDetail]);

  if (!user) return null;

  function handleActionApiError(err: unknown, fallbackMessage: string) {
    if (err instanceof ApiRequestError) {
      setActionError(err.message);
      setStaleConflict(err.code === "CONFLICT_STALE_DATA");
    } else {
      setActionError(fallbackMessage);
      setStaleConflict(false);
    }
  }

  async function handleAssignSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ticket || actionLoadingRef.current) return;
    setActionError(null);
    setStaleConflict(false);
    setActionSuccess(null);

    const techNum = Number(selectedTechId);
    if (!Number.isInteger(techNum) || techNum <= 0) {
      setActionError("Vui lòng chọn kỹ thuật viên phụ trách.");
      return;
    }

    actionLoadingRef.current = true;
    setActionLoading(true);
    try {
      const updated = await apiAssignTicket(ticket.id, {
        technicianId: techNum,
        priority: selectedPriority,
        expectedVersion: ticket.version,
      });
      setTicket(updated);
      setActionSuccess("Đã lưu thông tin phân công và mức độ ưu tiên.");
    } catch (err) {
      handleActionApiError(err, "Không thể phân công kỹ thuật viên.");
    } finally {
      actionLoadingRef.current = false;
      setActionLoading(false);
    }
  }

  async function handleStartProcessing() {
    if (!ticket || actionLoadingRef.current) return;
    setActionError(null);
    setStaleConflict(false);
    setActionSuccess(null);
    actionLoadingRef.current = true;
    setActionLoading(true);

    try {
      const updated = await apiUpdateTicketStatus(ticket.id, {
        status: "IN_PROGRESS",
        expectedVersion: ticket.version,
      });
      setTicket(updated);
      setActionSuccess("Đã chuyển yêu cầu sang trạng thái Đang xử lý.");
    } catch (err) {
      handleActionApiError(err, "Không thể cập nhật trạng thái.");
    } finally {
      actionLoadingRef.current = false;
      setActionLoading(false);
    }
  }

  async function handleResolveSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ticket || actionLoadingRef.current) return;
    setActionError(null);
    setStaleConflict(false);
    setActionSuccess(null);

    if (!resolutionInput.trim()) {
      setActionError(
        "Vui lòng nhập nội dung kết quả xử lý trước khi hoàn thành."
      );
      return;
    }

    actionLoadingRef.current = true;
    setActionLoading(true);
    try {
      const updated = await apiUpdateTicketStatus(ticket.id, {
        status: "RESOLVED",
        note: resolutionInput.trim(),
        expectedVersion: ticket.version,
      });
      setTicket(updated);
      setResolutionInput("");
      setActionSuccess("Đã ghi nhận kết quả và hoàn thành xử lý sự cố.");
    } catch (err) {
      handleActionApiError(err, "Không thể hoàn thành xử lý yêu cầu.");
    } finally {
      actionLoadingRef.current = false;
      setActionLoading(false);
    }
  }

  async function handleCloseTicket(e: FormEvent) {
    e.preventDefault();
    if (!ticket || !user || actionLoadingRef.current) return;
    setActionError(null);
    setStaleConflict(false);
    setActionSuccess(null);

    const trimmedNote = closeNoteInput.trim();
    if (user.role === "ADMIN" && trimmedNote.length < 5) {
      setActionError(
        "Quản trị viên đóng thay khách hàng bắt buộc nhập lý do tối thiểu 5 ký tự."
      );
      return;
    }

    actionLoadingRef.current = true;
    setActionLoading(true);
    try {
      const updated = await apiUpdateTicketStatus(ticket.id, {
        status: "CLOSED",
        ...(trimmedNote ? { note: trimmedNote } : {}),
        expectedVersion: ticket.version,
      });
      setTicket(updated);
      setCloseNoteInput("");
      setActionSuccess(
        user.role === "ADMIN"
          ? "Đã ghi nhận quản trị viên đóng phiếu thay khách hàng."
          : "Đã xác nhận nghiệm thu và đóng yêu cầu hỗ trợ."
      );
    } catch (err) {
      handleActionApiError(err, "Không thể đóng yêu cầu hỗ trợ.");
    } finally {
      actionLoadingRef.current = false;
      setActionLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-20">
        <div className="flex items-center gap-2.5 text-sm font-medium text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          <span>Đang tải thông tin yêu cầu...</span>
        </div>
      </div>
    );
  }

  if (pageError || !ticket) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h1 className="mt-3 text-lg font-bold text-slate-900">
          Không thể truy cập yêu cầu hỗ trợ
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {pageError ||
            "Yêu cầu không tồn tại hoặc không thuộc phạm vi quyền xem của bạn."}
        </p>
        <Link
          href="/tickets"
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại danh sách yêu cầu</span>
        </Link>
      </div>
    );
  }

  const canAdminAssign =
    user.role === "ADMIN" &&
    ticket.status !== "RESOLVED" &&
    ticket.status !== "CLOSED";

  const canTechStart =
    user.role === "TECHNICIAN" &&
    ticket.technician?.id === user.id &&
    ticket.status === "ASSIGNED";

  const canTechResolve =
    user.role === "TECHNICIAN" &&
    ticket.technician?.id === user.id &&
    ticket.status === "IN_PROGRESS";

  const canConfirmClose =
    ticket.status === "RESOLVED" &&
    (user.role === "ADMIN" ||
      (user.role === "CUSTOMER" && ticket.customer.id === user.id));

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/tickets"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại danh sách yêu cầu</span>
        </Link>

        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-blue-700">
            {ticket.code}
          </span>
          <StatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
          <CategoryBadge category={ticket.category} />
        </div>

        <h1 className="mt-2.5 text-2xl font-bold text-slate-900">
          {ticket.title}
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">
              Mô tả chi tiết sự cố
            </h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
              {ticket.description}
            </p>
          </section>

          {ticket.resolutionNote && (
            <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 shadow-xs">
              <div className="flex items-center gap-2 text-emerald-800">
                <FileCheck2 className="h-5 w-5 text-emerald-600" />
                <h2 className="text-base font-bold">
                  Kết quả xử lý của Kỹ thuật viên
                </h2>
              </div>
              <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-emerald-950">
                {ticket.resolutionNote}
              </p>
              {ticket.resolvedAt && (
                <div className="mt-2 text-xs text-emerald-700">
                  Hoàn thành lúc: {formatVietnamTime(ticket.resolvedAt)}
                </div>
              )}
            </section>
          )}

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">
              Lịch sử xử lý (Timeline)
            </h2>
            <div className="mt-4">
              <TicketTimeline events={ticket.events} />
            </div>
          </section>
        </div>

        <div className="space-y-6 lg:col-span-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">
              Thao tác xử lý
            </h2>

            {actionError && (
              <div
                role="alert"
                className="mt-3 space-y-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{actionError}</span>
                </div>
                {staleConflict && (
                  <button
                    type="button"
                    onClick={() => void loadDetail()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Tải lại dữ liệu mới nhất</span>
                  </button>
                )}
              </div>
            )}

            {actionSuccess && (
              <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{actionSuccess}</span>
              </div>
            )}

            <div className="mt-4 space-y-4">
              {ticket.status === "CLOSED" && (
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                  <div>
                    <div className="font-semibold text-slate-800">
                      Yêu cầu đã đóng hoàn tất
                    </div>
                    <p className="mt-0.5">
                      Phiếu yêu cầu này đã kết thúc vòng đời xử lý và không thể
                      chỉnh sửa thêm.
                    </p>
                  </div>
                </div>
              )}

              {canAdminAssign && (
                <form onSubmit={handleAssignSubmit} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="technicianId"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Kỹ thuật viên phụ trách
                    </label>
                    <select
                      id="technicianId"
                      value={selectedTechId}
                      onChange={(e) => setSelectedTechId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                    >
                      <option value="">-- Chọn kỹ thuật viên --</option>
                      {technicians.map((tech) => (
                        <option key={tech.id} value={tech.id}>
                          {tech.fullName} ({tech.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="priority"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Mức độ ưu tiên (chọn thủ công)
                    </label>
                    <select
                      id="priority"
                      value={selectedPriority}
                      onChange={(e) =>
                        setSelectedPriority(e.target.value as TicketPriority)
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                    >
                      {TICKET_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {PRIORITY_LABELS[p]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {actionLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserCheck className="h-4 w-4" />
                    )}
                    <span>
                      {ticket.technician ? "Lưu điều chuyển" : "Lưu phân công"}
                    </span>
                  </button>
                </form>
              )}

              {canTechStart && (
                <div className="space-y-3">
                  <p className="text-xs leading-relaxed text-slate-600">
                    Yêu cầu này đã được giao cho bạn. Bấm nút bên dưới để xác
                    nhận tiếp nhận và bắt đầu khắc phục sự cố.
                  </p>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => void handleStartProcessing()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {actionLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    <span>Bắt đầu xử lý</span>
                  </button>
                </div>
              )}

              {canTechResolve && (
                <form
                  onSubmit={handleResolveSubmit}
                  noValidate
                  className="space-y-3"
                >
                  <div>
                    <label
                      htmlFor="resolutionNote"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Nội dung kết quả xử lý{" "}
                      <span className="text-rose-600">*</span>
                    </label>
                    <textarea
                      id="resolutionNote"
                      rows={4}
                      maxLength={2000}
                      value={resolutionInput}
                      onChange={(e) => {
                        setResolutionInput(e.target.value);
                        if (actionError) setActionError(null);
                      }}
                      placeholder="Nhập nguyên nhân và biện pháp kỹ thuật đã thực hiện..."
                      className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {actionLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    <span>Hoàn thành xử lý</span>
                  </button>
                </form>
              )}

              {canConfirmClose && user.role === "CUSTOMER" && (
                <form onSubmit={handleCloseTicket} className="space-y-3">
                  <p className="text-xs leading-relaxed text-slate-600">
                    Kỹ thuật viên đã báo cáo khắc phục xong sự cố. Vui lòng kiểm
                    tra dịch vụ và xác nhận nghiệm thu để đóng phiếu.
                  </p>
                  <div>
                    <label
                      htmlFor="customerCloseNote"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Ghi chú nghiệm thu (tùy chọn)
                    </label>
                    <textarea
                      id="customerCloseNote"
                      rows={2}
                      maxLength={500}
                      value={closeNoteInput}
                      onChange={(e) => setCloseNoteInput(e.target.value)}
                      placeholder="Ví dụ: Mạng đã hoạt động ổn định..."
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {actionLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    <span>Xác nhận đóng yêu cầu</span>
                  </button>
                </form>
              )}

              {canConfirmClose && user.role === "ADMIN" && (
                <form
                  onSubmit={handleCloseTicket}
                  noValidate
                  className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5"
                >
                  <div className="flex items-start gap-2 text-xs text-amber-900">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <div className="font-semibold">
                        Đóng phiếu thay khách hàng (Quản trị viên)
                      </div>
                      <p className="mt-0.5 text-amber-800">
                        Thao tác này lưu rõ tác nhân Quản trị viên và lý do đóng
                        thay, phân biệt với khách hàng tự nghiệm thu.
                      </p>
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="adminCloseReason"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Lý do quản trị viên đóng thay{" "}
                      <span className="text-rose-600">*</span>
                    </label>
                    <textarea
                      id="adminCloseReason"
                      rows={3}
                      maxLength={500}
                      value={closeNoteInput}
                      onChange={(e) => {
                        setCloseNoteInput(e.target.value);
                        if (actionError) setActionError(null);
                      }}
                      placeholder="Ví dụ: Khách hàng đã xác nhận dịch vụ ổn định qua điện thoại..."
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={actionLoading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {actionLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    <span>Xác nhận đóng thay khách hàng</span>
                  </button>
                </form>
              )}

              {ticket.status !== "CLOSED" &&
                !canAdminAssign &&
                !canTechStart &&
                !canTechResolve &&
                !canConfirmClose && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50/70 p-4 text-xs text-blue-800">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                    <div>
                      <div className="font-semibold">Đang trong tiến trình</div>
                      <p className="mt-0.5 text-blue-700">
                        {ticket.status === "RESOLVED"
                          ? "Đang chờ khách hàng xác nhận nghiệm thu hoặc quản trị viên xử lý đóng phiếu."
                          : "Yêu cầu đang được bộ phận chuyên trách tiếp nhận và xử lý."}
                      </p>
                    </div>
                  </div>
                )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">
              Thông tin phiếu yêu cầu
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-2 border-b border-slate-100 pb-2.5">
                <dt className="text-slate-500">Khách hàng</dt>
                <dd className="text-right font-medium text-slate-900">
                  <div>{ticket.customer.fullName}</div>
                  {ticket.customer.email && (
                    <div className="text-xs font-normal text-slate-500">
                      {ticket.customer.email}
                    </div>
                  )}
                </dd>
              </div>

              {ticket.contactPhone && (
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <dt className="text-slate-500">SĐT liên hệ</dt>
                  <dd className="text-right font-mono text-xs font-medium text-slate-800">
                    {ticket.contactPhone}
                  </dd>
                </div>
              )}

              {ticket.serviceAddress && (
                <div className="flex justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <dt className="text-slate-500">Địa chỉ sự cố</dt>
                  <dd className="max-w-[60%] text-right text-xs font-medium text-slate-800">
                    {ticket.serviceAddress}
                  </dd>
                </div>
              )}

              <div className="flex justify-between gap-2 border-b border-slate-100 pb-2.5">
                <dt className="text-slate-500">Kỹ thuật viên</dt>
                <dd className="text-right font-medium text-slate-900">
                  {ticket.technician ? (
                    <>
                      <div>{ticket.technician.fullName}</div>
                      {ticket.technician.email && (
                        <div className="text-xs font-normal text-slate-500">
                          {ticket.technician.email}
                        </div>
                      )}
                    </>
                  ) : (
                    <span className="italic text-slate-400">
                      Chưa phân công
                    </span>
                  )}
                </dd>
              </div>

              <div className="flex justify-between gap-2 border-b border-slate-100 pb-2.5">
                <dt className="text-slate-500">Ngày tiếp nhận</dt>
                <dd className="font-medium text-slate-800">
                  {formatVietnamTime(ticket.createdAt)}
                </dd>
              </div>

              <div className="flex justify-between gap-2 border-b border-slate-100 pb-2.5">
                <dt className="text-slate-500">Cập nhật cuối</dt>
                <dd className="font-medium text-slate-800">
                  {formatVietnamTime(ticket.updatedAt)}
                </dd>
              </div>

              <div className="flex justify-between gap-2 border-b border-slate-100 pb-2.5">
                <dt className="text-slate-500">Hoàn thành xử lý</dt>
                <dd className="font-medium text-slate-800">
                  {formatVietnamTime(ticket.resolvedAt)}
                </dd>
              </div>

              <div className="flex justify-between gap-2 border-b border-slate-100 pb-2.5">
                <dt className="text-slate-500">Thời điểm đóng</dt>
                <dd className="font-medium text-slate-800">
                  {formatVietnamTime(ticket.closedAt)}
                </dd>
              </div>

              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Phiên bản dữ liệu</dt>
                <dd className="font-mono text-xs font-medium text-slate-600">
                  v{ticket.version}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
