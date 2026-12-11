import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';

const UUID_V4_OR_ANY_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BATCH_IDS = 100;
const MAX_RECONCILE_ENTRIES = 200;
const MAX_STORED_STATES_RETURNED = 500;

export interface UpdateDppStateInput {
  isPracticed?: boolean;
  isBookmarked?: boolean;
}

export interface LegacyDppReconcileEntry {
  questionId: string;
  isPracticed?: boolean;
  isBookmarked?: boolean;
}

export interface DppStateDto {
  isPracticed: boolean;
  isBookmarked: boolean;
  practicedAt: string | null;
  bookmarkedAt: string | null;
}

export interface DppStatesResponse {
  practicedIds: string[];
  bookmarkedIds: string[];
  states: Record<string, DppStateDto>;
}

@Injectable()
export class StudentDppService {
  constructor(private readonly prisma: PrismaService) {}

  private assertStudentProfile(profileId: string | null): string {
    if (!profileId || !UUID_V4_OR_ANY_REGEX.test(profileId)) {
      throw new ForbiddenException('An active student profile is required.');
    }
    return profileId;
  }

  private buildPermittedQuestionWhere(questionFilter: { id: string } | { id: { in: string[] } }) {
    return {
      ...questionFilter,
      isActive: true,
      courseSubject: {
        isActive: true,
        course: { isActive: true },
        subject: { isActive: true },
      },
      OR: [{ chapterId: null }, { chapter: { isActive: true } }],
    };
  }

  private formatStatesResponse(
    rows: Array<{
      questionId: string;
      isPracticed: boolean;
      isBookmarked: boolean;
      practicedAt: Date | null;
      bookmarkedAt: Date | null;
    }>,
  ): DppStatesResponse {
    const practicedIds: string[] = [];
    const bookmarkedIds: string[] = [];
    const states: Record<string, DppStateDto> = {};

    for (const row of rows) {
      if (row.isPracticed) practicedIds.push(row.questionId);
      if (row.isBookmarked) bookmarkedIds.push(row.questionId);
      states[row.questionId] = {
        isPracticed: row.isPracticed,
        isBookmarked: row.isBookmarked,
        practicedAt: row.practicedAt ? row.practicedAt.toISOString() : null,
        bookmarkedAt: row.bookmarkedAt ? row.bookmarkedAt.toISOString() : null,
      };
    }

    return { practicedIds, bookmarkedIds, states };
  }

  async getStates(
    profileId: string | null,
    questionIds?: string[],
  ): Promise<DppStatesResponse> {
    const studentProfileId = this.assertStudentProfile(profileId);

    let boundedIds: string[] | undefined;
    if (questionIds && questionIds.length > 0) {
      boundedIds = Array.from(
        new Set(
          questionIds
            .map((id) => id.trim())
            .filter((id) => UUID_V4_OR_ANY_REGEX.test(id)),
        ),
      ).slice(0, MAX_BATCH_IDS);

      if (boundedIds.length === 0) {
        return { practicedIds: [], bookmarkedIds: [], states: {} };
      }
    }

    const rows = await this.prisma.studentDppState.findMany({
      where: {
        studentProfileId,
        ...(boundedIds ? { questionId: { in: boundedIds } } : {}),
      },
      select: {
        questionId: true,
        isPracticed: true,
        isBookmarked: true,
        practicedAt: true,
        bookmarkedAt: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: MAX_STORED_STATES_RETURNED,
    });

    return this.formatStatesResponse(rows);
  }

  async updateState(
    profileId: string | null,
    questionId: string,
    input: UpdateDppStateInput,
  ) {
    const studentProfileId = this.assertStudentProfile(profileId);

    if (!UUID_V4_OR_ANY_REGEX.test(questionId)) {
      throw new BadRequestException('Invalid DPP question identifier.');
    }
    if (
      typeof input.isPracticed !== 'boolean' &&
      typeof input.isBookmarked !== 'boolean'
    ) {
      throw new BadRequestException(
        'At least one boolean field (isPracticed or isBookmarked) is required.',
      );
    }

    const permittedQuestion = await this.prisma.question.findFirst({
      where: this.buildPermittedQuestionWhere({ id: questionId }),
      select: { id: true },
    });
    if (!permittedQuestion) {
      throw new NotFoundException('DPP question not found or unavailable.');
    }

    const now = new Date();
    const createData = {
      studentProfileId,
      questionId,
      isPracticed: input.isPracticed ?? false,
      practicedAt: input.isPracticed ? now : null,
      isBookmarked: input.isBookmarked ?? false,
      bookmarkedAt: input.isBookmarked ? now : null,
    };
    const updateData: {
      isPracticed?: boolean;
      practicedAt?: Date | null;
      isBookmarked?: boolean;
      bookmarkedAt?: Date | null;
    } = {};

    if (typeof input.isPracticed === 'boolean') {
      updateData.isPracticed = input.isPracticed;
      updateData.practicedAt = input.isPracticed ? now : null;
    }
    if (typeof input.isBookmarked === 'boolean') {
      updateData.isBookmarked = input.isBookmarked;
      updateData.bookmarkedAt = input.isBookmarked ? now : null;
    }

    const saved = await this.prisma.studentDppState.upsert({
      where: {
        studentProfileId_questionId: {
          studentProfileId,
          questionId,
        },
      },
      create: createData,
      update: updateData,
      select: {
        questionId: true,
        isPracticed: true,
        isBookmarked: true,
        practicedAt: true,
        bookmarkedAt: true,
      },
    });

    return {
      questionId: saved.questionId,
      isPracticed: saved.isPracticed,
      isBookmarked: saved.isBookmarked,
      practicedAt: saved.practicedAt ? saved.practicedAt.toISOString() : null,
      bookmarkedAt: saved.bookmarkedAt ? saved.bookmarkedAt.toISOString() : null,
    };
  }

  async reconcileLegacyStates(
    profileId: string | null,
    entries: LegacyDppReconcileEntry[],
  ) {
    const studentProfileId = this.assertStudentProfile(profileId);

    if (!Array.isArray(entries)) {
      throw new BadRequestException('entries must be an array.');
    }
    if (entries.length > MAX_RECONCILE_ENTRIES) {
      throw new BadRequestException(
        `A maximum of ${MAX_RECONCILE_ENTRIES} legacy DPP entries can be reconciled per request.`,
      );
    }

    const normalizedMap = new Map<
      string,
      { isPracticed: boolean; isBookmarked: boolean }
    >();
    let rejectedCount = 0;

    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') {
        rejectedCount += 1;
        continue;
      }
      const qId =
        typeof entry.questionId === 'string' ? entry.questionId.trim() : '';
      const practiced = Boolean(entry.isPracticed);
      const bookmarked = Boolean(entry.isBookmarked);
      if (!UUID_V4_OR_ANY_REGEX.test(qId) || (!practiced && !bookmarked)) {
        rejectedCount += 1;
        continue;
      }
      const prev = normalizedMap.get(qId);
      normalizedMap.set(qId, {
        isPracticed: Boolean(prev?.isPracticed || practiced),
        isBookmarked: Boolean(prev?.isBookmarked || bookmarked),
      });
    }

