import {
  databasePoolConfig,
  normalizeDatabaseConnectionString,
  PrismaService,
} from './prisma.service.js';

describe('normalizeDatabaseConnectionString', () => {
  it('uses libpq require semantics for the Supabase shared pooler', () => {
    const result = new URL(
      normalizeDatabaseConnectionString(
        'postgresql://postgres.project:secret@aws-0-eu-north-1.pooler.supabase.com:5432/postgres?sslmode=require',
      ),
    );

    expect(result.searchParams.get('sslmode')).toBe('require');
    expect(result.searchParams.get('uselibpqcompat')).toBe('true');
  });

  it('uses libpq require semantics for direct Supabase connections (*.supabase.co)', () => {
    const result = new URL(
      normalizeDatabaseConnectionString(
        'postgresql://postgres.project:secret@db.project.supabase.co:5432/postgres?sslmode=require',
      ),
    );

    expect(result.searchParams.get('sslmode')).toBe('require');
    expect(result.searchParams.get('uselibpqcompat')).toBe('true');
  });

  it('does not alter SSL behavior for non-Supabase databases', () => {
    const result = new URL(
      normalizeDatabaseConnectionString(
        'postgresql://user:secret@database.example.com:5432/app?sslmode=require',
      ),
    );

    expect(result.searchParams.has('uselibpqcompat')).toBe(false);
  });

  it('preserves an explicitly configured Supabase compatibility choice', () => {
    const result = new URL(
      normalizeDatabaseConnectionString(
        'postgresql://postgres.project:secret@aws-0-eu-north-1.pooler.supabase.com:5432/postgres?sslmode=require&uselibpqcompat=false',
      ),
    );

    expect(result.searchParams.get('uselibpqcompat')).toBe('false');
  });
});

describe('databasePoolConfig', () => {
  it('bounds connection concurrency and allows slow pooler handshakes', () => {
    const config = databasePoolConfig(
      'postgresql://postgres.project:secret@aws-0-eu-north-1.pooler.supabase.com:5432/postgres?sslmode=require',
    );

    expect(config).toMatchObject({
      max: 10,
      min: 2,
      connectionTimeoutMillis: 30_000,
      idleTimeoutMillis: 120_000,
      maxLifetimeSeconds: 300,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
    });
    expect(
      new URL(config.connectionString!).searchParams.get('uselibpqcompat'),
    ).toBe('true');
  });

  it('respects DATABASE_POOL_MAX and DATABASE_POOL_MIN environment variables', () => {
    vi.stubEnv('DATABASE_POOL_MAX', '8');
    vi.stubEnv('DATABASE_POOL_MIN', '2');
    const config = databasePoolConfig(
      'postgresql://user:pass@database.example.com:5432/app',
    );
    expect(config.max).toBe(8);
    expect(config.min).toBe(2);
    vi.unstubAllEnvs();
  });

  it('rejects non-numeric, out-of-range, or inverted pool configuration values', () => {
    vi.stubEnv('DATABASE_POOL_MAX', 'abc');
    expect(() =>
      databasePoolConfig('postgresql://user:pass@database.example.com:5432/app'),
    ).toThrow('DATABASE_POOL_MAX must be an integer');
    vi.unstubAllEnvs();

    vi.stubEnv('DATABASE_POOL_MAX', '0');
    expect(() =>
      databasePoolConfig('postgresql://user:pass@database.example.com:5432/app'),
    ).toThrow('DATABASE_POOL_MAX must be between 1 and 50');
    vi.unstubAllEnvs();

    vi.stubEnv('DATABASE_POOL_MAX', '51');
    expect(() =>
      databasePoolConfig('postgresql://user:pass@database.example.com:5432/app'),
    ).toThrow('DATABASE_POOL_MAX must be between 1 and 50');
    vi.unstubAllEnvs();

    vi.stubEnv('DATABASE_POOL_MAX', '4');
    vi.stubEnv('DATABASE_POOL_MIN', '5');
    expect(() =>
      databasePoolConfig('postgresql://user:pass@database.example.com:5432/app'),
    ).toThrow('DATABASE_POOL_MIN must be between 0 and DATABASE_POOL_MAX (4)');
    vi.unstubAllEnvs();
  });
});

describe('PrismaService lifecycle', () => {
  it('releases Prisma and pg.Pool resources on shutdown', async () => {
    vi.stubEnv(
      'DATABASE_URL',
      'postgresql://user:pass@database.example.com:5432/app',
    );
    const service = new PrismaService();
    const disconnectSpy = vi
      .spyOn(service, '$disconnect')
      .mockResolvedValue(undefined);
    const poolEndSpy = vi
      .spyOn(
        (service as unknown as { pool: { end: () => Promise<void> } }).pool,
        'end',
      )
      .mockResolvedValue(undefined);

    await service.onModuleDestroy();

    expect(disconnectSpy).toHaveBeenCalledTimes(1);
    expect(poolEndSpy).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
  });
});
