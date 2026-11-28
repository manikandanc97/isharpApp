import { createApiClient } from '@/lib/api-client';

export const roleNames = [
  'STUDENT',
  'ADMIN',
  'SUPERADMIN',
  'QUESTION_MANAGER',
  'ACADEMIC_MANAGER',
  'EXAM_MANAGER',
  'EVALUATOR',
] as const;
export type RoleName = (typeof roleNames)[number];

export type AuthenticatedSession = {
  authUserId: string;
  profileId: string | null;
  displayName?: string | null;
  email?: string | null;
  roles: RoleName[];
  studentAccess?: {
    studentId?: string;
    category: 'INTERNAL' | 'EXTERNAL';
    paymentStatus: 'NOT_REQUIRED' | 'PENDING' | 'PAID' | 'EXPIRED' | 'CANCELLED';
    paidAccessUntil: string | null;
    hasLearningAccess: boolean;
  } | null;
};

// The session/complete-login routes may make two 20-second attempts while
// Render wakes from a cold start. Keep the browser timeout above that window.
const frontendApi = createApiClient({ baseUrl: '', defaultTimeoutMs: 45_000 });

export function getAuthenticatedSession(accessToken: string) {
  return frontendApi.request<AuthenticatedSession>('/api/session', {
    accessToken,
    cache: 'no-store',
  });
}

export function completeLoginSession(accessToken: string) {
  return frontendApi.request<{
    session: AuthenticatedSession;
    destination: string;
  }>('/api/auth/complete-login', {
    method: 'POST',
    accessToken,
    cache: 'no-store',
  });
}
