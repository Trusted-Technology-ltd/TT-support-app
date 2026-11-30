export const STATUSES = [
  "NEW",
  "NEW_REPLY",
  "IN_PROGRESS",
  "TT_ACTION_NEEDED",
  "AWAITING_CUSTOMER",
  "VISIT_NEEDED",
  "VISIT_BOOKED",
  "RESOLVED",
  "CLOSED",
] as const;

export type Status = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<Status, string> = {
  NEW: "New",
  NEW_REPLY: "New reply",
  IN_PROGRESS: "In progress",
  TT_ACTION_NEEDED: "TT action needed",
  AWAITING_CUSTOMER: "Awaiting customer",
  VISIT_NEEDED: "Visit needed",
  VISIT_BOOKED: "Visit booked",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export const TYPES = ["TRUSTPACK", "SUPPORT", "UNDER_WARRANTY", "QUOTE", "NONE"] as const;
export type TicketType = (typeof TYPES)[number];

export const TYPE_LABEL: Record<TicketType, string> = {
  TRUSTPACK: "TrustPack",
  SUPPORT: "Support",
  UNDER_WARRANTY: "Under warranty",
  QUOTE: "Quote",
  NONE: "None",
};

export const PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const PRIORITY_LABEL: Record<Priority, string> = {
  LOW: "Low",
  NORMAL: "Normal",
  HIGH: "High",
  URGENT: "Urgent",
};

export const URGENCIES = ["STANDARD", "URGENT"] as const;
export type Urgency = (typeof URGENCIES)[number];

export const URGENCY_LABEL: Record<Urgency, string> = {
  STANDARD: "Standard",
  URGENT: "Urgent",
};

export const ROLES = ["ADMIN", "OFFICE", "ENGINEER"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin",
  OFFICE: "Office",
  ENGINEER: "Engineer",
};

export const CLIENT_SOURCES = ["CLIENT_DATABASE", "COMMERCIAL", "OLD_CLIENT_DATABASE"] as const;
export type ClientSource = (typeof CLIENT_SOURCES)[number];

export const SOURCE_RANK: Record<string, number> = {
  CLIENT_DATABASE: 0,
  COMMERCIAL: 1,
  OLD_CLIENT_DATABASE: 2,
};

export const SUPPORT_MAILBOX = "support@trustedtechnology.co.uk";

export const FILTERS = [
  { id: "open", label: "Open" },
  { id: "mine", label: "Mine" },
  { id: "new", label: "New" },
  { id: "visit", label: "Visit needed" },
  { id: "booked", label: "Visit booked" },
  { id: "awaiting", label: "Awaiting customer" },
  { id: "urgent", label: "Urgent" },
  { id: "resolved", label: "Resolved" },
  { id: "all", label: "All" },
] as const;

export type FilterId = (typeof FILTERS)[number]["id"];

export function isStatus(value: string): value is Status {
  return (STATUSES as readonly string[]).includes(value);
}

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

export function isTicketType(value: string): value is TicketType {
  return (TYPES as readonly string[]).includes(value);
}

export function isPriority(value: string): value is Priority {
  return (PRIORITIES as readonly string[]).includes(value);
}

export function isUrgency(value: string): value is Urgency {
  return (URGENCIES as readonly string[]).includes(value);
}

export const OPEN_STATUSES: Status[] = [
  "NEW",
  "NEW_REPLY",
  "IN_PROGRESS",
  "TT_ACTION_NEEDED",
  "AWAITING_CUSTOMER",
  "VISIT_NEEDED",
  "VISIT_BOOKED",
];
