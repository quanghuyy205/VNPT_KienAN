import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, getCurrentUser, ok, verifySameOrigin } from "@/lib/auth";
import {
  canViewTicket,
  ticketDetailInclude,
  toTicketDetail,
} from "@/lib/ticket-helpers";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const ALLOWED_TARGET_STATUSES = ["IN_PROGRESS", "RESOLVED", "CLOSED"] as const;
type AllowedTargetStatus = (typeof ALLOWED_TARGET_STATUSES)[number];

export async function PATCH(req: NextRequest, context: RouteContext) {
  const csrfError = verifySameOrigin(req);
  if (csrfError) return csrfError;

  const user = await getCurrentUser();
  if (!user) {
    return fail("UNAUTHORIZED", "Vui lòng đăng nhập để tiếp tục.", 401);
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
    return fail("VALIDATION_ERROR", "Dữ liệu cập nhật trạng thái không hợp lệ.", 400);
  }

  const payload = body as Record<string, unknown>;
  const rawStatus =
    typeof payload.status === "string" ? payload.status.trim() : "";

  if (!ALLOWED_TARGET_STATUSES.includes(rawStatus as AllowedTargetStatus)) {
    return fail("VALIDATION_ERROR", "Trạng thái chuyển đổi không hợp lệ.", 400);
  }

  const targetStatus = rawStatus as AllowedTargetStatus;
  const rawNote = typeof payload.note === "string" ? payload.note.trim() : "";

  let expectedVersion: number | undefined;
  if (payload.expectedVersion !== undefined) {
    const parsedVer = Number(payload.expectedVersion);
    if (!Number.isInteger(parsedVer) || parsedVer < 1) {
      return fail("VALIDATION_ERROR", "Giá trị expectedVersion không hợp lệ.", 400);
    }
    expectedVersion = parsedVer;
  }

  if (targetStatus === "RESOLVED") {
    if (!rawNote) {
      return fail(
        "VALIDATION_ERROR",
        "Vui lòng nhập nội dung kết quả xử lý trước khi hoàn thành.",
        400
      );
    }
    if (rawNote.length > 2000) {
      return fail(
        "VALIDATION_ERROR",
        "Nội dung kết quả xử lý không được vượt quá 2000 ký tự.",
        400
      );
    }
  }

  if (targetStatus === "CLOSED" && user.role === "ADMIN") {
    if (rawNote.length < 5 || rawNote.length > 500) {
      return fail(
        "VALIDATION_ERROR",
        "Quản trị viên đóng phiếu thay khách hàng cần nhập lý do từ 5 đến 500 ký tự.",
        400
      );
    }
  } else if (rawNote.length > 500 && targetStatus !== "RESOLVED") {
    return fail(
      "VALIDATION_ERROR",
      "Ghi chú không được vượt quá 500 ký tự.",
      400
    );
  }

  const txResult = await prisma.$transaction(async (tx) => {
    const existing = await tx.ticket.findUnique({
      where: { id: ticketId },
    });

    if (!existing || !canViewTicket(user, existing)) {
      return {
        error: fail("NOT_FOUND", "Không tìm thấy yêu cầu hỗ trợ.", 404),
      };
    }

    if (existing.status === "CLOSED") {
      return {
        error: fail(
          "TICKET_CLOSED",
          "Yêu cầu hỗ trợ đã đóng, không thể tiếp tục thay đổi trạng thái.",
          409
        ),
      };
    }

    if (targetStatus === "IN_PROGRESS" || targetStatus === "RESOLVED") {
      if (user.role !== "TECHNICIAN" || existing.technicianId !== user.id) {
        return {
          error: fail(
            "FORBIDDEN",
            "Chỉ kỹ thuật viên được phân công mới có quyền cập nhật xử lý.",
            403
          ),
        };
      }
    } else if (targetStatus === "CLOSED") {
      const isOwnerCustomer =
        user.role === "CUSTOMER" && existing.customerId === user.id;
      const isAdmin = user.role === "ADMIN";
      if (!isOwnerCustomer && !isAdmin) {
        return {
          error: fail(
            "FORBIDDEN",
            "Chỉ khách hàng tạo yêu cầu hoặc quản trị viên mới có quyền đóng phiếu.",
            403
          ),
        };
      }
    }

    const requiredCurrentStatus =
      targetStatus === "IN_PROGRESS"
        ? "ASSIGNED"
        : targetStatus === "RESOLVED"
        ? "IN_PROGRESS"
        : "RESOLVED";

    if (existing.status !== requiredCurrentStatus) {
      const msg =
        targetStatus === "IN_PROGRESS"
          ? "Chỉ có thể bắt đầu xử lý khi yêu cầu đang ở trạng thái Đã phân công."
          : targetStatus === "RESOLVED"
          ? "Chỉ có thể hoàn thành khi yêu cầu đang ở trạng thái Đang xử lý."
          : "Chỉ có thể đóng phiếu khi yêu cầu đã ở trạng thái Đã xử lý.";
      return {
        error: fail("INVALID_STATUS_TRANSITION", msg, 409),
      };
    }

    if (expectedVersion !== undefined && existing.version !== expectedVersion) {
      return {
        error: fail(
          "CONFLICT_STALE_DATA",
          "Phiếu hỗ trợ đã được cập nhật bởi phiên khác. Vui lòng tải lại dữ liệu mới nhất.",
          409
        ),
      };
    }

    const now = new Date();
    let eventNote = "";
    if (targetStatus === "IN_PROGRESS") {
      eventNote = rawNote || "Kỹ thuật viên đã tiếp nhận và bắt đầu xử lý.";
    } else if (targetStatus === "RESOLVED") {
      eventNote = rawNote;
    } else if (user.role === "ADMIN") {
      eventNote = `Quản trị viên đóng phiếu thay khách hàng — Lý do: ${rawNote}`;
    } else {
      eventNote = rawNote
        ? `Khách hàng xác nhận nghiệm thu và đóng yêu cầu — Ghi chú: ${rawNote}`
        : "Khách hàng xác nhận nghiệm thu và đóng yêu cầu.";
    }

    const updated = await tx.ticket.updateMany({
      where: {
        id: ticketId,
        status: requiredCurrentStatus,
        version: existing.version,
        ...(targetStatus === "IN_PROGRESS" || targetStatus === "RESOLVED"
          ? { technicianId: user.id }
          : {}),
      },
      data: {
        status: targetStatus,
        version: { increment: 1 },
        ...(targetStatus === "RESOLVED"
          ? { resolutionNote: rawNote, resolvedAt: now }
          : {}),
        ...(targetStatus === "CLOSED" ? { closedAt: now } : {}),
      },
    });

    if (updated.count !== 1) {
      return {
        error: fail(
          "CONFLICT_STALE_DATA",
          "Phát hiện xung đột cập nhật đồng thời hoặc quyền phụ trách vừa thay đổi. Vui lòng tải lại phiếu.",
          409
        ),
      };
    }

    await tx.ticketEvent.create({
      data: {
        ticketId,
        actorId: user.id,
        eventType: "STATUS_CHANGED",
        fromStatus: existing.status,
        toStatus: targetStatus,
        fromTechnicianId: existing.technicianId,
        toTechnicianId: existing.technicianId,
        note: eventNote,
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
