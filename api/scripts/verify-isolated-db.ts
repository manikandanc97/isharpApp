/**
 * Fail-closed isolated database & external service safety check.
 *
 * Supports:
 * 1. An explicitly approved isolated Supabase testing project (e.g. `isharp-test`)
 *    configured via `ISOLATED_TEST_SUPABASE_REF` / `ALLOWED_TEST_SUPABASE_REFS`.
 * 2. Local isolated PostgreSQL (`localhost` / `127.0.0.1` / `::1` with `isharp_test`).
 *
 * Strictly denies:
 * - Any connection matching the production project ref in `api/.env` (read silently in memory, never logged).
 * - Any unapproved Supabase project ref or mismatched `DATABASE_URL` / `DIRECT_URL` / `SUPABASE_URL`.
 * - Any connection where live `SELECT current_database(), inet_server_addr()::text, version()` fails.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { Pool } from 'pg';
import { normalizeDatabaseConnectionString } from '../src/prisma/prisma.service.js';

const ALLOWED_LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);
const ALLOWED_LOCAL_DB_NAMES = new Set(['isharp_test', 'isharp_e2e_test']);
const SUPABASE_REF_REGEX = /^[a-z0-9]{10,32}$/;

export interface VerifiedIsolatedDbIdentity {
  mode: 'supabase-test' | 'local-postgres';
  projectRef: string | null;
  host: string;
  port: string;
  database: string;
  serverAddr: string | null;
  version: string;
}

export function extractSupabaseRefFromDbUrl(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase();
  // Direct connection: db.<ref>.supabase.co
  const directMatch = host.match(/^db\.([a-z0-9]+)\.supabase\.co$/);
  if (directMatch) {
    return directMatch[1];
  }
  // Pooler connection: *.pooler.supabase.com with username postgres.<ref>
  if (host === 'pooler.supabase.com' || host.endsWith('.pooler.supabase.com')) {
    const user = decodeURIComponent(parsed.username || '');
    const userMatch = user.match(/^postgres\.([a-z0-9]+)$/);
    if (userMatch) {
      return userMatch[1];
    }
  }
  return null;
}

export function extractSupabaseRefFromHttpUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    const match = parsed.hostname.toLowerCase().match(/^([a-z0-9]+)\.supabase\.co$/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

function readDotEnvRefsSilently(envFilePath: string): Set<string> {
  const refs = new Set<string>();
  if (!fs.existsSync(envFilePath)) return refs;
  const content = fs.readFileSync(envFilePath, 'utf-8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const rawVal = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (key === 'DATABASE_URL' || key === 'DIRECT_URL') {
      try {
        const ref = extractSupabaseRefFromDbUrl(new URL(rawVal));
        if (ref) refs.add(ref);
      } catch {
        // ignore unparseable lines
      }
    } else if (key === 'SUPABASE_URL') {
      const ref = extractSupabaseRefFromHttpUrl(rawVal);
      if (ref) refs.add(ref);
    }
  }
  return refs;
}

export function getDeniedProductionRefs(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const denied = readDotEnvRefsSilently(path.resolve(process.cwd(), '.env'));
  const explicitProdRef = env.PRODUCTION_SUPABASE_REF?.trim().toLowerCase();
  if (explicitProdRef) {
    denied.add(explicitProdRef);
  }
  return denied;
}

export function getApprovedTestRefs(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const allowed = new Set<string>();
  const single = env.ISOLATED_TEST_SUPABASE_REF?.trim().toLowerCase();
  if (single && SUPABASE_REF_REGEX.test(single)) {
    allowed.add(single);
  }
  const multi = env.ALLOWED_TEST_SUPABASE_REFS?.split(',') ?? [];
  for (const item of multi) {
    const ref = item.trim().toLowerCase();
    if (ref && SUPABASE_REF_REGEX.test(ref)) {
      allowed.add(ref);
    }
  }
  return allowed;
}

export function assertSafeIsolatedUrl(
  rawUrl: string | undefined,
  label: string,
  env: NodeJS.ProcessEnv = process.env,
): { parsed: URL; mode: 'supabase-test' | 'local-postgres'; projectRef: string | null } {
  if (!rawUrl || !rawUrl.trim()) {
    throw new Error(`FAIL-CLOSED: ${label} is not set.`);
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error(`FAIL-CLOSED: ${label} is not a valid URL.`);
  }

  const host = parsed.hostname.toLowerCase();
  const isSupabaseHost =
    host === 'pooler.supabase.com' ||
    host.endsWith('.pooler.supabase.com') ||
    host.endsWith('.supabase.co');

  if (isSupabaseHost) {
    const ref = extractSupabaseRefFromDbUrl(parsed);
    if (!ref) {
      throw new Error(
        `FAIL-CLOSED: ${label} points to Supabase host "${host}" without a verifiable project reference.`,
      );
    }
    const deniedRefs = getDeniedProductionRefs(env);
    if (deniedRefs.has(ref)) {
      throw new Error(
        `FAIL-CLOSED: ${label} targets the denied production Supabase project reference.`,
      );
    }
    const approvedRefs = getApprovedTestRefs(env);
    if (!approvedRefs.has(ref)) {
      throw new Error(
        `FAIL-CLOSED: ${label} Supabase project ref "${ref}" is not in ISOLATED_TEST_SUPABASE_REF / ALLOWED_TEST_SUPABASE_REFS.`,
      );
    }
    return { parsed, mode: 'supabase-test', projectRef: ref };
  }

  if (!ALLOWED_LOCAL_HOSTS.has(host)) {
    throw new Error(
      `FAIL-CLOSED: ${label} host "${host}" is neither an approved Supabase test ref nor a local host.`,
    );
  }

  const dbName = parsed.pathname.replace(/^\/+/, '');
  if (!ALLOWED_LOCAL_DB_NAMES.has(dbName)) {
    throw new Error(
      `FAIL-CLOSED: ${label} local database "${dbName}" is not an approved test database.`,
    );
  }

  return { parsed, mode: 'local-postgres', projectRef: null };
}

export function assertIsolatedEnvironmentConsistency(
  env: NodeJS.ProcessEnv = process.env,
): {
  mode: 'supabase-test' | 'local-postgres';
  projectRef: string | null;
  databaseUrl: URL;
  directUrl: URL;
} {
  const dbCheck = assertSafeIsolatedUrl(env.DATABASE_URL, 'DATABASE_URL', env);
  const directCheck = assertSafeIsolatedUrl(env.DIRECT_URL, 'DIRECT_URL', env);

  if (dbCheck.mode !== directCheck.mode || dbCheck.projectRef !== directCheck.projectRef) {
    throw new Error(
      'FAIL-CLOSED: DATABASE_URL and DIRECT_URL do not point to the same isolated target.',
    );
  }

  if (dbCheck.mode === 'supabase-test') {
    const supabaseHttpRef = extractSupabaseRefFromHttpUrl(env.SUPABASE_URL);
    if (!supabaseHttpRef || supabaseHttpRef !== dbCheck.projectRef) {
      throw new Error(
        'FAIL-CLOSED: SUPABASE_URL must match the approved isolated test project ref.',
      );
    }
  }

  return {
    mode: dbCheck.mode,
    projectRef: dbCheck.projectRef,
    databaseUrl: dbCheck.parsed,
    directUrl: directCheck.parsed,
  };
}

async function probeLiveDatabase(
  rawUrl: string,
  expectedMode: 'supabase-test' | 'local-postgres',
): Promise<{ database: string; serverAddr: string | null; version: string }> {
  const pool = new Pool({
    connectionString: normalizeDatabaseConnectionString(rawUrl),
    max: 1,
    connectionTimeoutMillis: 10_000,
  });

  try {
    const result = await pool.query<{
      db_name: string;
      server_addr: string | null;
      pg_version: string;
    }>(
      'SELECT current_database() AS db_name, inet_server_addr()::text AS server_addr, version() AS pg_version',
    );
    const row = result.rows[0];
    if (!row) {
      throw new Error('FAIL-CLOSED: PostgreSQL identity probe returned no rows.');
    }
    if (expectedMode === 'local-postgres' && !ALLOWED_LOCAL_DB_NAMES.has(row.db_name)) {
      throw new Error(
        `FAIL-CLOSED: Connected local database "${row.db_name}" is not an approved test database.`,
      );
    }
    return {
      database: row.db_name,
      serverAddr: row.server_addr,
      version: row.pg_version,
    };
  } finally {
    await pool.end();
  }
}

export async function verifyIsolatedDatabaseConnection(
  env: NodeJS.ProcessEnv = process.env,
): Promise<VerifiedIsolatedDbIdentity> {
  const consistency = assertIsolatedEnvironmentConsistency(env);
  const runtimeProbe = await probeLiveDatabase(
    consistency.databaseUrl.toString(),
    consistency.mode,
  );
  // Also verify DIRECT_URL is reachable and consistent when different from DATABASE_URL
  if (consistency.directUrl.toString() !== consistency.databaseUrl.toString()) {
    await probeLiveDatabase(consistency.directUrl.toString(), consistency.mode);
  }

  return {
    mode: consistency.mode,
    projectRef: consistency.projectRef,
    host: consistency.databaseUrl.hostname,
    port: consistency.databaseUrl.port || '5432',
    database: runtimeProbe.database,
    serverAddr: runtimeProbe.serverAddr,
    version: runtimeProbe.version,
  };
}

async function main() {
  for (const file of ['.env.test', '.env.test.local']) {
    const filePath = path.resolve(process.cwd(), file);
    if (fs.existsSync(filePath)) {
      loadDotenv({ path: filePath, override: true });
    }
  }
  const identity = await verifyIsolatedDatabaseConnection();
  console.log(
    `[verify-isolated-db] Verified isolated target: mode=${identity.mode} ref=${identity.projectRef ?? 'local'} db=${identity.database} host=${identity.host}:${identity.port}`,
  );
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('verify-isolated-db.ts');

if (isDirectExecution) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
