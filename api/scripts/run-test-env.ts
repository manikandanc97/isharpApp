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

function isNodeExecutableScript(filePath: string): boolean {
  if (!fs.existsSync(filePath)) return false;
  if (/\.(?:m?js|cjs)$/i.test(filePath)) return true;
  try {
    const fd = fs.openSync(filePath, 'r');
    try {
      const buf = Buffer.alloc(128);
      const bytesRead = fs.readSync(fd, buf, 0, buf.length, 0);
      const firstLine = buf.toString('utf-8', 0, bytesRead).split(/\r?\n/, 1)[0] ?? '';
      return /^#!.*\bnode\b/i.test(firstLine);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return false;
  }
}

function resolveNodeBinScript(commandName: string): string | null {
  if (/[/\\]/.test(commandName)) return null;
  const binDir = path.resolve(process.cwd(), 'node_modules', '.bin');
  const posixShim = path.join(binDir, commandName);
  if (fs.existsSync(posixShim)) {
    const content = fs.readFileSync(posixShim, 'utf-8');
    for (const match of content.matchAll(/\$basedir(?:_win)?\/([^"\s]+)/g)) {
      if (match[1]) {
        const target = path.resolve(binDir, match[1].replace(/^[/\\]+/, ''));
        if (isNodeExecutableScript(target)) {
          return target;
        }
      }
    }
  }
  const cmdShim = path.join(binDir, `${commandName}.cmd`);
  if (fs.existsSync(cmdShim)) {
    const content = fs.readFileSync(cmdShim, 'utf-8');
    for (const match of content.matchAll(/%dp0%\\([^"\r\n]+)/gi)) {
      if (match[1]) {
        const target = path.resolve(binDir, match[1].replace(/^[/\\]+/, ''));
        if (isNodeExecutableScript(target)) {
          return target;
        }
      }
    }
  }
  return null;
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

  const nodeScript = resolveNodeBinScript(command);
  const child = nodeScript
    ? spawn(process.execPath, [nodeScript, ...args], {
        stdio: 'inherit',
        env,
        shell: false,
      })
    : spawn(command, args, {
        stdio: 'inherit',
        env,
        shell: false,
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
