import type {
  TicketCategory,
  TicketPriority,
  TicketStatus,
  UserRole,
} from "@/types";

export const USER_ROLES: UserRole[] = ["CUSTOMER", "TECHNICIAN", "ADMIN"];

export const TICKET_CATEGORIES: TicketCategory[] = [
  "INTERNET",
  "TV",
  "PHONE",
  "OTHER",
];

export const TICKET_PRIORITIES: TicketPriority[] = ["LOW", "NORMAL", "HIGH"];

export const TICKET_STATUSES: TicketStatus[] = [
  "NEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
];

export const ROLE_LABELS: Record<UserRole, string> = {
  CUSTOMER: "Khách hàng",
  TECHNICIAN: "Kỹ thuật viên",
  ADMIN: "Quản trị viên",
};

export const CATEGORY_LABELS: Record<TicketCategory, string> = {
  INTERNET: "Internet",
  TV: "Truyền hình",
  PHONE: "Điện thoại",
  OTHER: "Khác",
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  LOW: "Thấp",
  NORMAL: "Bình thường",
  HIGH: "Cao",
};

export const STATUS_LABELS: Record<TicketStatus, string> = {
  NEW: "Mới tiếp nhận",
  ASSIGNED: "Đã phân công",
  IN_PROGRESS: "Đang xử lý",
  RESOLVED: "Đã xử lý",
  CLOSED: "Đã đóng",
};

export const STATUS_BADGE_CLASSES: Record<TicketStatus, string> = {
  NEW: "bg-sky-100 text-sky-800 border-sky-200",
  ASSIGNED: "bg-indigo-100 text-indigo-800 border-indigo-200",
  IN_PROGRESS: "bg-amber-100 text-amber-800 border-amber-200",
  RESOLVED: "bg-emerald-100 text-emerald-800 border-emerald-200",
  CLOSED: "bg-slate-100 text-slate-700 border-slate-200",
};

export const PRIORITY_BADGE_CLASSES: Record<TicketPriority, string> = {
  LOW: "bg-slate-100 text-slate-700",
  NORMAL: "bg-blue-100 text-blue-700",
  HIGH: "bg-rose-100 text-rose-700",
};

export function formatVietnamTime(isoDate: string | Date | null | undefined) {
  if (!isoDate) return "—";
  const date = typeof isoDate === "string" ? new Date(isoDate) : isoDate;
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
