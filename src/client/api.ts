import type {
  ApiError,
  ApiSuccess,
  DashboardSummary,
  SafeUser,
  TechnicianOption,
  TicketCategory,
  TicketDetail,
  TicketListItem,
  TicketPriority,
} from "@/types";

export class ApiRequestError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = "UNKNOWN_ERROR") {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(
  url: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers ?? {}),
    },
  });

  if (res.status === 204) {
    return undefined as T;
  }

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    throw new ApiRequestError(
      "Phản hồi từ máy chủ không hợp lệ.",
      res.status,
      "INVALID_RESPONSE"
    );
  }

  if (!res.ok) {
    const errObj = payload as ApiError | null;
    throw new ApiRequestError(
      errObj?.error?.message || "Đã xảy ra lỗi khi xử lý yêu cầu.",
      res.status,
      errObj?.error?.code || "HTTP_ERROR"
    );
  }

  return (payload as ApiSuccess<T>).data;
}

export async function apiLogin(
  email: string,
  password: string
): Promise<SafeUser> {
  return requestJson<SafeUser>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export async function apiLogout(): Promise<void> {
  const res = await fetch("/api/auth/logout", {
    method: "POST",
  });
  if (!res.ok && res.status !== 204) {
    throw new ApiRequestError("Không thể đăng xuất.", res.status);
  }
}

export async function apiGetMe(): Promise<SafeUser | null> {
  try {
    return await requestJson<SafeUser>("/api/auth/me", {
      method: "GET",
      cache: "no-store",
    });
  } catch (err) {
    if (err instanceof ApiRequestError && err.status === 401) {
      return null;
    }
    throw err;
  }
}

export async function apiGetTechnicians(): Promise<TechnicianOption[]> {
  return requestJson<TechnicianOption[]>("/api/users/technicians", {
    method: "GET",
    cache: "no-store",
  });
}

export async function apiGetTickets(params?: {
  q?: string;
  status?: string;
}): Promise<TicketListItem[]> {
  const search = new URLSearchParams();
  if (params?.q?.trim()) search.set("q", params.q.trim());
  if (params?.status?.trim()) search.set("status", params.status.trim());
  const qs = search.toString();
  return requestJson<TicketListItem[]>(`/api/tickets${qs ? `?${qs}` : ""}`, {
    method: "GET",
    cache: "no-store",
  });
}

export async function apiCreateTicket(input: {
  title: string;
  description: string;
  category: TicketCategory;
  contactPhone?: string;
  serviceAddress?: string;
}): Promise<TicketDetail> {
  return requestJson<TicketDetail>("/api/tickets", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function apiGetTicketDetail(id: number): Promise<TicketDetail> {
  return requestJson<TicketDetail>(`/api/tickets/${id}`, {
    method: "GET",
    cache: "no-store",
  });
}

export async function apiAssignTicket(
  id: number,
  input: {
    technicianId: number;
    priority?: TicketPriority;
    expectedVersion?: number;
  }
): Promise<TicketDetail> {
  return requestJson<TicketDetail>(`/api/tickets/${id}/assign`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function apiUpdateTicketStatus(
  id: number,
  input: {
    status: "IN_PROGRESS" | "RESOLVED" | "CLOSED";
    note?: string;
    expectedVersion?: number;
  }
): Promise<TicketDetail> {
  return requestJson<TicketDetail>(`/api/tickets/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function apiGetDashboardSummary(): Promise<DashboardSummary> {
  return requestJson<DashboardSummary>("/api/dashboard/summary", {
    method: "GET",
    cache: "no-store",
  });
}
