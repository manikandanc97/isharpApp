export type QuestionMediaScope =
  | 'admin'
  | 'dpp'
  | 'exam'
  | 'exam-result'
  | 'demo'
  | 'demo-result';

export interface QuestionMediaProxyContext {
  scope: QuestionMediaScope;
  questionId?: string;
  attemptId?: string;
}

const CANONICAL_PATH_REGEX =
  /^questions\/\d{4}\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/;

export function isCanonicalQuestionMediaPath(
  value: string | null | undefined,
): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\')) {
    return false;
  }
  return CANONICAL_PATH_REGEX.test(trimmed);
}

/**
 * Extracts a canonical Supabase Storage object path (e.g. `questions/2026/<uuid>.png`)
 * from a raw storage path, a `/api/media/question-media` proxy URL, or a Supabase
 * `/storage/v1/object/{public|sign|authenticated}/<bucket>/<path>` URL.
 * Returns null for external URLs, `data:` URIs, legacy `/uploads/`, or invalid paths.
 */
export function extractQuestionMediaPath(
  rawUrlOrPath: string | null | undefined,
  bucket = 'question-media',
): string | null {
  if (typeof rawUrlOrPath !== 'string') return null;
  const trimmed = rawUrlOrPath.trim();
  if (!trimmed) return null;

  if (isCanonicalQuestionMediaPath(trimmed)) {
    return trimmed;
  }

  if (trimmed.startsWith('/api/media/question-media')) {
    try {
      const parsed = new URL(trimmed, 'http://localhost');
      const pathParam = parsed.searchParams.get('path')?.trim();
      return isCanonicalQuestionMediaPath(pathParam) ? pathParam! : null;
    } catch {
      return null;
    }
  }

  try {
    const parsed = new URL(trimmed);
    const cleanBucket = bucket.replace(/^\/+|\/+$/g, '');
    const prefixes = [
      `/storage/v1/object/public/${cleanBucket}/`,
      `/storage/v1/object/sign/${cleanBucket}/`,
      `/storage/v1/object/authenticated/${cleanBucket}/`,
    ];
    for (const prefix of prefixes) {
      if (parsed.pathname.startsWith(prefix)) {
        const candidate = decodeURIComponent(
          parsed.pathname.slice(prefix.length),
        ).trim();
        return isCanonicalQuestionMediaPath(candidate) ? candidate : null;
      }
    }
  } catch {
    // Not a full URL or malformed percent encoding
  }

  return null;
}

/**
 * Normalizes any Supabase question-media URL or proxy URL into its stable storage
 * object path for PostgreSQL persistence. Preserves non-storage URLs unchanged.
 */
export function normalizeStoredQuestionMediaRef(
  rawUrlOrPath: string | null | undefined,
  bucket = 'question-media',
): string | null {
  if (typeof rawUrlOrPath !== 'string') return null;
  const trimmed = rawUrlOrPath.trim();
  if (!trimmed) return null;
  return extractQuestionMediaPath(trimmed, bucket) ?? trimmed;
}

/**
 * Rewrites a stored canonical storage path (or legacy Supabase URL) into an
 * authenticated same-origin media proxy URL scoped to the caller's context.
 */
export function buildQuestionMediaProxyUrl(
  rawUrlOrPath: string | null | undefined,
  context: QuestionMediaProxyContext,
  bucket = 'question-media',
): string | null {
  if (typeof rawUrlOrPath !== 'string') return null;
  const trimmed = rawUrlOrPath.trim();
  if (!trimmed) return null;

  const path = extractQuestionMediaPath(trimmed, bucket);
  if (!path) {
    return trimmed;
  }

  const params = new URLSearchParams({
    path,
    scope: context.scope,
  });
  if (context.attemptId) {
    params.set('attemptId', context.attemptId);
  }
  if (context.questionId) {
    params.set('questionId', context.questionId);
  }
  return `/api/media/question-media?${params.toString()}`;
}

export function rewriteQuestionMediaFields<
  T extends {
    questionImageUrl?: string | null;
    solutionImageUrl?: string | null;
    options?: Array<{ imageUrl?: string | null }>;
  },
>(question: T, context: QuestionMediaProxyContext, bucket = 'question-media'): T {
  const next: T = { ...question };
  if ('questionImageUrl' in next) {
    next.questionImageUrl = buildQuestionMediaProxyUrl(
      next.questionImageUrl,
      context,
      bucket,
    );
  }
  if ('solutionImageUrl' in next) {
    next.solutionImageUrl = buildQuestionMediaProxyUrl(
      next.solutionImageUrl,
      context,
      bucket,
    );
  }
  if (Array.isArray(next.options)) {
    next.options = next.options.map((opt) => ({
      ...opt,
      imageUrl: buildQuestionMediaProxyUrl(opt.imageUrl, context, bucket),
    }));
  }
  return next;
}
