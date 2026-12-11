import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isAllowedUiPreferenceKey } from './browser-storage-allowlist';

describe('Browser Storage Security Regression', () => {
  it('allows only non-sensitive UI preference keys in browser-storage-allowlist', () => {
    expect(isAllowedUiPreferenceKey('isharp:dpp:card-lang:student-1')).toBe(true);
    expect(
      isAllowedUiPreferenceKey(
        'isharp_curriculum_prefs_11111111-1111-4111-8111-111111111111',
      ),
    ).toBe(true);
    expect(isAllowedUiPreferenceKey('isharp:ui:theme')).toBe(true);

    expect(isAllowedUiPreferenceKey('isharp:dpp:practiced:student-1')).toBe(false);
    expect(isAllowedUiPreferenceKey('isharp:dpp:bookmarked:student-1')).toBe(false);
    expect(isAllowedUiPreferenceKey('isharp_active_demo_attempt_id')).toBe(false);
    expect(isAllowedUiPreferenceKey('supabase.auth.token')).toBe(false);
    expect(isAllowedUiPreferenceKey('sb-proj-auth-token')).toBe(false);
  });

  it('removes ACTIVE_ATTEMPT_KEY and sessionStorage from use-demo-test-workflow.ts', () => {
    const filePath = path.resolve(
      process.cwd(),
      'components/demo-test/use-demo-test-workflow.ts',
    );
    const source = fs.readFileSync(filePath, 'utf-8');
    expect(source).not.toContain('ACTIVE_ATTEMPT_KEY');
    expect(source).not.toContain('isharp_active_demo_attempt_id');
    expect(source).not.toContain('sessionStorage');
    expect(source).toContain('/api/demo/attempts/active');
  });

  it('does not write practiced or bookmarked DPP state to localStorage in student-dpp-tab.tsx', () => {
    const filePath = path.resolve(
      process.cwd(),
      'components/student/student-dpp-tab.tsx',
    );
    const source = fs.readFileSync(filePath, 'utf-8');
    expect(source).not.toContain('localStorage.setItem');
    expect(source).not.toContain('writeDppStorage');
    expect(source).toContain('/api/student/dpp/states');
    expect(source).toContain('/api/student/dpp/reconcile');
  });
});
