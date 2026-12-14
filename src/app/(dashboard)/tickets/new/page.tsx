"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Send,
  ShieldAlert,
} from "lucide-react";
import { apiCreateTicket, ApiRequestError } from "@/client/api";
import { useAuth } from "@/client/auth-context";
import { CATEGORY_LABELS, TICKET_CATEGORIES } from "@/lib/constants";
import type { TicketCategory } from "@/types";

const CATEGORY_HINTS: Record<TicketCategory, string> = {
  INTERNET: "Mất kết nối, đèn LOS đỏ, mạng chậm, cấu hình Modem Wi-Fi...",
  TV: "Không xem được kênh MyTV, lỗi đầu thu Set-top-box, lỗi điều khiển...",
  PHONE: "Điện thoại cố định IMS mất tín hiệu, không đổ chuông, nhiễu thoại...",
  OTHER: "Dây cáp chùng võng, di dời thiết bị và các yêu cầu kỹ thuật khác...",
};

export default function NewTicketPage() {
  const { user } = useAuth();
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<TicketCategory>("INTERNET");
  const [contactPhone, setContactPhone] = useState("");
  const [serviceAddress, setServiceAddress] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  if (user.role !== "CUSTOMER") {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <h1 className="text-base font-bold">
              Chức năng dành riêng cho Khách hàng
            </h1>
            <p className="mt-1 text-sm text-amber-800">
              Chỉ tài khoản Khách hàng mới được phép gửi yêu cầu hỗ trợ kỹ thuật
              mới. Vui lòng quay lại danh sách yêu cầu để xử lý công việc theo
              vai trò của bạn.
            </p>
            <Link
              href="/tickets"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-amber-700 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Quay lại danh sách yêu cầu</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    const trimmedPhone = contactPhone.trim();
    const trimmedAddress = serviceAddress.trim();

    if (trimmedTitle.length < 5 || trimmedTitle.length > 120) {
      setError("Tiêu đề sự cố bắt buộc nhập từ 5 đến 120 ký tự.");
      return;
    }

    if (trimmedDesc.length < 10 || trimmedDesc.length > 2000) {
      setError("Mô tả chi tiết sự cố bắt buộc nhập từ 10 đến 2000 ký tự.");
      return;
    }

    if (trimmedPhone && !/^[0-9+\-\s().]{8,20}$/.test(trimmedPhone)) {
      setError("Số điện thoại liên hệ phải dài 8–20 ký tự và chỉ chứa ký tự số/dấu nối.");
      return;
    }

    if (trimmedAddress.length > 200) {
      setError("Địa chỉ/khu vực sự cố không được vượt quá 200 ký tự.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const created = await apiCreateTicket({
        title: trimmedTitle,
        category,
        description: trimmedDesc,
        ...(trimmedPhone ? { contactPhone: trimmedPhone } : {}),
        ...(trimmedAddress ? { serviceAddress: trimmedAddress } : {}),
      });
      router.push(`/tickets/${created.id}`);
    } catch (err) {
      setError(
        err instanceof ApiRequestError
          ? err.message
          : "Không thể gửi yêu cầu hỗ trợ. Vui lòng thử lại."
      );
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href="/tickets"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Quay lại danh sách yêu cầu</span>
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          Gửi yêu cầu hỗ trợ kỹ thuật mới
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Vui lòng cung cấp thông tin chi tiết về tình trạng sự cố để bộ phận kỹ
          thuật tiếp nhận và xử lý. (Chỉ nhập dữ liệu giả lập khi thử nghiệm.)
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
      >
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="title"
              className="block text-sm font-semibold text-slate-800"
            >
              Tiêu đề yêu cầu <span className="text-rose-600">*</span>
            </label>
            <span className="text-xs text-slate-400">
              {title.trim().length}/120 ký tự
            </span>
          </div>
          <input
            id="title"
            type="text"
            maxLength={120}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Ví dụ: Internet bị mất kết nối, đèn LOS nhấp nháy đỏ..."
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="category"
            className="block text-sm font-semibold text-slate-800"
          >
            Danh mục dịch vụ gặp sự cố <span className="text-rose-600">*</span>
          </label>
          <select
            id="category"
            value={category}
            onChange={(e) => setCategory(e.target.value as TicketCategory)}
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          >
            {TICKET_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-slate-500">
            Gợi ý: {CATEGORY_HINTS[category]}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="contactPhone"
              className="block text-sm font-semibold text-slate-800"
            >
              Số điện thoại liên hệ kỹ thuật{" "}
              <span className="text-xs font-normal text-slate-400">
                (tùy chọn)
              </span>
            </label>
            <input
              id="contactPhone"
              type="text"
              maxLength={20}
              value={contactPhone}
              onChange={(e) => {
                setContactPhone(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Ví dụ mẫu: 0225-000-101"
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="serviceAddress"
              className="block text-sm font-semibold text-slate-800"
            >
              Địa chỉ / khu vực sự cố{" "}
              <span className="text-xs font-normal text-slate-400">
                (tùy chọn)
              </span>
            </label>
            <input
              id="serviceAddress"
              type="text"
              maxLength={200}
              value={serviceAddress}
              onChange={(e) => {
                setServiceAddress(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Ví dụ mẫu: Khu vực Bắc Sơn, Kiến An"
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="description"
              className="block text-sm font-semibold text-slate-800"
            >
              Mô tả chi tiết tình trạng sự cố{" "}
              <span className="text-rose-600">*</span>
            </label>
            <span className="text-xs text-slate-400">
              {description.trim().length}/2000 ký tự
            </span>
          </div>
          <textarea
            id="description"
            rows={5}
            maxLength={2000}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Mô tả biểu hiện lỗi trên thiết bị, thời điểm xảy ra sự cố, địa chỉ/khu vực hỗ trợ..."
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
          <Link
            href="/tickets"
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Hủy bỏ
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-65"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span>
              {submitting ? "Đang gửi yêu cầu..." : "Gửi yêu cầu hỗ trợ"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
