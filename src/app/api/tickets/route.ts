import crypto from "crypto";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, getCurrentUser, ok, verifySameOrigin } from "@/lib/auth";
import { TICKET_CATEGORIES, TICKET_STATUSES } from "@/lib/constants";
import {
  buildTicketScopeWhere,
  normalizeVietnameseText,
  ticketDetailInclude,
  ticketListInclude,
  toTicketDetail,
  toTicketListItem,
} from "@/lib/ticket-helpers";
import type { TicketCategory, TicketStatus } from "@/types";

const PHONE_PATTERN = /^[0-9+\-\s().]{8,20}$/;

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return fail("UNAUTHORIZED", "Vui lòng đăng nhập để tiếp tục.", 401);
  }

  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  const statusParam = req.nextUrl.searchParams.get("status")?.trim() || "";

  if (statusParam && !TICKET_STATUSES.includes(statusParam as TicketStatus)) {
    return fail("VALIDATION_ERROR", "Trạng thái lọc không hợp lệ.", 400);
  }

  const where = {
    ...buildTicketScopeWhere(user),
    ...(statusParam ? { status: statusParam } : {}),
  };

  const rows = await prisma.ticket.findMany({
    where,
    include: ticketListInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });

  const normalizedQuery = normalizeVietnameseText(q);
  const filtered = normalizedQuery
    ? rows.filter(
        (t) =>
          normalizeVietnameseText(t.code).includes(normalizedQuery) ||
          normalizeVietnameseText(t.title).includes(normalizedQuery)
      )
    : rows;

  return ok(filtered.map(toTicketListItem), 200);
}

export async function POST(req: NextRequest) {
  const csrfError = verifySameOrigin(req);
  if (csrfError) return csrfError;

  const user = await getCurrentUser();
  if (!user) {
    return fail("UNAUTHORIZED", "Vui lòng đăng nhập để tiếp tục.", 401);
  }

  if (user.role !== "CUSTOMER") {
    return fail(
      "FORBIDDEN",
      "Chỉ tài khoản khách hàng mới có quyền tạo yêu cầu hỗ trợ.",
      403
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_JSON", "Dữ liệu gửi lên không đúng định dạng JSON.", 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail("VALIDATION_ERROR", "Dữ liệu yêu cầu không hợp lệ.", 400);
  }

  const payload = body as Record<string, unknown>;
  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  const description =
    typeof payload.description === "string" ? payload.description.trim() : "";
  const category =
    typeof payload.category === "string" ? payload.category.trim() : "";

  const contactPhone =
    typeof payload.contactPhone === "string" ? payload.contactPhone.trim() : "";
  const serviceAddress =
    typeof payload.serviceAddress === "string"
      ? payload.serviceAddress.trim()
      : "";

  if (title.length < 5 || title.length > 120) {
    return fail(
      "VALIDATION_ERROR",
      "Tiêu đề yêu cầu phải có độ dài từ 5 đến 120 ký tự.",
      400
    );
  }

  if (description.length < 10 || description.length > 2000) {
    return fail(
      "VALIDATION_ERROR",
      "Mô tả chi tiết sự cố phải có độ dài từ 10 đến 2000 ký tự.",
      400
    );
  }

  if (!TICKET_CATEGORIES.includes(category as TicketCategory)) {
    return fail("VALIDATION_ERROR", "Danh mục dịch vụ không hợp lệ.", 400);
  }

  if (contactPhone && !PHONE_PATTERN.test(contactPhone)) {
    return fail(
      "VALIDATION_ERROR",
      "Số điện thoại liên hệ kỹ thuật không đúng định dạng (8–20 ký tự số).",
      400
    );
  }

  if (serviceAddress.length > 200) {
    return fail(
      "VALIDATION_ERROR",
      "Địa chỉ/khu vực sự cố không được vượt quá 200 ký tự.",
      400
    );
  }

  const createdTicket = await prisma.$transaction(async (tx) => {
    const tempCode = `TMP-${crypto.randomUUID()}`;
    const draft = await tx.ticket.create({
      data: {
        code: tempCode,
        customerId: user.id,
        title,
        description,
        category,
        priority: "NORMAL",
        status: "NEW",
        contactPhone: contactPhone || null,
        serviceAddress: serviceAddress || null,
        version: 1,
        events: {
          create: {
            actorId: user.id,
            eventType: "CREATED",
            fromStatus: null,
            toStatus: "NEW",
            fromTechnicianId: null,
            toTechnicianId: null,
            note: "Khách hàng tạo yêu cầu hỗ trợ mới.",
          },
        },
      },
      select: { id: true },
    });

    const finalCode = `TK-${String(draft.id).padStart(6, "0")}`;
    return tx.ticket.update({
      where: { id: draft.id },
      data: { code: finalCode },
      include: ticketDetailInclude,
    });
  });

  return ok(toTicketDetail(createdTicket), 201);
}
