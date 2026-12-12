import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CandidateQuestionRecord } from './demo-test-eligibility.helper.js';
import {
  normalizeDemoConfigRecord,
  sanitizeDemoSettingsInput,
} from './demo-test-config.normalizer.js';
import type {
  DemoTestConfigurationPayload,
  LanguageMode,
  PoolMode,
} from './demo-test.types.js';

@Injectable()
export class DemoTestConfigurationService {
  constructor(private readonly prisma: PrismaService) {}

  async get(_isAdmin = false): Promise<DemoTestConfigurationPayload> {
    const record = await this.prisma.demoTestConfiguration.findUnique({
      where: { id: 'login-demo' },
    });
    return normalizeDemoConfigRecord(record);
  }

  async update(body: unknown, actorUserId?: string | null) {
    const existing = await this.get(true);
    const sanitized = sanitizeDemoSettingsInput(body, existing);

    await this.prisma.demoTestConfiguration.upsert({
      where: { id: 'login-demo' },
      create: {
        id: 'login-demo',
        ...sanitized,
        countOptions: sanitized.countOptions as never,
        blueprints: sanitized.blueprints as never,
        selectionRules: sanitized.selectionRules as never,
      },
      update: {
        ...sanitized,
        countOptions: sanitized.countOptions as never,
        blueprints: sanitized.blueprints as never,
        selectionRules: sanitized.selectionRules as never,
      },
    });

    await this.prisma.demoAdminAuditLog.create({
      data: {
        actorUserId: actorUserId ?? null,
        action: 'UPDATE_DEMO_SETTINGS',
        details: {
          isEnabled: sanitized.isEnabled,
          examCategory: sanitized.examCategory,
          defaultQuestionCount: sanitized.defaultQuestionCount,
          defaultDurationMinutes: sanitized.defaultDurationMinutes,
          allowedSubjects: sanitized.allowedSubjects,
        } as never,
      },
    });

    return this.get(true);
  }

