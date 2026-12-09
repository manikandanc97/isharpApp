/**
 * Loads isolated frontend test environment files (.env.test, .env.test.local)
 * without inheriting production .env / .env.local credentials, and enforces
 * that frontend tests target only the local NestJS backend and non-production Supabase.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawn } from 'node:child_process';
import { parseEnv } from 'node:util';

const [, , command, ...args] = process.argv;
if (!command) {
  console.error('Usage: node scripts/run-test-env.mjs <command> [...args]');
  process.exit(1);
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);

function isLocalUrl(raw) {
  if (!raw || !raw.trim()) return false;
  try {
    const parsed = new URL(raw.trim());
    return LOCAL_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function extractSupabaseRef(rawUrl) {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    const match = parsed.hostname.toLowerCase().match(/^([a-z0-9]+)\.supabase\.co$/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

function readProdSupabaseRefsSilently() {
  const refs = new Set();
  const apiEnvPath = path.resolve(process.cwd(), '..', 'api', '.env');
  if (!fs.existsSync(apiEnvPath)) return refs;
  const parsed = parseEnv(fs.readFileSync(apiEnvPath, 'utf-8'));
  const ref = extractSupabaseRef(parsed.SUPABASE_URL);
  if (ref) refs.add(ref);
  return refs;
}

const env = {
  ...process.env,
  NODE_ENV: 'test',
};

// Load .env.test first, then .env.test.local. Never load .env or .env.local.
for (const file of ['.env.test', '.env.test.local']) {
  const filePath = path.resolve(process.cwd(), file);
  if (fs.existsSync(filePath)) {
    const parsed = parseEnv(fs.readFileSync(filePath, 'utf-8'));
    Object.assign(env, parsed);
  }
}

for (const key of ['API_BASE_URL', 'NEXT_PUBLIC_API_URL']) {
  if (!isLocalUrl(env[key])) {
    console.error(
      `FAIL-CLOSED: ${key} must point to a local backend URL during frontend tests (got "${env[key] ?? ''}").`,
    );
    process.exit(1);
  }
}

const testSupabaseRef = extractSupabaseRef(env.NEXT_PUBLIC_SUPABASE_URL);
const deniedProdRefs = readProdSupabaseRefsSilently();
if (testSupabaseRef && deniedProdRefs.has(testSupabaseRef)) {
  console.error(
    'FAIL-CLOSED: NEXT_PUBLIC_SUPABASE_URL targets the production Supabase project reference.',
  );
  process.exit(1);
}

const child = spawn(command, args, {
  stdio: 'inherit',
  env,
  shell: process.platform === 'win32',
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
