import { prisma } from "@/lib/prisma";
import { fail, getCurrentUser, ok } from "@/lib/auth";
import { buildTicketScopeWhere } from "@/lib/ticket-helpers";
import type { DashboardSummary, TicketStatus } from "@/types";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return fail("UNAUTHORIZED", "Vui lòng đăng nhập để tiếp tục.", 401);
  }

  const where = buildTicketScopeWhere(user);
  const grouped = await prisma.ticket.groupBy({
    by: ["status"],
    where,
    _count: {
      _all: true,
    },
  });

  const byStatus: Record<TicketStatus, number> = {
    NEW: 0,
    ASSIGNED: 0,
    IN_PROGRESS: 0,
    RESOLVED: 0,
    CLOSED: 0,
  };

  let total = 0;
  for (const row of grouped) {
    const st = row.status as TicketStatus;
    if (st in byStatus) {
      byStatus[st] = row._count._all;
      total += row._count._all;
    }
  }

  const summary: DashboardSummary = {
    total,
    byStatus,
  };

  return ok(summary, 200);
}
