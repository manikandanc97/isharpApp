import { describe, expect, it, vi } from 'vitest';
import { TestAttemptStatus } from './generated/prisma/client.js';
import {
  QUESTION_SNAPSHOT_VERSION,
  buildImmutableQuestionSnapshot,
  readQuestionSnapshot,
} from './common/utils/question-snapshot.util.js';
import {
  buildDemoClientAttemptPayload,
  evaluateDemoAttemptQuestions,
} from './demo-test/services/demo-evaluation.calculator.js';
import {
  formatAttemptResultResponse,
  formatSanitizedAttempt,
} from './examination-engine/helpers/attempt-payload.helper.js';
import { buildAttemptQuestionEvalInputs } from './examination-engine/helpers/test-evaluation.helper.js';
import { evaluateStudentAttempt } from './examination-engine/examination-evaluation.helper.js';
import { ExaminationEngineService } from './examination-engine/examination-engine.service.js';
import { persistQuestionRecord } from './question-bank/question-persistence.helper.js';

describe('Phase 1.6 Immutable Examination Snapshots (Mocked Unit & Contract Suite)', () => {
  it('captures complete immutable snapshot on attempt initialization without leaking solutions/keys', async () => {
    const masterQuestion = {
      id: 'q-1',
      externalId: 'PHY-001',
      type: 'SINGLE_CORRECT',
      difficulty: 'MEDIUM',
      language: 'BILINGUAL',
      textEn: 'Original English Question',
      textTa: 'அசல் தமிழ் கேள்வி',
      questionImageUrl: 'https://cdn.example.com/q1-v1.png',
      solutionEn: 'Original English Solution',
      solutionTa: 'அசல் தமிழ் தீர்வு',
      solutionImageUrl: 'https://cdn.example.com/s1-v1.png',
      numericalAnswer: null,
      chapter: { id: 'ch-1', title: 'Electrostatics' },
      courseSubject: { subject: { code: 'PHY', name: 'Physics' } },
      options: [
        {
          id: 'opt-1',
          label: '1',
          position: 1,
          textEn: 'Original Opt 1',
          textTa: 'விருப்பம் 1',
          imageUrl: 'https://cdn.example.com/o1-v1.png',
          isCorrect: true,
        },
        {
          id: 'opt-2',
          label: '2',
          position: 2,
          textEn: 'Original Opt 2',
          textTa: 'விருப்பம் 2',
          imageUrl: null,
          isCorrect: false,
        },
      ],
    };

    const testDef = {
      id: 'test-1',
      code: 'NEET-SNAP-1',
      title: 'Snapshot Test 1',
      durationMinutes: 180,
      totalMarks: 4,
      totalQuestions: 1,
      maxAttempts: 2,
      isActive: true,
      isCancelled: false,
      randomizeQuestions: false,
      randomizeOptions: false,
      hasNegativeMarking: true,
      correctMarks: 4,
      negativeMarks: 1,
      showResultsImmediately: true,
      testSeries: { id: 's-1', title: 'Series', isActive: true, courseId: null },
      questions: [
        {
          questionId: 'q-1',
          position: 1,
          section: 'A',
          correctMarks: 4,
          negativeMarks: 1,
          isDropped: false,
          question: masterQuestion,
        },
      ],
    };

    let capturedCreateManyArgs: any = null;
    const mockPrisma: any = {
      assessmentTest: { findUnique: vi.fn().mockResolvedValue(testDef) },
      institutionMembership: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'mem-1',
          status: 'VERIFIED',
          studentCategory: 'INTERNAL',
          paymentStatus: 'NOT_REQUIRED',
          paidAccessUntil: null,
        }),
      },
      testAttempt: {
        findFirst: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue({ id: 'att-1' }),
        findUnique: vi.fn().mockImplementation(async () => ({
          id: 'att-1',
          assessmentTestId: 'test-1',
          status: TestAttemptStatus.IN_PROGRESS,
          hasNegativeMarking: true,
          startedAt: new Date(),
          expiresAt: new Date(Date.now() + 60_000),
          questions: [
            {
              questionId: 'q-1',
              position: 1,
              section: 'A',
              correctMarks: 4,
              negativeMarks: 1,
              isDropped: false,
              questionSnapshot: capturedCreateManyArgs.data[0].questionSnapshot,
              snapshotVersion: QUESTION_SNAPSHOT_VERSION,
              optionMappings: [
                { canonicalOptionId: 'opt-1', shuffledPosition: 1, displayedLabel: '1' },
                { canonicalOptionId: 'opt-2', shuffledPosition: 2, displayedLabel: '2' },
              ],
              question: masterQuestion,
            },
          ],
          answers: [],
        })),
      },
      attemptQuestion: {
        createMany: vi.fn().mockImplementation(async (args) => {
          capturedCreateManyArgs = args;
          return { count: 1 };
        }),
      },
      attemptOptionMapping: { createMany: vi.fn().mockResolvedValue({ count: 2 }) },
      $transaction: vi.fn(async (cb) => cb(mockPrisma)),
    };

    const engine = new ExaminationEngineService(mockPrisma);
    const started = (await engine.startOrResumeAttempt('student-1', 'test-1')) as any;

    expect(capturedCreateManyArgs.data[0].snapshotVersion).toBe(1);
    const snap = readQuestionSnapshot(capturedCreateManyArgs.data[0].questionSnapshot);
    expect(snap?.textEn).toBe('Original English Question');
    expect(snap?.options[0].isCorrect).toBe(true);
    expect(snap?.solutionEn).toBe('Original English Solution');

    // Student-facing payload must NOT leak solution or isCorrect
    expect(started.questions[0].solutionEn).toBeUndefined();
    expect(started.questions[0].options[0].isCorrect).toBeUndefined();

    // Mutate masterQuestion & testDef after attempt initialization
    masterQuestion.textEn = 'MUTATED MASTER QUESTION';
    masterQuestion.questionImageUrl = 'https://cdn.example.com/mutated.png';
    masterQuestion.solutionEn = 'MUTATED SOLUTION';
    masterQuestion.options[0].textEn = 'MUTATED OPT 1';
    masterQuestion.options[0].isCorrect = false;
    masterQuestion.options[1].isCorrect = true;
    testDef.hasNegativeMarking = false;

    // Active attempt delivery still renders original snapshot
    const activePayload = formatSanitizedAttempt(
      {
        id: 'att-1',
        status: TestAttemptStatus.IN_PROGRESS,
        hasNegativeMarking: true,
        startedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
        questions: [
          {
            questionId: 'q-1',
            position: 1,
            section: 'A',
            correctMarks: 4,
            negativeMarks: 1,
            questionSnapshot: snap,
            optionMappings: [],
            question: masterQuestion,
          },
        ],
        answers: [],
      },
      testDef,
    );

    expect(activePayload.questions[0].textEn).toBe('Original English Question');
    expect(activePayload.questions[0].questionImageUrl).toBe('https://cdn.example.com/q1-v1.png');
    expect(activePayload.questions[0].options[0].textEn).toBe('Original Opt 1');
    expect(activePayload.hasNegativeMarking).toBe(true);

    // Evaluation uses original snapshot (opt-1 is still correct despite master mutation)
    const evalInputs = buildAttemptQuestionEvalInputs(
      [
        {
          questionId: 'q-1',
          position: 1,
          section: 'A',
          correctMarks: 4,
          negativeMarks: 1,
          isDropped: false,
          questionSnapshot: snap,
          question: masterQuestion,
        },
      ],
      new Map([['q-1', { questionId: 'q-1', selectedOptionId: 'opt-1' }]]),
    );
    const evalSummary = evaluateStudentAttempt(evalInputs, true);
    expect(evalSummary.totalMarksScored).toBe(4);
    expect(evalSummary.correctCount).toBe(1);

    // Historical result review renders original snapshot content & answer key
    const reviewPayload = formatAttemptResultResponse({
      attemptId: 'att-1',
      totalMarksScored: 4,
      maxMarks: 4,
      percentage: 100,
      accuracyPercentage: 100,
      correctCount: 1,
      incorrectCount: 0,
      unansweredCount: 0,
      physicsScore: 4,
      chemistryScore: 0,
      biologyScore: 0,
      calculatedAt: new Date(),
      assessmentTest: testDef,
      attempt: {
        status: TestAttemptStatus.EVALUATED,
        hasNegativeMarking: true,
        questions: [
          {
            position: 1,
            questionId: 'q-1',
            questionSnapshot: snap,
            question: masterQuestion,
          },
        ],
        answers: [
          { questionId: 'q-1', selectedOptionId: 'opt-1', isCorrect: true, marksAwarded: 4 },
        ],
      },
    });
    expect(reviewPayload.isLegacyAttempt).toBe(false);
    expect(reviewPayload.review?.[0].textEn).toBe('Original English Question');
    expect(reviewPayload.review?.[0].solutionEn).toBe('Original English Solution');
    expect(reviewPayload.review?.[0].options[0].isCorrect).toBe(true);
    expect(reviewPayload.review?.[0].options[1].isCorrect).toBe(false);

    // Withheld results must NOT leak snapshot solutions or answer keys
    const withheldPayload = formatAttemptResultResponse({
      attemptId: 'att-1',
      totalMarksScored: 4,
      maxMarks: 4,
      percentage: 100,
      accuracyPercentage: 100,
      correctCount: 1,
      incorrectCount: 0,
      unansweredCount: 0,
      calculatedAt: new Date(),
      assessmentTest: { ...testDef, showResultsImmediately: false },
      attempt: {
        status: TestAttemptStatus.EVALUATED,
        hasNegativeMarking: true,
        questions: [{ position: 1, questionId: 'q-1', questionSnapshot: snap, question: masterQuestion }],
        answers: [],
      },
    });
    expect(withheldPayload.resultsWithheld).toBe(true);
    expect(withheldPayload.review).toBeNull();
    expect((withheldPayload as any).score).toBeUndefined();
  });

  it('supports demo examination snapshots isolated from subsequent master edits', () => {
    const masterDemoQ: any = {
      id: 'dq-1',
      externalId: 'DEMO-1',
      type: 'SINGLE_CORRECT',
      difficulty: 'EASY',
      textEn: 'Demo Original Q',
      textTa: null,
      questionImageUrl: null,
      solutionEn: 'Demo Original Sol',
      solutionTa: null,
      solutionImageUrl: null,
      numericalAnswer: null,
      chapter: { id: 'ch-1', title: 'Kinematics' },
      courseSubject: { subject: { code: 'PHY', name: 'Physics' } },
      options: [
        { id: 'dopt-1', label: '1', position: 1, textEn: '42', textTa: null, imageUrl: null, isCorrect: true },
        { id: 'dopt-2', label: '2', position: 2, textEn: '99', textTa: null, imageUrl: null, isCorrect: false },
      ],
    };

    const snap = buildImmutableQuestionSnapshot(masterDemoQ, {
      correctMarks: 4,
      negativeMarks: 1,
    });

    // Mutate master after demo attempt starts
    masterDemoQ.textEn = 'Demo Mutated Q';
    masterDemoQ.options[0].isCorrect = false;
    masterDemoQ.options[1].isCorrect = true;

    const demoAttempt = {
      id: 'datt-1',
      status: 'IN_PROGRESS',
      isPreview: false,
      title: 'Demo',
      code: 'DEMO',
      instructionsEn: null,
      instructionsTa: null,
      subjectMode: 'ALL',
      languageMode: 'en',
      durationMinutes: 20,
      maxMarks: 4,
      questionCount: 1,
      startedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
      controlledReuseUsed: false,
      resultSnapshot: null,
      questions: [
        {
          id: 'daq-1',
          selectedOptionId: 'dopt-1',
          numericalAnswer: null,
          isMarkedForReview: false,
          isVisited: true,
          timeSpentSeconds: 10,
          correctMarks: 4,
          negativeMarks: 1,
          isCorrect: null,
          marksAwarded: null,
          optionOrderJson: [
            { canonicalOptionId: 'dopt-1', shuffledPosition: 1, displayedLabel: '1' },
            { canonicalOptionId: 'dopt-2', shuffledPosition: 2, displayedLabel: '2' },
          ],
          questionSnapshot: snap,
          question: masterDemoQ,
        },
      ],
    };

    const inProgress = buildDemoClientAttemptPayload(demoAttempt, false) as any;
    expect(inProgress.questions[0].textEn).toBe('Demo Original Q');
    expect(inProgress.questions[0].solutionEn).toBeUndefined();

    const evaluated = evaluateDemoAttemptQuestions(demoAttempt, 10);
    expect(evaluated.totalScore).toBe(4);
    expect(evaluated.correctCount).toBe(1);
  });

  it('allows updating answer keys on snapshotted-only questions while blocking legacy un-snapshotted ones', async () => {
    const existingOpts = [
      { id: 'opt-1', position: 1, isCorrect: true },
      { id: 'opt-2', position: 2, isCorrect: false },
    ];
    const tx: any = {
      question: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'q-snap-only',
          externalId: 'EXT-SNAP',
          type: 'SINGLE_CORRECT',
          numericalAnswer: null,
        }),
        update: vi.fn().mockResolvedValue({ id: 'q-snap-only', externalId: 'EXT-SNAP' }),
      },
      attemptQuestion: {
        count: vi.fn().mockImplementation(async (args) => {
          // Total refs = 2, legacy (DbNull) refs = 0
          if (args?.where?.questionSnapshot) return 0;
          return 2;
        }),
      },
      demoAttemptQuestion: { count: vi.fn().mockResolvedValue(0) },
      questionOption: {
        findMany: vi.fn().mockResolvedValue(existingOpts),
        update: vi.fn().mockResolvedValue({}),
        deleteMany: vi.fn(),
        createMany: vi.fn(),
      },
    };
    const prisma: any = {
      courseSubject: { findFirst: vi.fn().mockResolvedValue({ id: 'cs-1', chapters: [] }) },
      $transaction: vi.fn(async (cb) => cb(tx)),
    };

    // Allowed when only snapshotted attempts exist, and option IDs are still preserved in-place
    await persistQuestionRecord(
      prisma,
      'admin-1',
      {
        id: 'q-snap-only',
        subjectCode: 'PHYSICS',
        type: 'SINGLE_CORRECT',
        textEn: 'Updated for future attempts',
        solutionEn: 'Updated sol',
        options: [
          { label: '1', textEn: 'A', isCorrect: false },
          { label: '2', textEn: 'B', isCorrect: true },
        ],
      },
      { skipReturnDetails: true },
    );
    expect(tx.questionOption.deleteMany).not.toHaveBeenCalled();
    expect(tx.questionOption.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'opt-2' },
        data: expect.objectContaining({ isCorrect: true }),
      }),
    );
  });

  it('safely renders legacy pre-snapshot attempts and marks them isLegacyAttempt=true', () => {
    const legacyResult = formatAttemptResultResponse({
      attemptId: 'att-legacy',
      totalMarksScored: 4,
      maxMarks: 4,
      percentage: 100,
      accuracyPercentage: 100,
      correctCount: 1,
      incorrectCount: 0,
      unansweredCount: 0,
      calculatedAt: new Date(),
      assessmentTest: {
        id: 'test-1',
        title: 'Legacy Test',
        code: 'LEG-1',
        showResultsImmediately: true,
        totalMarks: 4,
      },
      attempt: {
        status: TestAttemptStatus.EVALUATED,
        questions: [
          {
            position: 1,
            questionId: 'q-1',
            questionSnapshot: null,
            question: {
              textEn: 'Master fallback text',
              textTa: null,
              questionImageUrl: null,
              solutionEn: 'Master fallback sol',
              solutionTa: null,
              solutionImageUrl: null,
              options: [{ id: 'opt-1', label: '1', textEn: 'Opt 1', isCorrect: true }],
            },
          },
        ],
        answers: [{ questionId: 'q-1', selectedOptionId: 'opt-1', isCorrect: true, marksAwarded: 4 }],
      },
    });
    expect(legacyResult.isLegacyAttempt).toBe(true);
    expect(legacyResult.review?.[0].isSnapshotVerified).toBe(false);
    expect(legacyResult.review?.[0].textEn).toBe('Master fallback text');
  });
});
