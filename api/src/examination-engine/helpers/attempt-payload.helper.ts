import { normalizeOptionLabel } from '../../common/utils/option-label.util.js';
import { resolveSnapshotOrLegacy } from '../../common/utils/question-snapshot.util.js';
import { buildQuestionMediaProxyUrl } from '../../question-bank/question-media-path.util.js';

/**
 * Formats an active or resumed attempt payload for the student exam runner.
 * Prefers immutable `questionSnapshot` when present; falls back to `question`
 * only for legacy pre-snapshot attempts.
 * CRITICAL SECURITY RULE: Never includes `isCorrect`, `solutionEn`, `solutionTa`, or `solutionImageUrl`.
 */
export function formatSanitizedAttempt(attempt: any, test: any) {
  const now = Date.now();
  const expiresAtMs = attempt.expiresAt.getTime();
  const secondsRemaining = Math.max(0, Math.floor((expiresAtMs - now) / 1000));

  const answersMap = new Map(
    (attempt.answers || []).map((a: any) => [
      a.questionId,
      {
        selectedOptionId: a.selectedOptionId,
        numericalAnswer: a.numericalAnswer,
        isMarkedForReview: a.isMarkedForReview,
        isVisited: a.isVisited,
        timeSpentSeconds: a.timeSpentSeconds,
      },
    ]),
  );

  const subjectsMap = new Map<
    string,
    { name: string; code: string; count: number }
  >();

  const sanitizedQuestions = attempt.questions.map((aq: any) => {
    const snap = resolveSnapshotOrLegacy(aq.questionSnapshot, aq.snapshotVersion);
    const q = aq.question;
    const subName = snap?.subjectName || q.courseSubject?.subject?.name || 'General';
    const subCode = snap?.subjectCode || q.courseSubject?.subject?.code || 'GEN';

    if (!subjectsMap.has(subCode)) {
      subjectsMap.set(subCode, { name: subName, code: subCode, count: 0 });
    }
    subjectsMap.get(subCode)!.count++;

    const optMapByCanonical = new Map<string, any>(
      (aq.optionMappings || []).map((m: any) => [m.canonicalOptionId, m]),
    );

    const qId = snap?.questionId ?? q?.id ?? aq.questionId;
    const examMediaCtx = {
      scope: 'exam' as const,
      attemptId: attempt.id,
      questionId: qId,
    };
    const sourceOptions = snap ? snap.options : q.options;
    const mappedOptions = sourceOptions.map((opt: any) => {
      const mapping = optMapByCanonical.get(opt.id);
      const fallbackLabel = normalizeOptionLabel(opt.label) || opt.label;
      return {
        id: opt.id,
        label: mapping ? mapping.displayedLabel : fallbackLabel,
        position: mapping ? mapping.shuffledPosition : opt.position,
        textEn: opt.textEn,
        textTa: opt.textTa,
        imageUrl: buildQuestionMediaProxyUrl(opt.imageUrl, examMediaCtx),
      };
    });

    mappedOptions.sort((a: any, b: any) => a.position - b.position);

    const savedAnswer = answersMap.get(aq.questionId ?? q?.id);

    return {
      id: qId,
      position: aq.position,
      section: aq.section,
      subject: subName,
      subjectCode: subCode,
      chapterTitle: snap ? snap.chapterTitle : q.chapter?.title || null,
      difficulty: snap?.difficulty ?? q.difficulty,
      type: snap?.type ?? q.type,
      textEn: snap ? snap.textEn : q.textEn,
      textTa: snap ? snap.textTa : q.textTa,
      questionImageUrl: buildQuestionMediaProxyUrl(
        snap ? snap.questionImageUrl : q.questionImageUrl,
        examMediaCtx,
      ),
      correctMarks: snap?.correctMarks ?? aq.correctMarks,
      negativeMarks: snap?.negativeMarks ?? aq.negativeMarks,
      options: mappedOptions,
      savedAnswer: savedAnswer || null,
    };
  });

  return {
    attemptId: attempt.id,
    testId: test.id,
    status: attempt.status,
    title: test.title,
    code: test.code,
    instructionsEn: test.instructionsEn,
    instructionsTa: test.instructionsTa,
    durationMinutes: test.durationMinutes,
    totalMarks: test.totalMarks,
    hasNegativeMarking: Boolean(
      attempt.hasNegativeMarking ?? test.hasNegativeMarking,
    ),
    correctMarks: test.correctMarks ?? 4,
    negativeMarks: test.negativeMarks ?? 1,
    totalQuestions: sanitizedQuestions.length,
    startedAt: attempt.startedAt.toISOString(),
    expiresAt: attempt.expiresAt.toISOString(),
    secondsRemaining,
    subjects: Array.from(subjectsMap.values()),
    questions: sanitizedQuestions,
  };
}

