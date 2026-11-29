export interface AuditLogItem {
  id: string;
  timestamp: string;
  actorUserId: string | null;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  module: string;
  targetEntityType: string | null;
  targetEntityId: string | null;
  targetEntityName: string | null;
  details: string;
  status: "SUCCESS" | "FAILED" | string;
  ipAddress: string | null;
  requestId: string | null;
}

export interface AuditLogDetail extends AuditLogItem {
  previousValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
}

export interface AuditLogPageResponse {
  items: AuditLogItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const MODULE_OPTIONS = [
  { value: "ALL", label: "All Modules" },
  { value: "AUTH", label: "Authentication" },
  { value: "STUDENTS", label: "Students" },
  { value: "DEMO_TEST", label: "Demo Test" },
  { value: "COURSES", label: "Courses" },
  { value: "QUESTION_BANK", label: "Question Bank" },
  { value: "TEST_SERIES", label: "Test Series" },
  { value: "RESULTS", label: "Results & Analytics" },
  { value: "ROLES", label: "Roles & Permissions" },
  { value: "SETTINGS", label: "Settings" },
  { value: "AUDIT_LOGS", label: "Audit Logs" },
] as const;

export const ACTION_OPTIONS = [
  { value: "ALL", label: "All Actions" },
  { value: "CREATE", label: "Create" },
  { value: "UPDATE", label: "Update" },
  { value: "DELETE", label: "Delete" },
  { value: "BULK_IMPORT", label: "Bulk Import" },
  { value: "BULK_UPDATE", label: "Bulk Update" },
  { value: "BULK_DELETE", label: "Bulk Delete" },
  { value: "LOGIN", label: "Login" },
  { value: "LOGOUT", label: "Logout" },
  { value: "LOGIN_FAILED", label: "Login Failed" },
  { value: "ACCESS_CHANGE", label: "Access Change" },
  { value: "PERMISSION_CHANGE", label: "Permission Change" },
  { value: "CONFIGURATION_CHANGE", label: "Configuration Change" },
  { value: "EXPORT", label: "Export" },
  { value: "RESET", label: "Reset" },
] as const;

export type DateRangePreset = "ALL" | "TODAY" | "LAST_7_DAYS" | "LAST_30_DAYS" | "CUSTOM";

export const DATE_PRESET_OPTIONS: { value: DateRangePreset; label: string }[] = [
  { value: "ALL", label: "All time" },
  { value: "TODAY", label: "Today" },
  { value: "LAST_7_DAYS", label: "Last 7 days" },
  { value: "LAST_30_DAYS", label: "Last 30 days" },
  { value: "CUSTOM", label: "Custom range" },
];

export function formatModuleLabel(moduleKey: string): string {
  const found = MODULE_OPTIONS.find((m) => m.value === moduleKey);
  if (found) return found.label;
  return moduleKey.replace(/_/g, " ");
}

export function formatActionLabel(actionKey: string): string {
  const found = ACTION_OPTIONS.find((a) => a.value === actionKey);
  if (found) return found.label;
  return actionKey.replace(/_/g, " ");
}

export { formatIstDateTime } from "@/lib/format";

export function getActionBadgeClasses(action: string, status: string): string {
  if (status === "FAILED" || action === "LOGIN_FAILED") {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  switch (action) {
    case "CREATE":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "UPDATE":
    case "ACCESS_CHANGE":
    case "PERMISSION_CHANGE":
    case "CONFIGURATION_CHANGE":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "DELETE":
    case "BULK_DELETE":
    case "RESET":
      return "bg-rose-50 text-rose-700 border-rose-200";
    case "BULK_IMPORT":
    case "BULK_UPDATE":
      return "bg-purple-50 text-purple-700 border-purple-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

export function formatFieldLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function formatFieldValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "boolean") return val ? "Yes" : "No";
  if (typeof val === "number" || typeof val === "string") return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}
