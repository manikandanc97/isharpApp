import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { PrismaService, withTransientDbRetry } from '../../prisma/prisma.service.js';
import { QuestionDuplicateDetectionService } from '../question-duplicate-detection.service.js';
import {
  persistQuestionRecord,
  type QuestionSavePolicy,
} from '../question-persistence.helper.js';
import { runImportPreflight } from '../question-preflight.helper.js';
import {
  int,
  isUniqueConstraintError,
  obj,
  str,
} from '../question-validation.helper.js';
import type { ImportRowResult } from '../question-bank.service.js';

@Injectable()
export class QuestionImportService {
  private readonly duplicateService: QuestionDuplicateDetectionService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() duplicateService?: QuestionDuplicateDetectionService,
  ) {
    this.duplicateService =
      duplicateService ?? new QuestionDuplicateDetectionService();
  }

  async importQuestions(
    profileId: string | null,
    body: unknown,
    saveQuestionFn?: (
      profileId: string | null,
      row: unknown,
      policy: QuestionSavePolicy,
    ) => ReturnType<typeof persistQuestionRecord>,
  ) {
    const saveFn =
      saveQuestionFn ??
      ((pid: string | null, rowData: unknown, policy: QuestionSavePolicy) =>
        persistQuestionRecord(this.prisma, pid, rowData, {
          duplicateService: this.duplicateService,
          ...policy,
        }));
    const envelope = obj(body);
    const rows = envelope.rows;
    if (!Array.isArray(rows) || rows.length === 0 || rows.length > 500)
      throw new BadRequestException('Upload 1 to 500 question rows');
    const results: ImportRowResult[] = [];
    const seenExternalIds = new Set<string>();
    const seenContentFingerprints = new Map<string, number>();
    const seenEquivFingerprints = new Map<string, number>();
    const courseSubjectCache = new Map<string, any>();

    type PreparedRow = {
      rowNumber: number;
      row: Record<string, unknown>;
      externalId: string | null;
      fingerprints: ReturnType<QuestionDuplicateDetectionService['calculateFingerprints']>;
    };
    const preparedRows: PreparedRow[] = [];

    for (let index = 0; index < rows.length; index++) {
      const rowEnvelope = obj(rows[index]);
      const rowNumber = int(rowEnvelope.rowNumber, index + 2, 2, 1_000_000);
      const row =
        rowEnvelope.data === undefined ? rowEnvelope : obj(rowEnvelope.data);
      const externalId = str(row.externalId, 'externalId', false, 64);
      const duplicateKey = externalId?.toLocaleLowerCase('en-US');
      if (duplicateKey && seenExternalIds.has(duplicateKey)) {
        results.push({
          row: rowNumber,
          externalId: externalId ?? undefined,
          status: 'skipped',
          duplicateCategory: 'within_excel',
          reason: 'Duplicate external ID in this workbook',
        });
        continue;
      }
      if (duplicateKey) seenExternalIds.add(duplicateKey);

      const rawOptions = Array.isArray(row.options) ? row.options : [];
      const fingerprints = this.duplicateService.calculateFingerprints({
        type: str(row.type, 'type', false) || 'SINGLE_CORRECT',
        textEn: str(row.textEn, 'textEn'),
        textTa: str(row.textTa, 'textTa'),
        questionImageUrl: str(row.questionImageUrl, 'questionImageUrl'),
        questionImageHash: str(row.questionImageHash, 'questionImageHash'),
        options: rawOptions as any[],
        numericalAnswer: str(row.numericalAnswer, 'numericalAnswer'),
      });

      if (seenContentFingerprints.has(fingerprints.contentFingerprint)) {
        const firstRow = seenContentFingerprints.get(
          fingerprints.contentFingerprint,
        )!;
        results.push({
          row: rowNumber,
          externalId: externalId ?? undefined,
          status: 'skipped',
          duplicateCategory: 'within_excel',
          duplicateType: 'exact',
          matchedId: firstRow,
          reason: `Duplicate of row ${firstRow} in this workbook`,
        });
        continue;
      }
      seenContentFingerprints.set(fingerprints.contentFingerprint, rowNumber);

      if (
        !fingerprints.hasAmbiguousOptions &&
        seenEquivFingerprints.has(fingerprints.equivalentFingerprint)
      ) {
        const firstRow = seenEquivFingerprints.get(
          fingerprints.equivalentFingerprint,
        )!;
        results.push({
          row: rowNumber,
          externalId: externalId ?? undefined,
          status: 'skipped',
          duplicateCategory: 'within_excel',
          duplicateType: 'equivalent',
          matchedId: firstRow,
          reason: `Duplicate of row ${firstRow} (equivalent match with reordered options)`,
        });
        continue;
      }
      if (!fingerprints.hasAmbiguousOptions) {
        seenEquivFingerprints.set(
          fingerprints.equivalentFingerprint,
          rowNumber,
        );
      }

      preparedRows.push({ rowNumber, row, externalId, fingerprints });
    }

    // Batch-preload courseSubjects, pre-create missing chapters, and batch-check DB duplicates
    let precheckedDbFingerprints = false;
    const dbContentMatches = new Map<string, { id: string; externalId: string }>();
    const dbEquivMatches = new Map<string, { id: string; externalId: string }>();
    const dbExternalIdMatches = new Map<string, { id: string; externalId: string }>();

    if (
      preparedRows.length > 0 &&
      typeof this.prisma?.courseSubject?.findMany === 'function' &&
      typeof this.prisma?.question?.findMany === 'function'
    ) {
      const courseSubjects = await withTransientDbRetry(() =>
        this.prisma.courseSubject.findMany({
          include: {
            course: { select: { code: true } },
            subject: { select: { code: true } },
            chapters: true,
          },
        }),
      );
      for (const cs of courseSubjects) {
        const key = `${cs.course.code.toLowerCase()}:${cs.subject.code.toLowerCase()}`;
        courseSubjectCache.set(key, cs);
      }

      // Pre-create missing chapters sequentially so concurrent inserts never collide on chapter position/title
      for (const item of preparedRows) {
        const cCode = (str(item.row.courseCode, 'courseCode', false, 50) || 'NEET').toLowerCase();
        const sCode = str(item.row.subjectCode, 'subjectCode', false, 50)?.toLowerCase();
        const chTitle = str(item.row.chapterTitle, 'chapterTitle', false, 200);
        if (!sCode || !chTitle) continue;
        const cs = courseSubjectCache.get(`${cCode}:${sCode}`) as
          | { id: string; chapters: Array<{ id: string; title: string }> }
          | undefined;
        if (!cs) continue;
        const existingCh = cs.chapters.find(
          (ch) => ch.title.toLowerCase() === chTitle.toLowerCase(),
        );
        if (!existingCh && typeof this.prisma?.chapter?.create === 'function') {
          try {
            const agg = await this.prisma.chapter.aggregate({
              where: { courseSubjectId: cs.id },
              _max: { position: true },
            });
            const created = await this.prisma.chapter.create({
              data: {
                courseSubjectId: cs.id,
                title: chTitle,
                position: (agg._max.position ?? 0) + 1,
              },
            });
            cs.chapters.push(created);
          } catch {
            // Concurrent create across requests: reload chapters for this courseSubject
            const refreshed = await this.prisma.chapter.findMany({
              where: { courseSubjectId: cs.id },
            });
            cs.chapters = refreshed;
          }
        }
      }

      // Batch duplicate lookup (1 query instead of 4 per row)
      const contentFps = preparedRows.map((r) => r.fingerprints.contentFingerprint);
      const equivFps = preparedRows
        .filter((r) => !r.fingerprints.hasAmbiguousOptions && r.fingerprints.equivalentFingerprint)
        .map((r) => r.fingerprints.equivalentFingerprint);
      const extIds = preparedRows
        .map((r) => r.externalId)
        .filter((id): id is string => Boolean(id));

      const orFilters: Array<Record<string, unknown>> = [
        { contentFingerprint: { in: contentFps } },
      ];
      if (equivFps.length > 0) {
        orFilters.push({ equivalentFingerprint: { in: equivFps } });
      }
      for (const id of extIds) {
        orFilters.push({ externalId: { equals: id, mode: 'insensitive' } });
      }

      const existingMatches = await withTransientDbRetry(() =>
        this.prisma.question.findMany({
          where: { OR: orFilters as never },
          select: {
            id: true,
            externalId: true,
            contentFingerprint: true,
            equivalentFingerprint: true,
          },
        }),
      );
      for (const m of existingMatches) {
        if (m.contentFingerprint) {
          dbContentMatches.set(m.contentFingerprint, { id: m.id, externalId: m.externalId });
        }
        if (m.equivalentFingerprint) {
          dbEquivMatches.set(m.equivalentFingerprint, { id: m.id, externalId: m.externalId });
        }
        if (m.externalId) {
          dbExternalIdMatches.set(m.externalId.toLowerCase(), { id: m.id, externalId: m.externalId });
        }
      }
      precheckedDbFingerprints = true;
    }

    const rowsToPersist: PreparedRow[] = [];
    for (const item of preparedRows) {
      if (precheckedDbFingerprints) {
        const exact = dbContentMatches.get(item.fingerprints.contentFingerprint);
        if (exact) {
          results.push({
            row: item.rowNumber,
            externalId: exact.externalId || item.externalId || undefined,
            status: 'skipped',
            duplicateCategory: 'database',
            duplicateType: 'exact',
            matchedId: exact.externalId || exact.id,
            reason: `Duplicate of database question ${exact.externalId || exact.id} (exact match)`,
          });
          continue;
        }
        if (!item.fingerprints.hasAmbiguousOptions && item.fingerprints.equivalentFingerprint) {
          const equiv = dbEquivMatches.get(item.fingerprints.equivalentFingerprint);
          if (equiv) {
            results.push({
              row: item.rowNumber,
              externalId: equiv.externalId || item.externalId || undefined,
              status: 'skipped',
              duplicateCategory: 'database',
              duplicateType: 'equivalent',
              matchedId: equiv.externalId || equiv.id,
              reason: `Duplicate of database question ${equiv.externalId || equiv.id} (equivalent match)`,
            });
            continue;
          }
        }
        if (item.externalId) {
          const idMatch = dbExternalIdMatches.get(item.externalId.toLowerCase());
          if (idMatch) {
            results.push({
              row: item.rowNumber,
              externalId: idMatch.externalId || item.externalId,
              status: 'failed',
              duplicateCategory: 'database',
              duplicateType: 'id_conflict',
              matchedId: idMatch.externalId || idMatch.id,
              reason: `Conflict: External ID "${item.externalId}" already exists with different question content`,
            });
            continue;
          }
        }
      }
      rowsToPersist.push(item);
    }

    const CONCURRENCY = 5;
    for (let i = 0; i < rowsToPersist.length; i += CONCURRENCY) {
      const slice = rowsToPersist.slice(i, i + CONCURRENCY);
      await Promise.all(
        slice.map(async ({ rowNumber, row, externalId, fingerprints }) => {
          try {
            const saved = await saveFn(profileId, row, {
              matchExistingContent: true,
              createMissingChapter: true,
              skipReturnDetails: true,
              courseSubjectCache,
              duplicateMode: 'SKIP_DUPLICATES',
              precomputedFingerprints: fingerprints,
              precheckedDbFingerprints,
            });

            if (saved?.isSkipped) {
              results.push({
                row: rowNumber,
                externalId: saved.externalId || externalId || undefined,
                status: saved.status || 'skipped',
                duplicateCategory: saved.duplicateCategory || 'database',
                duplicateType: saved.duplicateType,
                matchedId: saved.matchedExternalId || saved.matchedQuestionId,
                reason: saved.reason || 'Question already exists',
              });
            } else {
              results.push(
                saved
                  ? {
                      row: rowNumber,
                      externalId: saved.externalId,
                      status: 'imported',
                      reason: saved.importMeta?.createdChapter
                        ? `Imported and created chapter: ${saved.importMeta.createdChapter}`
                        : undefined,
                    }
                  : {
                      row: rowNumber,
                      externalId: externalId ?? undefined,
                      status: 'skipped',
                      reason: 'Question already exists',
                    },
              );
            }
          } catch (error) {
            if (externalId && isUniqueConstraintError(error)) {
              results.push({
                row: rowNumber,
                externalId,
                status: 'skipped',
                reason: 'Question already exists',
              });
              return;
            }
            results.push({
              row: rowNumber,
              externalId: externalId ?? undefined,
              status: 'failed',
              error: error instanceof Error ? error.message : 'Import failed',
            });
          }
        }),
      );
    }
    results.sort((a, b) => a.row - b.row);
    return {
      total: rows.length,
      imported: results.filter((item) => item.status === 'imported').length,
      skipped: results.filter((item) => item.status === 'skipped').length,
      failed: results.filter((item) => item.status === 'failed').length,
      results,
    };
  }

  async backfillFingerprints(batchSize = 100) {
    let processed = 0;
    let updated = 0;
    let unresolved = 0;
    let hasMore = true;

    while (hasMore) {
      const questions = await this.prisma.question.findMany({
        where: { contentFingerprint: null },
        include: { options: { orderBy: { position: 'asc' } } },
        take: batchSize,
      });

      if (!questions || questions.length === 0) break;

      for (const q of questions) {
        processed++;
        const qImgHash = await this.duplicateService.resolveImageHash(
          q.questionImageUrl,
        );
        const optHashes = await Promise.all(
          q.options.map((opt) =>
            this.duplicateService.resolveImageHash(opt.imageUrl),
          ),
        );
        const fps = this.duplicateService.calculateFingerprints(
          {
            type: q.type,
            textEn: q.textEn,
            textTa: q.textTa,
            questionImageUrl: q.questionImageUrl,
            questionImageHash: qImgHash,
            options: q.options.map((opt, i) => ({
              label: opt.label,
              textEn: opt.textEn,
              textTa: opt.textTa,
              imageUrl: opt.imageUrl,
              imageHash: optHashes[i],
              isCorrect: opt.isCorrect,
              position: opt.position,
            })),
            numericalAnswer: q.numericalAnswer,
          },
          { questionImageHash: qImgHash, optionImageHashes: optHashes },
        );

        if (fps.unresolvedImages) unresolved++;

        await this.prisma.question.update({
          where: { id: q.id },
          data: {
            contentFingerprint: fps.contentFingerprint,
            equivalentFingerprint: fps.equivalentFingerprint,
            fingerprintVersion: fps.fingerprintVersion,
          },
        });
        updated++;
      }

      if (questions.length < batchSize) hasMore = false;
    }

    return { processed, updated, unresolved };
  }

  importPreflight(body: unknown) {
    return runImportPreflight(this.prisma, body);
  }
}
