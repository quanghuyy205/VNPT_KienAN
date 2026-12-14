import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, getCurrentUser, ok, verifySameOrigin } from "@/lib/auth";
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  TICKET_PRIORITIES,
} from "@/lib/constants";
import { ticketDetailInclude, toTicketDetail } from "@/lib/ticket-helpers";
import type { TicketPriority, TicketStatus } from "@/types";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  const csrfError = verifySameOrigin(req);
  if (csrfError) return csrfError;

  const user = await getCurrentUser();
  if (!user) {
    return fail("UNAUTHORIZED", "Vui lòng đăng nhập để tiếp tục.", 401);
  }

  if (user.role !== "ADMIN") {
    return fail(
      "FORBIDDEN",
      "Chỉ quản trị viên mới có quyền phân công kỹ thuật viên.",
      403
    );
  }

  const { id } = await context.params;
  const ticketId = Number(id);
  if (!Number.isInteger(ticketId) || ticketId <= 0) {
    return fail("NOT_FOUND", "Không tìm thấy yêu cầu hỗ trợ.", 404);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_JSON", "Dữ liệu gửi lên không đúng định dạng JSON.", 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail("VALIDATION_ERROR", "Dữ liệu phân công không hợp lệ.", 400);
  }

  const payload = body as Record<string, unknown>;
  const technicianId = Number(payload.technicianId);
  if (!Number.isInteger(technicianId) || technicianId <= 0) {
    return fail("VALIDATION_ERROR", "Vui lòng chọn kỹ thuật viên phụ trách.", 400);
  }

  let requestedPriority: TicketPriority | undefined;
  if (payload.priority !== undefined) {
    const rawPriority =
      typeof payload.priority === "string" ? payload.priority.trim() : "";
    if (!TICKET_PRIORITIES.includes(rawPriority as TicketPriority)) {
      return fail("VALIDATION_ERROR", "Mức độ ưu tiên không hợp lệ.", 400);
    }
    requestedPriority = rawPriority as TicketPriority;
  }

  let expectedVersion: number | undefined;
  if (payload.expectedVersion !== undefined) {
    const parsedVer = Number(payload.expectedVersion);
    if (!Number.isInteger(parsedVer) || parsedVer < 1) {
      return fail("VALIDATION_ERROR", "Giá trị expectedVersion không hợp lệ.", 400);
    }
    expectedVersion = parsedVer;
  }

  const txResult = await prisma.$transaction(async (tx) => {
    const existing = await tx.ticket.findUnique({
      where: { id: ticketId },
      include: {
        technician: { select: { id: true, fullName: true } },
      },
    });

    if (!existing) {
      return {
        error: fail("NOT_FOUND", "Không tìm thấy yêu cầu hỗ trợ.", 404),
      };
    }

    if (existing.status === "RESOLVED" || existing.status === "CLOSED") {
      return {
        error: fail(
          "INVALID_STATUS_TRANSITION",
          "Không thể phân công lại yêu cầu đã xử lý hoặc đã đóng.",
          409
        ),
      };
    }

    if (expectedVersion !== undefined && existing.version !== expectedVersion) {
      return {
        error: fail(
          "CONFLICT_STALE_DATA",
          "Phiếu hỗ trợ vừa được cập nhật ở phiên khác. Vui lòng tải lại dữ liệu mới nhất trước khi phân công.",
          409
        ),
      };
    }

    const technician = await tx.user.findUnique({
      where: { id: technicianId },
      select: { id: true, fullName: true, role: true },
    });

    if (!technician || technician.role !== "TECHNICIAN") {
      return {
        error: fail(
          "VALIDATION_ERROR",
          "Kỹ thuật viên được chọn không tồn tại hoặc không có vai trò Kỹ thuật viên.",
          400
        ),
      };
    }

    const nextPriority: TicketPriority =
      requestedPriority ?? (existing.priority as TicketPriority);
    const nextStatus: TicketStatus =
      existing.status === "NEW"
        ? "ASSIGNED"
        : (existing.status as TicketStatus);

    const isReassignment =
      existing.technicianId !== null && existing.technicianId !== technician.id;
    const note = isReassignment
      ? `Điều chuyển từ ${existing.technician?.fullName ?? "KTV trước"} sang ${technician.fullName} (Trạng thái giữ nguyên: ${STATUS_LABELS[nextStatus]}, Ưu tiên: ${PRIORITY_LABELS[nextPriority]}).`
      : `Phân công cho ${technician.fullName} (Ưu tiên: ${PRIORITY_LABELS[nextPriority]}).`;

    const updated = await tx.ticket.updateMany({
      where: {
        id: ticketId,
        status: existing.status,
        version: existing.version,
      },
      data: {
        technicianId: technician.id,
        priority: nextPriority,
        status: nextStatus,
        version: { increment: 1 },
      },
    });

    if (updated.count !== 1) {
      return {
        error: fail(
          "CONFLICT_STALE_DATA",
          "Phát hiện xung đột cập nhật đồng thời. Vui lòng tải lại phiếu và thử lại.",
          409
        ),
      };
    }

    await tx.ticketEvent.create({
      data: {
        ticketId,
        actorId: user.id,
        eventType: "ASSIGNED",
        fromStatus: existing.status,
        toStatus: nextStatus,
        fromTechnicianId: existing.technicianId,
        toTechnicianId: technician.id,
        note,
      },
    });

    const detail = await tx.ticket.findUniqueOrThrow({
      where: { id: ticketId },
      include: ticketDetailInclude,
    });

    return { detail };
  });

  if ("error" in txResult && txResult.error) {
    return txResult.error;
  }

  return ok(toTicketDetail(txResult.detail), 200);
}
