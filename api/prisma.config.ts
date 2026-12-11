import * as fs from 'node:fs';
import * as path from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { defineConfig, env } from 'prisma/config';

const isTestEnv = process.env.NODE_ENV === 'test';
const envFiles = isTestEnv ? ['.env.test', '.env.test.local'] : ['.env'];

for (const file of envFiles) {
  const filePath = path.resolve(process.cwd(), file);
  if (fs.existsSync(filePath)) {
    loadDotenv({ path: filePath, override: isTestEnv });
  }
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url:
      process.env.PRISMA_DATABASE_URL ||
      process.env.DIRECT_URL ||
      env('DATABASE_URL'),
  },
});