  /**
   * Automatically pulls eligible questions from the Question Bank,
   * excluding inactive, restricted, and protected/upcoming exam questions.
   */
  async fetchPoolCandidates(
    _poolMode?: PoolMode,
  ): Promise<CandidateQuestionRecord[]> {
    const now = new Date();
    return this.prisma.question.findMany({
      where: {
        isActive: true,
        isRestrictedForDemo: false,
        type: { not: 'MULTIPLE_CORRECT' },
        assessmentQuestions: {
          none: {
            assessmentTest: {
              isCancelled: false,
              OR: [
                { isActive: false },
                { scheduledAt: { gt: now } },
                { availableUntil: { gt: now } },
                { testSeries: { isActive: false } },
              ],
            },
          },
        },
      },
      select: {
        id: true,
        externalId: true,
        type: true,
        language: true,
        difficulty: true,
        textEn: true,
        textTa: true,
        questionImageUrl: true,
        numericalAnswer: true,
        contentFingerprint: true,
        equivalentFingerprint: true,
        correctMarks: true,
        negativeMarks: true,
        isActive: true,
        isRestrictedForDemo: true,
        chapterId: true,
        chapter: { select: { id: true, title: true } },
        courseSubject: {
          select: { subject: { select: { code: true, name: true } } },
        },
        options: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            label: true,
            textEn: true,
            textTa: true,
            imageUrl: true,
            isCorrect: true,
            position: true,
          },
        },
      },
    }) as Promise<CandidateQuestionRecord[]>;
  }

  /**
   * Lightweight candidate query for Demo paper selection: pushes option
   * eligibility checks into SQL and omits option/text payloads for
   * unselected pool questions, reducing network transfer from ~18s to ~2s.
   */
  async fetchPoolSelectionCandidates(
    _poolMode?: PoolMode,
    languageMode: LanguageMode = 'en',
  ): Promise<CandidateQuestionRecord[]> {
    const now = new Date();
    const taQuestionFilter =
      languageMode === 'ta'
        ? [
            {
              OR: [
                { textTa: { not: null } },
                { questionImageUrl: { not: null } },
              ],
            },
          ]
        : [];
    const taOptionFilter =
      languageMode === 'ta'
        ? {
            options: {
              none: {
                AND: [
                  { OR: [{ textTa: null }, { textTa: '' }] },
                  { OR: [{ imageUrl: null }, { imageUrl: '' }] },
                ],
              },
            },
          }
        : {};

    const rows = await this.prisma.question.findMany({
      where: {
        isActive: true,
        isRestrictedForDemo: false,
        type: { not: 'MULTIPLE_CORRECT' },
        AND: [
          {
            OR: [
              { textEn: { not: null } },
              { questionImageUrl: { not: null } },
            ],
          },
          ...taQuestionFilter,
          {
            OR: [
              { type: 'NUMERICAL', numericalAnswer: { not: null } },
              {
                type: { not: 'NUMERICAL' },
                options: {
                  some: { isCorrect: true },
                  none: {
                    AND: [
                      { OR: [{ textEn: null }, { textEn: '' }] },
                      { OR: [{ imageUrl: null }, { imageUrl: '' }] },
                    ],
                  },
                },
                ...taOptionFilter,
              },
            ],
          },
        ],
        assessmentQuestions: {
          none: {
            assessmentTest: {
              isCancelled: false,
              OR: [
                { isActive: false },
                { scheduledAt: { gt: now } },
                { availableUntil: { gt: now } },
                { testSeries: { isActive: false } },
              ],
            },
          },
        },
      },
      select: {
        id: true,
        externalId: true,
        type: true,
        language: true,
        difficulty: true,
        questionImageUrl: true,
        numericalAnswer: true,
        contentFingerprint: true,
        equivalentFingerprint: true,
        correctMarks: true,
        negativeMarks: true,
        isActive: true,
        isRestrictedForDemo: true,
        chapterId: true,
        courseSubject: {
          select: { subject: { select: { code: true, name: true } } },
        },
        _count: { select: { options: true } },
      },
    });

    const candidates: CandidateQuestionRecord[] = [];
    for (const row of rows) {
      if (row.type !== 'NUMERICAL' && row._count.options < 2) {
        continue;
      }
      const placeholderOptions =
        row.type === 'NUMERICAL'
          ? []
          : Array.from({ length: row._count.options }, (_, idx) => ({
              id: `placeholder-${idx}`,
              label: String.fromCharCode(65 + idx),
              textEn: 'ok',
              textTa: languageMode === 'ta' ? 'ok' : null,
              imageUrl: null,
              isCorrect: idx === 0,
              position: idx + 1,
            }));

      candidates.push({
        id: row.id,
        externalId: row.externalId,
        type: row.type,
        language: row.language,
        difficulty: row.difficulty,
        textEn: row.questionImageUrl ? null : 'ok',
        textTa: languageMode === 'ta' && !row.questionImageUrl ? 'ok' : null,
        questionImageUrl: row.questionImageUrl,
        solutionEn: null,
        solutionTa: null,
        solutionImageUrl: null,
        numericalAnswer: row.numericalAnswer,
        contentFingerprint: row.contentFingerprint,
        equivalentFingerprint: row.equivalentFingerprint,
        correctMarks: row.correctMarks,
        negativeMarks: row.negativeMarks,
        isActive: row.isActive,
        isRestrictedForDemo: row.isRestrictedForDemo,
        chapterId: row.chapterId,
        chapter: null,
        courseSubject: row.courseSubject,
        options: placeholderOptions,
      });
    }
    return candidates;
  }

  /**
   * Fetches full question + option records only for the selected Demo attempt questions.
   */
  async fetchQuestionsByIds(ids: string[]): Promise<CandidateQuestionRecord[]> {
    if (ids.length === 0) return [];
    return this.prisma.question.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        externalId: true,
        type: true,
        language: true,
        difficulty: true,
        textEn: true,
        textTa: true,
        questionImageUrl: true,
        numericalAnswer: true,
        contentFingerprint: true,
        equivalentFingerprint: true,
        correctMarks: true,
        negativeMarks: true,
        isActive: true,
        isRestrictedForDemo: true,
        chapterId: true,
        chapter: { select: { id: true, title: true } },
        courseSubject: {
          select: { subject: { select: { code: true, name: true } } },
        },
        options: {
          orderBy: { position: 'asc' },
          select: {
            id: true,
            label: true,
            textEn: true,
            textTa: true,
            imageUrl: true,
            isCorrect: true,
            position: true,
          },
        },
      },
    }) as Promise<CandidateQuestionRecord[]>;
  }
}
