export type UserRole = "CUSTOMER" | "TECHNICIAN" | "ADMIN";

export type TicketCategory = "INTERNET" | "TV" | "PHONE" | "OTHER";

export type TicketPriority = "LOW" | "NORMAL" | "HIGH";

export type TicketStatus =
  | "NEW"
  | "ASSIGNED"
  | "IN_PROGRESS"
  | "RESOLVED"
  | "CLOSED";

export type TicketEventType = "CREATED" | "ASSIGNED" | "STATUS_CHANGED";

export interface SafeUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
}

export interface TechnicianOption {
  id: number;
  fullName: string;
  email: string;
}

export interface TicketPersonRef {
  id: number;
  fullName: string;
  email?: string;
}

export interface TicketEventItem {
  id: number;
  eventType: TicketEventType;
  fromStatus: TicketStatus | null;
  toStatus: TicketStatus | null;
  fromTechnician: TicketPersonRef | null;
  toTechnician: TicketPersonRef | null;
  note: string;
  createdAt: string;
  actor: {
    id: number;
    fullName: string;
    role: UserRole;
  };
}

export interface TicketListItem {
  id: number;
  code: string;
  title: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  version: number;
  customer: TicketPersonRef;
  technician: TicketPersonRef | null;
  createdAt: string;
  updatedAt: string;
}

export interface TicketDetail extends TicketListItem {
  description: string;
  contactPhone: string | null;
  serviceAddress: string | null;
  resolutionNote: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  events: TicketEventItem[];
}

export interface DashboardSummary {
  total: number;
  byStatus: Record<TicketStatus, number>;
}

export interface ApiSuccess<T> {
  data: T;
}

export interface ApiError {
  error: {
    code: string;
    message: string;
  };
}
