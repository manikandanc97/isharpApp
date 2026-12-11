import * as fs from 'node:fs';
import * as path from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { config as loadDotenv } from 'dotenv';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { withTransientDbRetry } from '../src/prisma/prisma.service.js';
import { extractQuestionMediaPath } from '../src/question-bank/question-media-path.util.js';
import { verifyIsolatedDatabaseConnection } from './verify-isolated-db.js';

function loadTestEnv(): void {
  for (const file of ['.env.test', '.env.test.local']) {
    const filePath = path.resolve(process.cwd(), file);
    if (fs.existsSync(filePath)) {
      loadDotenv({ path: filePath, override: true });
    }
  }
}

export interface MigrationSummary {
  dryRun: boolean;
  questionsUpdated: number;
  optionsUpdated: number;
  attemptSnapshotsUpdated: number;
  demoSnapshotsUpdated: number;
}

function normalizeSnapshotMedia(
  snapshot: unknown,
  bucket: string,
): { next: unknown; changed: boolean } {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return { next: snapshot, changed: false };
  }
  const snap = { ...(snapshot as Record<string, unknown>) };
  let changed = false;

  for (const key of ['questionImageUrl', 'solutionImageUrl'] as const) {
    const val = snap[key];
    if (typeof val === 'string') {
      const extracted = extractQuestionMediaPath(val, bucket);
      if (extracted && extracted !== val) {
        snap[key] = extracted;
        changed = true;
      }
    }
  }

  if (Array.isArray(snap.options)) {
    const nextOptions = snap.options.map((opt) => {
      if (!opt || typeof opt !== 'object') return opt;
      const o = { ...(opt as Record<string, unknown>) };
      if (typeof o.imageUrl === 'string') {
        const extracted = extractQuestionMediaPath(o.imageUrl, bucket);
        if (extracted && extracted !== o.imageUrl) {
          o.imageUrl = extracted;
          changed = true;
        }
      }
      return o;
    });
    snap.options = nextOptions;
  }

  return { next: snap, changed };
}

export async function runMediaPathMigration(
  prisma: PrismaClient,
  options: { dryRun: boolean; bucket?: string },
): Promise<MigrationSummary> {
  const bucket = options.bucket?.trim() || 'question-media';
  let questionsUpdated = 0;
  let optionsUpdated = 0;
  let attemptSnapshotsUpdated = 0;
  let demoSnapshotsUpdated = 0;

  const questions = await withTransientDbRetry(() =>
    prisma.question.findMany({
      where: {
        OR: [
          { questionImageUrl: { contains: '/storage/v1/object/' } },
          { solutionImageUrl: { contains: '/storage/v1/object/' } },
        ],
      },
      select: { id: true, questionImageUrl: true, solutionImageUrl: true },
    }),
  );

  for (const q of questions) {
    const nextQImg = q.questionImageUrl
      ? extractQuestionMediaPath(q.questionImageUrl, bucket) ?? q.questionImageUrl
      : null;
    const nextSolImg = q.solutionImageUrl
      ? extractQuestionMediaPath(q.solutionImageUrl, bucket) ?? q.solutionImageUrl
      : null;
    if (nextQImg !== q.questionImageUrl || nextSolImg !== q.solutionImageUrl) {
      questionsUpdated += 1;
      if (!options.dryRun) {
        await prisma.question.update({
          where: { id: q.id },
          data: {
            questionImageUrl: nextQImg,
            solutionImageUrl: nextSolImg,
          },
        });
      }
    }
  }

  const opts = await withTransientDbRetry(() =>
    prisma.questionOption.findMany({
      where: { imageUrl: { contains: '/storage/v1/object/' } },
      select: { id: true, imageUrl: true },
    }),
  );
  for (const o of opts) {
    const nextImg = o.imageUrl
      ? extractQuestionMediaPath(o.imageUrl, bucket) ?? o.imageUrl
      : null;
    if (nextImg !== o.imageUrl) {
      optionsUpdated += 1;
      if (!options.dryRun) {
        await prisma.questionOption.update({
          where: { id: o.id },
          data: { imageUrl: nextImg },
        });
      }
    }
  }

  const attemptSnaps = await withTransientDbRetry(() =>
    prisma.attemptQuestion.findMany({
      where: { questionSnapshot: { not: undefined } },
      select: { id: true, questionSnapshot: true },
    }),
  );
  for (const aq of attemptSnaps) {
    if (!aq.questionSnapshot) continue;
    const { next, changed } = normalizeSnapshotMedia(aq.questionSnapshot, bucket);
    if (changed) {
      attemptSnapshotsUpdated += 1;
      if (!options.dryRun) {
        await prisma.attemptQuestion.update({
          where: { id: aq.id },
          data: { questionSnapshot: next as never },
        });
      }
    }
  }

  const demoSnaps = await withTransientDbRetry(() =>
    prisma.demoAttemptQuestion.findMany({
      where: { questionSnapshot: { not: undefined } },
      select: { id: true, questionSnapshot: true },
    }),
  );
  for (const daq of demoSnaps) {
    if (!daq.questionSnapshot) continue;
    const { next, changed } = normalizeSnapshotMedia(daq.questionSnapshot, bucket);
    if (changed) {
      demoSnapshotsUpdated += 1;
      if (!options.dryRun) {
        await prisma.demoAttemptQuestion.update({
          where: { id: daq.id },
          data: { questionSnapshot: next as never },
        });
      }
    }
  }

  return {
    dryRun: options.dryRun,
    questionsUpdated,
    optionsUpdated,
    attemptSnapshotsUpdated,
    demoSnapshotsUpdated,
  };
}

async function main(): Promise<void> {
  loadTestEnv();
  await verifyIsolatedDatabaseConnection();
  const dryRun = !process.argv.includes('--execute');
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required.');
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl }),
  });
  try {
    const summary = await runMediaPathMigration(prisma, { dryRun });
    console.log('[migrate-question-media-paths]', JSON.stringify(summary));
  } finally {
    await prisma.$disconnect();
  }
}

if (
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/'))
) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