    const candidateIds = Array.from(normalizedMap.keys());
    if (candidateIds.length === 0) {
      const current = await this.getStates(studentProfileId);
      return {
        importedCount: 0,
        alreadySyncedCount: 0,
        rejectedCount,
        ...current,
      };
    }

    const permittedQuestions = await this.prisma.question.findMany({
      where: this.buildPermittedQuestionWhere({ id: { in: candidateIds } }),
      select: { id: true },
    });
    const permittedSet = new Set(permittedQuestions.map((q) => q.id));
    rejectedCount += candidateIds.length - permittedSet.size;

    const existingRows = await this.prisma.studentDppState.findMany({
      where: {
        studentProfileId,
        questionId: { in: Array.from(permittedSet) },
      },
      select: {
        questionId: true,
        isPracticed: true,
        isBookmarked: true,
        practicedAt: true,
        bookmarkedAt: true,
      },
    });
    const existingMap = new Map(existingRows.map((r) => [r.questionId, r]));

    const now = new Date();
    let importedCount = 0;
    let alreadySyncedCount = 0;

    const ops: Array<{
      questionId: string;
      create: {
        studentProfileId: string;
        questionId: string;
        isPracticed: boolean;
        practicedAt: Date | null;
        isBookmarked: boolean;
        bookmarkedAt: Date | null;
      };
      update: {
        isPracticed: boolean;
        practicedAt: Date | null;
        isBookmarked: boolean;
        bookmarkedAt: Date | null;
      };
    }> = [];
    for (const qId of permittedSet) {
      const legacy = normalizedMap.get(qId)!;
      const existing = existingMap.get(qId);
      const nextPracticed = Boolean(existing?.isPracticed || legacy.isPracticed);
      const nextBookmarked = Boolean(
        existing?.isBookmarked || legacy.isBookmarked,
      );

      if (
        existing &&
        existing.isPracticed === nextPracticed &&
        existing.isBookmarked === nextBookmarked
      ) {
        alreadySyncedCount += 1;
        continue;
      }

      importedCount += 1;
      ops.push({
        questionId: qId,
        create: {
          studentProfileId,
          questionId: qId,
          isPracticed: nextPracticed,
          practicedAt: nextPracticed ? now : null,
          isBookmarked: nextBookmarked,
          bookmarkedAt: nextBookmarked ? now : null,
        },
        update: {
          isPracticed: nextPracticed,
          practicedAt: existing?.practicedAt ?? (nextPracticed ? now : null),
          isBookmarked: nextBookmarked,
          bookmarkedAt:
            existing?.bookmarkedAt ?? (nextBookmarked ? now : null),
        },
      });
    }

    if (ops.length > 0) {
      if (typeof this.prisma.$transaction === 'function') {
        await this.prisma.$transaction(
          async (tx) => {
            for (const op of ops) {
              await tx.studentDppState.upsert({
                where: {
                  studentProfileId_questionId: {
                    studentProfileId,
                    questionId: op.questionId,
                  },
                },
                create: op.create,
                update: op.update,
              });
            }
          },
          { maxWait: 15_000, timeout: 30_000 },
        );
      } else {
        await Promise.all(
          ops.map((op) =>
            this.prisma.studentDppState.upsert({
              where: {
                studentProfileId_questionId: {
                  studentProfileId,
                  questionId: op.questionId,
                },
              },
              create: op.create,
              update: op.update,
            }),
          ),
        );
      }
    }

    const current = await this.getStates(studentProfileId);
    return {
      importedCount,
      alreadySyncedCount,
      rejectedCount,
      ...current,
    };
  }
}
