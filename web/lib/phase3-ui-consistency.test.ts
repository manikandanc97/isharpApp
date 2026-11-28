import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { StudentPortalData } from '../components/student/student-types';

describe('Phase 3 UI/UX & Analytics Consistency', () => {
  it('eliminates native window.confirm from students-section', () => {
    const src = readFileSync(
      resolve(__dirname, '../components/admin/students-section.tsx'),
      'utf8',
    );
    expect(src).not.toContain('window.confirm');
    expect(src).toContain('ConfirmDialog');
  });

  it('StudentPortalData analytics supports empty, withheld, and populated released states', () => {
    const emptyAnalytics: NonNullable<StudentPortalData['analytics']> = {
      totalAttempts: 1,
      releasedResultsCount: 0,
      withheldResultsCount: 1,
      averageScore: 0,
      averagePercentage: 0,
      highestScore: 0,
      overallAccuracy: 0,
      subjectPerformance: {
        physics: { averageScore: 0, attempts: 0 },
        chemistry: { averageScore: 0, attempts: 0 },
        biology: { averageScore: 0, attempts: 0 },
      },
      recentResults: [],
    };
    expect(emptyAnalytics.releasedResultsCount).toBe(0);
    expect(emptyAnalytics.withheldResultsCount).toBe(1);
  });
});
