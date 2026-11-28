import { InternalServerErrorException } from '@nestjs/common';
import { normalizeOptionLabel } from './option-label.util.js';

export const QUESTION_SNAPSHOT_VERSION = 1;

export interface ImmutableOptionSnapshot {
  id: string;
  label: string;
  position: number;
  textEn: string | null;
  textTa: string | null;
  imageUrl: string | null;
  isCorrect: boolean;
}

export interface ImmutableQuestionSnapshot {
  snapshotVersion: number;
  capturedAt: string;
  questionId: string;
  externalId: string | null;
  type: string;
  difficulty: string;
  language: string | null;
  subjectCode: string;
  subjectName: string;
  chapterId: string | null;
  chapterTitle: string | null;
  textEn: string | null;
  textTa: string | null;
  questionImageUrl: string | null;
  numericalAnswer: string | null;
  solutionEn: string | null;
  solutionTa: string | null;
  solutionImageUrl: string | null;
  correctMarks: number;
  negativeMarks: number;
  hasNegativeMarking?: boolean;
  options: ImmutableOptionSnapshot[];
}

export interface SnapshotSourceQuestion {
  id: string;
  externalId?: string | null;
  type?: string | null;
  difficulty?: string | null;
  language?: string | null;
  textEn?: string | null;
  textTa?: string | null;
  questionImageUrl?: string | null;
  numericalAnswer?: string | null;
  solutionEn?: string | null;
  solutionTa?: string | null;
  solutionImageUrl?: string | null;
  chapter?: { id?: string | null; title?: string | null } | null;
  courseSubject?: {
    subject?: { code?: string | null; name?: string | null } | null;
  } | null;
  options: Array<{
    id: string;
    label?: string | null;
    position?: number | null;
    textEn?: string | null;
    textTa?: string | null;
    imageUrl?: string | null;
    isCorrect: boolean;
  }>;
}

export function buildImmutableQuestionSnapshot(
  question: SnapshotSourceQuestion,
  marking: {
    correctMarks: number;
    negativeMarks: number;
    hasNegativeMarking?: boolean;
  },
  capturedAt: Date = new Date(),
): ImmutableQuestionSnapshot {
  const sortedOptions = [...(question.options ?? [])].sort(
    (a, b) => (a.position ?? 0) - (b.position ?? 0),
  );

  return {
    snapshotVersion: QUESTION_SNAPSHOT_VERSION,
    capturedAt: capturedAt.toISOString(),
    questionId: question.id,
    externalId: question.externalId ?? null,
    type: question.type ?? 'SINGLE_CORRECT',
    difficulty: question.difficulty ?? 'MEDIUM',
    language: question.language ?? null,
    subjectCode: question.courseSubject?.subject?.code ?? 'GEN',
    subjectName: question.courseSubject?.subject?.name ?? 'General',
    chapterId: question.chapter?.id ?? null,
    chapterTitle: question.chapter?.title ?? null,
    textEn: question.textEn ?? null,
    textTa: question.textTa ?? null,
    questionImageUrl: question.questionImageUrl ?? null,
    numericalAnswer: question.numericalAnswer ?? null,
    solutionEn: question.solutionEn ?? null,
    solutionTa: question.solutionTa ?? null,
    solutionImageUrl: question.solutionImageUrl ?? null,
    correctMarks: marking.correctMarks,
    negativeMarks: marking.negativeMarks,
    ...(marking.hasNegativeMarking !== undefined
      ? { hasNegativeMarking: marking.hasNegativeMarking }
      : {}),
    options: sortedOptions.map((opt, idx) => ({
      id: opt.id,
      label: normalizeOptionLabel(opt.label ?? '') || String(idx + 1),
      position: opt.position ?? idx + 1,
      textEn: opt.textEn ?? null,
      textTa: opt.textTa ?? null,
      imageUrl: opt.imageUrl ?? null,
      isCorrect: Boolean(opt.isCorrect),
    })),
  };
}

export function readQuestionSnapshot(
  raw: unknown,
): ImmutableQuestionSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.snapshotVersion !== 'number' ||
    typeof obj.questionId !== 'string' ||
    !Array.isArray(obj.options)
  ) {
    return null;
  }
  return obj as unknown as ImmutableQuestionSnapshot;
}

/**
 * Resolves a question snapshot while preventing corrupted snapshotted attempts
 * (`snapshotVersion > 0`) from silently falling back to mutable master data.
 * Only legacy pre-snapshot attempts (`snapshotVersion === 0`) may fall back.
 */
export function resolveSnapshotOrLegacy(
  raw: unknown,
  snapshotVersion?: number | null,
): ImmutableQuestionSnapshot | null {
  const parsed = readQuestionSnapshot(raw);
  if ((snapshotVersion ?? 0) > 0 && !parsed) {
    throw new InternalServerErrorException(
      'Examination question snapshot is corrupted or missing',
    );
  }
  return parsed;
}
