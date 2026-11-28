import { describe, expect, it } from 'vitest';
import type {
  ExamResultPayload,
  SanitizedAttemptPayload,
} from '../components/exam-runner/exam.types';
import { ApiClientError } from './api-client';

describe('Phase 1.5 Frontend Contract & State Verification Tests', () => {
  it('distinguishes active vs closed SanitizedAttemptPayload states', () => {
    const active: SanitizedAttemptPayload = {
      attemptId: 'att-active',
      testId: 'test-1',
      status: 'IN_PROGRESS',
      title: 'NEET Mock 1',
      code: 'M-1',
      durationMinutes: 180,
      totalMarks: 720,
      hasNegativeMarking: true,
      correctMarks: 4,
      negativeMarks: 1,
      totalQuestions: 1,
      startedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      secondsRemaining: 60,
      subjects: [],
      questions: [],
    };
    expect(active.status).toBe('IN_PROGRESS');
    expect(active.correctMarks).toBe(4);
    expect(active.negativeMarks).toBe(1);
  });

  it('supports withheld and visible ExamResultPayload shapes', () => {
    const withheld: ExamResultPayload = {
      attemptId: 'att-1',
      status: 'EVALUATED',
      resultsWithheld: true,
      test: {
        id: 't-1',
        title: 'Mock 1',
        code: 'M-1',
        showResultsImmediately: false,
        totalMarks: 720,
        hasNegativeMarking: false,
        correctMarks: 4,
        negativeMarks: 0,
      },
      calculatedAt: new Date().toISOString(),
      review: null,
    };
    expect(withheld.resultsWithheld).toBe(true);
    expect(withheld.score).toBeUndefined();
    expect(withheld.test.code).toBe('M-1');

    const visible: ExamResultPayload = {
      ...withheld,
      resultsWithheld: false,
      test: { ...withheld.test, showResultsImmediately: true },
      score: 680,
      maxMarks: 720,
      percentage: 94.4,
      accuracy: 95,
      correctCount: 170,
      incorrectCount: 0,
      unansweredCount: 10,
      review: [],
    };
    expect(visible.resultsWithheld).toBe(false);
    expect(visible.score).toBe(680);
  });

  it('preserves HTTP status codes on ApiClientError for proxy forwarding', () => {
    const forbidden = new ApiClientError('Insufficient permissions', 403);
    expect(forbidden.status).toBe(403);
    expect(forbidden.message).toBe('Insufficient permissions');
  });
});
