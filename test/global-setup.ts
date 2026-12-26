import { execSync } from 'node:child_process';
import { rmSync } from 'node:fs';

export default async function setup(): Promise<void> {
  const dbPath = '/tmp/atomkit-vitest.db';
  for (const suffix of ['', '-journal', '-wal', '-shm']) {
    rmSync(`${dbPath}${suffix}`, { force: true });
  }
  execSync('pnpm --filter @atomkit/server exec prisma db push --skip-generate', {
    cwd: process.cwd(),
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: `file:${dbPath}` },
  });
}
