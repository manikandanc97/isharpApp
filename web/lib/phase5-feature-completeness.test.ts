/**
 * Phase 5 — Feature Completeness Regression Tests (Frontend)
 *
 * Tests verify:
 * 1. window.prompt no longer exists in manageStudentAccess / use-admin-dashboard
 * 2. StudentAccessDialog component is exported correctly
 * 3. AdminSectionView wires StudentAccessDialog in students section
 * 4. admin-dashboard.tsx imports StudentAccessDialog
 * 5. useAdminDashboard hook returns dialog controller fields
 */
import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

const webRoot = path.resolve(__dirname, '..');

function readSrc(relPath: string): string {
  return fs.readFileSync(path.join(webRoot, relPath), 'utf-8');
}

// ─── 1. window.prompt removed from use-admin-dashboard.ts ──────────────────
describe('useAdminDashboard — window.prompt removal', () => {
  it('use-admin-dashboard.ts no longer calls window.prompt', () => {
    const src = readSrc('components/admin/use-admin-dashboard.ts');
    expect(src).not.toContain('window.prompt');
  });

  it('use-admin-dashboard.ts no longer calls window.confirm', () => {
    const src = readSrc('components/admin/use-admin-dashboard.ts');
    expect(src).not.toContain('window.confirm');
  });
});

// ─── 2. StudentAccessDialog is exported ────────────────────────────────────
describe('StudentAccessDialog — component export', () => {
  it('student-access-dialog.tsx exports StudentAccessDialog', () => {
    const src = readSrc('components/admin/student-access-dialog.tsx');
    expect(src).toContain('export function StudentAccessDialog');
  });

  it('student-access-dialog.tsx exports StudentAccessDialogProps', () => {
    const src = readSrc('components/admin/student-access-dialog.tsx');
    expect(src).toContain('export interface StudentAccessDialogProps');
  });
});

// ─── 3. admin-dashboard.tsx imports StudentAccessDialog ────────────────────
describe('admin-dashboard.tsx — StudentAccessDialog integration', () => {
  it('admin-dashboard.tsx imports StudentAccessDialog', () => {
    const src = readSrc('components/admin-dashboard.tsx');
    expect(src).toContain('StudentAccessDialog');
  });

  it('admin-dashboard.tsx renders StudentAccessDialog in students section', () => {
    const src = readSrc('components/admin-dashboard.tsx');
    expect(src).toContain('<StudentAccessDialog');
  });

  it('admin-dashboard.tsx passes accessDialogUser to StudentAccessDialog', () => {
    const src = readSrc('components/admin-dashboard.tsx');
    expect(src).toContain('accessDialogUser');
  });

  it('admin-dashboard.tsx passes executeManageStudentAccess as onConfirm', () => {
    const src = readSrc('components/admin-dashboard.tsx');
    expect(src).toContain('executeManageStudentAccess');
  });
});

// ─── 4. useAdminDashboard hook returns dialog controller fields ─────────────
describe('useAdminDashboard — dialog fields returned', () => {
  it('use-admin-dashboard.ts returns accessDialogUser state', () => {
    const src = readSrc('components/admin/use-admin-dashboard.ts');
    expect(src).toContain('accessDialogUser');
  });

  it('use-admin-dashboard.ts returns closeAccessDialog function', () => {
    const src = readSrc('components/admin/use-admin-dashboard.ts');
    expect(src).toContain('closeAccessDialog');
  });

  it('use-admin-dashboard.ts returns executeManageStudentAccess function', () => {
    const src = readSrc('components/admin/use-admin-dashboard.ts');
    expect(src).toContain('executeManageStudentAccess');
  });

  it('manageStudentAccess in returned object maps to openAccessDialog', () => {
    const src = readSrc('components/admin/use-admin-dashboard.ts');
    expect(src).toContain('manageStudentAccess: openAccessDialog');
  });
});

// ─── 5. StudentAccessDialog uses proper dialog primitives ──────────────────
describe('StudentAccessDialog — UI component quality', () => {
  it('uses Dialog from shadcn/ui', () => {
    const src = readSrc('components/admin/student-access-dialog.tsx');
    expect(src).toContain('from "@/components/ui/dialog"');
  });

  it('uses Select for payment status', () => {
    const src = readSrc('components/admin/student-access-dialog.tsx');
    expect(src).toContain('Select');
  });

  it('uses Input for reason field', () => {
    const src = readSrc('components/admin/student-access-dialog.tsx');
    expect(src).toContain('Input');
  });

  it('uses Label for form accessibility', () => {
    const src = readSrc('components/admin/student-access-dialog.tsx');
    expect(src).toContain('Label');
  });

  it('shows all four payment statuses', () => {
    const src = readSrc('components/admin/student-access-dialog.tsx');
    expect(src).toContain('PENDING');
    expect(src).toContain('PAID');
    expect(src).toContain('EXPIRED');
    expect(src).toContain('CANCELLED');
  });

  it('conditionally renders expiry date input only for PAID status', () => {
    const src = readSrc('components/admin/student-access-dialog.tsx');
    expect(src).toContain('paymentStatus === "PAID"');
  });
});

// ─── 6. Offline examination — backend exists, no frontend route ─────────────
describe('Offline examination — feature boundary', () => {
  it('no frontend page route for offline examinations', () => {
    const appDir = path.join(webRoot, 'app');
    const hasOfflinePage = fs.existsSync(
      path.join(appDir, 'admin', 'offline-exams', 'page.tsx'),
    ) || fs.existsSync(path.join(appDir, 'offline-exams', 'page.tsx'));
    expect(hasOfflinePage).toBe(false);
  });
});

// ─── 7. Question bank projection completeness verification ──────────────────
describe('QuestionBankService — select projection completeness', () => {
  it('question-bank.service.ts includes options in findMany query', () => {
    const apiSrc = path.join(webRoot, '..', 'api', 'src', 'question-bank', 'question-bank.service.ts');
    if (!fs.existsSync(apiSrc)) return; // CI may not have api/ co-located
    const src = fs.readFileSync(apiSrc, 'utf-8');
    expect(src).toContain('options');
  });

  it('question-bank.service.ts includes chapter in findMany query', () => {
    const apiSrc = path.join(webRoot, '..', 'api', 'src', 'question-bank', 'question-bank.service.ts');
    if (!fs.existsSync(apiSrc)) return;
    const src = fs.readFileSync(apiSrc, 'utf-8');
    expect(src).toContain('chapter');
  });
});
