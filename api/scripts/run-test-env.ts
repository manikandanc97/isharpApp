/**
 * Loads isolated test environment files (.env.test.local, .env.test) without
 * ever reading production .env, then executes the requested command.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawn } from 'node:child_process';
import { config as loadDotenv } from 'dotenv';
import {
  assertIsolatedEnvironmentConsistency,
  assertSafeIsolatedUrl,
  verifyIsolatedDatabaseConnection,
} from './verify-isolated-db.js';

const rawArgs = process.argv.slice(2);
let verifyDb = false;
if (rawArgs[0] === '--verify-db') {
  verifyDb = true;
  rawArgs.shift();
}

const [command, ...args] = rawArgs;
if (!command) {
  console.error(
    'Usage: tsx scripts/run-test-env.ts [--verify-db] <command> [...args]',
  );
  process.exit(1);
}

const env: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'test',
};
delete env.PRISMA_DATABASE_URL;

// Load .env.test first, then allow .env.test.local to override it.
// Never load .env (production/development) into test processes.
for (const file of ['.env.test', '.env.test.local']) {
  const filePath = path.resolve(process.cwd(), file);
  if (fs.existsSync(filePath)) {
    loadDotenv({ path: filePath, processEnv: env, override: true });
  }
}

async function main() {
  if (env.PRISMA_DATABASE_URL) {
    assertSafeIsolatedUrl(env.PRISMA_DATABASE_URL, 'PRISMA_DATABASE_URL', env);
  }
  assertIsolatedEnvironmentConsistency(env);
  if (verifyDb) {
    const identity = await verifyIsolatedDatabaseConnection(env);
    console.log(
      `[run-test-env] Verified isolated DB before ${command}: mode=${identity.mode} ref=${identity.projectRef ?? 'local'} db=${identity.database}`,
    );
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
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
