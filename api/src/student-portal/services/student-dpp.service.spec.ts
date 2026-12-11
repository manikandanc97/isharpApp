import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { StudentDppService } from './student-dpp.service.js';

const STUDENT_A = '11111111-1111-4111-8111-111111111111';
const QUESTION_1 = '22222222-2222-4222-8222-222222222222';
const QUESTION_2 = '33333333-3333-4333-8333-333333333333';

describe('StudentDppService', () => {
  it('requires an active student profile UUID', async () => {
    const prisma = {} as never;
    const service = new StudentDppService(prisma);

    await expect(service.getStates(null)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects invalid or unauthorized DPP questions on update', async () => {
    const prisma = {
      question: {
        findFirst: vi.fn().mockResolvedValue(null),
      },
    } as never;
    const service = new StudentDppService(prisma);

    await expect(
      service.updateState(STUDENT_A, 'not-a-uuid', { isBookmarked: true }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.updateState(STUDENT_A, QUESTION_1, { isBookmarked: true }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('upserts practiced and bookmarked states idempotently scoped to studentProfileId', async () => {
    const now = new Date();
    const upsert = vi.fn().mockResolvedValue({
      questionId: QUESTION_1,
      isPracticed: true,
      isBookmarked: true,
      practicedAt: now,
      bookmarkedAt: now,
    });
    const prisma = {
      question: { findFirst: vi.fn().mockResolvedValue({ id: QUESTION_1 }) },
      studentDppState: { upsert },
    } as never;
    const service = new StudentDppService(prisma);

    const result = await service.updateState(STUDENT_A, QUESTION_1, {
      isPracticed: true,
      isBookmarked: true,
    });

    expect(result.isPracticed).toBe(true);
    expect(result.isBookmarked).toBe(true);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          studentProfileId_questionId: {
            studentProfileId: STUDENT_A,
            questionId: QUESTION_1,
          },
        },
      }),
    );
  });

  it('reconciles legacy browser entries safely without overwriting existing true values or accepting invalid questions', async () => {
    const upsert = vi.fn().mockResolvedValue({});
    const prisma = {
      question: {
        findMany: vi.fn().mockResolvedValue([{ id: QUESTION_1 }]),
      },
      studentDppState: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([
            {
              questionId: QUESTION_1,
              isPracticed: true,
              isBookmarked: false,
              practicedAt: new Date('2026-12-01T00:00:00Z'),
              bookmarkedAt: null,
            },
          ])
          .mockResolvedValueOnce([
            {
              questionId: QUESTION_1,
              isPracticed: true,
              isBookmarked: true,
              practicedAt: new Date('2026-12-01T00:00:00Z'),
              bookmarkedAt: new Date(),
            },
          ]),
        upsert,
      },
    } as never;
    const service = new StudentDppService(prisma);

    const res = await service.reconcileLegacyStates(STUDENT_A, [
      { questionId: QUESTION_1, isPracticed: false, isBookmarked: true },
      { questionId: QUESTION_2, isPracticed: true }, // unauthorized / missing in DB
      { questionId: 'bad-id', isPracticed: true },
    ]);

    expect(res.importedCount).toBe(1);
    expect(res.rejectedCount).toBe(2);
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          isPracticed: true, // preserved true!
          isBookmarked: true,
        }),
      }),
    );
  });
});
