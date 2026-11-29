export const AUDIT_ACTIONS = {
  CREATE: 'CREATE',
  UPDATE: 'UPDATE',
  DELETE: 'DELETE',
  BULK_IMPORT: 'BULK_IMPORT',
  BULK_UPDATE: 'BULK_UPDATE',
  BULK_DELETE: 'BULK_DELETE',
  LOGIN: 'LOGIN',
  LOGOUT: 'LOGOUT',
  LOGIN_FAILED: 'LOGIN_FAILED',
  ACCESS_CHANGE: 'ACCESS_CHANGE',
  PERMISSION_CHANGE: 'PERMISSION_CHANGE',
  CONFIGURATION_CHANGE: 'CONFIGURATION_CHANGE',
  EXPORT: 'EXPORT',
  RESET: 'RESET',
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export const AUDIT_MODULES = {
  AUTH: 'AUTH',
  STUDENTS: 'STUDENTS',
  DEMO_TEST: 'DEMO_TEST',
  COURSES: 'COURSES',
  QUESTION_BANK: 'QUESTION_BANK',
  TEST_SERIES: 'TEST_SERIES',
  RESULTS: 'RESULTS',
  ROLES: 'ROLES',
  SETTINGS: 'SETTINGS',
  AUDIT_LOGS: 'AUDIT_LOGS',
} as const;

export type AuditModule = (typeof AUDIT_MODULES)[keyof typeof AUDIT_MODULES];

export type AuditStatus = 'SUCCESS' | 'FAILED';

export interface AuditActor {
  profileId?: string | null;
  displayName?: string | null;
  email?: string | null;
  roles?: string[];
}

export interface AuditRequestContext {
  ipAddress?: string | null;
  requestId?: string | null;
}

export interface RecordAuditLogInput {
  actor?: AuditActor | null;
  actorEmailOverride?: string | null;
  actorNameOverride?: string | null;
  actorRoleOverride?: string | null;
  action: AuditAction;
  module: AuditModule;
  targetEntityType?: string | null;
  targetEntityId?: string | null;
  targetEntityName?: string | null;
  details: string;
  status?: AuditStatus;
  previousValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
  context?: AuditRequestContext | null;
}

export interface AuditLogQueryFilters {
  search?: string;
  module?: string;
  action?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  limit?: number;
}
