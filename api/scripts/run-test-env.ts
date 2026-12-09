/**
 * Loads isolated test environment files (.env.test.local, .env.test) without
 * ever reading production .env, then executes the requested command.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { spawn } from 'node:child_process';
import { config as loadDotenv } from 'dotenv';

const [, , command, ...args] = process.argv;
if (!command) {
  console.error('Usage: tsx scripts/run-test-env.ts <command> [...args]');
  process.exit(1);
}

const env: NodeJS.ProcessEnv = {
  ...process.env,
  NODE_ENV: 'test',
};

// Load .env.test first, then allow .env.test.local to override it.
// Never load .env (production/development) into test processes.
for (const file of ['.env.test', '.env.test.local']) {
  const filePath = path.resolve(process.cwd(), file);
  if (fs.existsSync(filePath)) {
    loadDotenv({ path: filePath, processEnv: env, override: true });
  }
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
