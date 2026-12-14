import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { fail, getCurrentUser, ok } from "@/lib/auth";
import {
  canViewTicket,
  ticketDetailInclude,
  toTicketDetail,
} from "@/lib/ticket-helpers";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) {
    return fail("UNAUTHORIZED", "Vui lòng đăng nhập để tiếp tục.", 401);
  }

  const { id } = await context.params;
  const ticketId = Number(id);
  if (!Number.isInteger(ticketId) || ticketId <= 0) {
    return fail("NOT_FOUND", "Không tìm thấy yêu cầu hỗ trợ.", 404);
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    include: ticketDetailInclude,
  });

  if (!ticket || !canViewTicket(user, ticket)) {
    return fail("NOT_FOUND", "Không tìm thấy yêu cầu hỗ trợ.", 404);
  }

  return ok(toTicketDetail(ticket), 200);
}
