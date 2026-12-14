import { Prisma } from "@prisma/client";
import type {
  SafeUser,
  TicketCategory,
  TicketDetail,
  TicketEventType,
  TicketListItem,
  TicketPriority,
  TicketStatus,
  UserRole,
} from "@/types";

export const ticketListInclude = {
  customer: {
    select: {
      id: true,
      fullName: true,
    },
  },
  technician: {
    select: {
      id: true,
      fullName: true,
    },
  },
} satisfies Prisma.TicketInclude;

export const ticketDetailInclude = {
  customer: {
    select: {
      id: true,
      fullName: true,
      email: true,
    },
  },
  technician: {
    select: {
      id: true,
      fullName: true,
      email: true,
    },
  },
  events: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      actor: {
        select: {
          id: true,
          fullName: true,
          role: true,
        },
      },
      fromTechnician: {
        select: {
          id: true,
          fullName: true,
        },
      },
      toTechnician: {
        select: {
          id: true,
          fullName: true,
        },
      },
    },
  },
} satisfies Prisma.TicketInclude;

type TicketWithListRelations = Prisma.TicketGetPayload<{
  include: typeof ticketListInclude;
}>;

type TicketWithDetailRelations = Prisma.TicketGetPayload<{
  include: typeof ticketDetailInclude;
}>;

export function buildTicketScopeWhere(user: SafeUser): Prisma.TicketWhereInput {
  if (user.role === "CUSTOMER") {
    return { customerId: user.id };
  }
  if (user.role === "TECHNICIAN") {
    return { technicianId: user.id };
  }
  return {};
}

export function canViewTicket(
  user: SafeUser,
  ticket: { customerId: number; technicianId: number | null }
): boolean {
  if (user.role === "ADMIN") return true;
  if (user.role === "CUSTOMER") return ticket.customerId === user.id;
  if (user.role === "TECHNICIAN") return ticket.technicianId === user.id;
  return false;
}

export function normalizeVietnameseText(input: string): string {
  return input.normalize("NFC").toLocaleLowerCase("vi");
}

export function toTicketListItem(t: TicketWithListRelations): TicketListItem {
  return {
    id: t.id,
    code: t.code,
    title: t.title,
    category: t.category as TicketCategory,
    priority: t.priority as TicketPriority,
    status: t.status as TicketStatus,
    version: t.version,
    customer: {
      id: t.customer.id,
      fullName: t.customer.fullName,
    },
    technician: t.technician
      ? {
          id: t.technician.id,
          fullName: t.technician.fullName,
        }
      : null,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

export function toTicketDetail(t: TicketWithDetailRelations): TicketDetail {
  return {
    id: t.id,
    code: t.code,
    title: t.title,
    description: t.description,
    category: t.category as TicketCategory,
    priority: t.priority as TicketPriority,
    status: t.status as TicketStatus,
    version: t.version,
    contactPhone: t.contactPhone,
    serviceAddress: t.serviceAddress,
    resolutionNote: t.resolutionNote,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    resolvedAt: t.resolvedAt ? t.resolvedAt.toISOString() : null,
    closedAt: t.closedAt ? t.closedAt.toISOString() : null,
    customer: {
      id: t.customer.id,
      fullName: t.customer.fullName,
      email: t.customer.email,
    },
    technician: t.technician
      ? {
          id: t.technician.id,
          fullName: t.technician.fullName,
          email: t.technician.email,
        }
      : null,
    events: t.events.map((ev) => ({
      id: ev.id,
      eventType: ev.eventType as TicketEventType,
      fromStatus: (ev.fromStatus as TicketStatus | null) ?? null,
      toStatus: (ev.toStatus as TicketStatus | null) ?? null,
      fromTechnician: ev.fromTechnician
        ? { id: ev.fromTechnician.id, fullName: ev.fromTechnician.fullName }
        : null,
      toTechnician: ev.toTechnician
        ? { id: ev.toTechnician.id, fullName: ev.toTechnician.fullName }
        : null,
      note: ev.note,
      createdAt: ev.createdAt.toISOString(),
      actor: {
        id: ev.actor.id,
        fullName: ev.actor.fullName,
        role: ev.actor.role as UserRole,
      },
    })),
  };
}