export function formatAttemptResultResponse(result: any) {
  const showResults = Boolean(result.assessmentTest?.showResultsImmediately);
  const testSummary = {
    id: result.assessmentTest.id,
    title: result.assessmentTest.title,
    code: result.assessmentTest.code,
    showResultsImmediately: showResults,
    totalMarks: result.assessmentTest.totalMarks,
    passingMarks: result.assessmentTest.passingMarks ?? null,
    hasNegativeMarking: Boolean(
      result.attempt?.hasNegativeMarking ??
        result.assessmentTest.hasNegativeMarking ??
        true,
    ),
    correctMarks: result.assessmentTest.correctMarks ?? 4,
    negativeMarks: result.assessmentTest.negativeMarks ?? 1,
  };

  if (!showResults) {
    return {
      attemptId: result.attemptId,
      status: result.attempt?.status ?? 'EVALUATED',
      resultsWithheld: true,
      test: testSummary,
      calculatedAt: result.calculatedAt.toISOString(),
      review: null,
    };
  }

  const answersByQ = new Map<string, any>(
    result.attempt.answers.map((a: any) => [a.questionId, a]),
  );

  const questionsList = result.attempt.questions || [];
  const isLegacyAttempt = questionsList.some(
    (aq: any) => !resolveSnapshotOrLegacy(aq.questionSnapshot, aq.snapshotVersion),
  );

  return {
    attemptId: result.attemptId,
    status: result.attempt?.status ?? 'EVALUATED',
    resultsWithheld: false,
    isLegacyAttempt,
    test: testSummary,
    score: result.totalMarksScored,
    maxMarks: result.maxMarks,
    percentage: result.percentage,
    accuracy: result.accuracyPercentage,
    correctCount: result.correctCount,
    incorrectCount: result.incorrectCount,
    unansweredCount: result.unansweredCount,
    physicsScore: result.physicsScore,
    chemistryScore: result.chemistryScore,
    biologyScore: result.biologyScore,
    botanyScore: result.botanyScore,
    zoologyScore: result.zoologyScore,
    subjectBreakdown: result.subjectBreakdown,
    calculatedAt: result.calculatedAt.toISOString(),
    review: questionsList.map((aq: any) => {
      const snap = resolveSnapshotOrLegacy(aq.questionSnapshot, aq.snapshotVersion);
      const userAns = answersByQ.get(aq.questionId);
      const sourceOptions = snap ? snap.options : aq.question.options;
      const resultMediaCtx = {
        scope: 'exam-result' as const,
        attemptId: result.attemptId,
        questionId: aq.questionId,
      };
      return {
        position: aq.position,
        questionId: aq.questionId,
        isSnapshotVerified: Boolean(snap),
        textEn: snap ? snap.textEn : aq.question.textEn,
        textTa: snap ? snap.textTa : aq.question.textTa,
        questionImageUrl: buildQuestionMediaProxyUrl(
          snap ? snap.questionImageUrl : aq.question.questionImageUrl,
          resultMediaCtx,
        ),
        solutionEn: snap ? snap.solutionEn : aq.question.solutionEn,
        solutionTa: snap ? snap.solutionTa : aq.question.solutionTa,
        solutionImageUrl: buildQuestionMediaProxyUrl(
          snap ? snap.solutionImageUrl : aq.question.solutionImageUrl,
          resultMediaCtx,
        ),
        options: sourceOptions.map((o: any, optIdx: number) => {
          const normalized = normalizeOptionLabel(o.label);
          const label = /^[0-9]+$/.test(normalized)
            ? normalized
            : String(optIdx + 1);
          return {
            id: o.id,
            label,
            textEn: o.textEn,
            textTa: o.textTa,
            imageUrl: buildQuestionMediaProxyUrl(o.imageUrl, resultMediaCtx),
            isCorrect: o.isCorrect,
          };
        }),
        selectedOptionId: userAns?.selectedOptionId || null,
        isCorrect: userAns?.isCorrect ?? false,
        marksAwarded: userAns?.marksAwarded ?? 0,
      };
    }),
  };
}
