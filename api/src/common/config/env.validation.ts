export function validateEnv(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const nodeEnv =
    typeof config.NODE_ENV === 'string'
      ? config.NODE_ENV.trim()
      : 'development';
  const isTest = nodeEnv === 'test' || Boolean(config.VITEST);
  const isProduction = nodeEnv === 'production';

  const dbUrl = typeof config.DATABASE_URL === 'string' ? config.DATABASE_URL.trim() : '';
  if (!isTest && !dbUrl) {
    throw new Error('Environment validation failed: DATABASE_URL is required');
  }

  const supabaseUrl =
    typeof config.SUPABASE_URL === 'string' ? config.SUPABASE_URL.trim() : '';
  if (supabaseUrl) {
    try {
      const parsed = new URL(supabaseUrl);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Invalid protocol');
      }
    } catch {
      throw new Error(
        'Environment validation failed: SUPABASE_URL must be a valid HTTP(S) URL',
      );
    }
  } else if (isProduction) {
    throw new Error('Environment validation failed: SUPABASE_URL is required in production');
  }

  if (isProduction) {
    const hasDemoSecret =
      (typeof config.DEMO_OTP_SECRET === 'string' && config.DEMO_OTP_SECRET.trim().length >= 16) ||
      (typeof config.DEMO_VISITOR_SECRET === 'string' && config.DEMO_VISITOR_SECRET.trim().length >= 16) ||
      (typeof config.SUPABASE_JWT_SECRET === 'string' && config.SUPABASE_JWT_SECRET.trim().length >= 32);

    if (!hasDemoSecret) {
      throw new Error(
        'Environment validation failed: DEMO_OTP_SECRET (min 16 chars) is required in production',
      );
    }

    const internalAuthSecret =
      typeof config.INTERNAL_AUTH_AUDIT_SECRET === 'string'
        ? config.INTERNAL_AUTH_AUDIT_SECRET.trim()
        : '';
    if (internalAuthSecret.length < 32) {
      throw new Error(
        'Environment validation failed: INTERNAL_AUTH_AUDIT_SECRET (min 32 chars) is required in production',
      );
    }
  }

  for (const key of ['DATABASE_POOL_MAX', 'DATABASE_POOL_MIN'] as const) {
    const raw = config[key];
    if (
      raw !== undefined &&
      raw !== null &&
      (typeof raw === 'string' || typeof raw === 'number') &&
      `${raw}`.trim() !== ''
    ) {
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < 0) {
        throw new Error(
          `Environment validation failed: ${key} must be a non-negative integer`,
        );
      }
    }
  }

  return config;
}
