import { buildApp } from './app.js';
import { env } from './env.js';
import { connectDatabase, disconnectDatabase, prisma } from './db.js';
import { ensureDefaultWorkspace } from './services/workspace-service.js';
import { startAutomationScheduler, type AutomationSchedulerHandle } from './services/automation-scheduler.js';

async function main(): Promise<void> {
  await connectDatabase();
  await ensureDefaultWorkspace().catch((error: unknown) => {
    // A missing/migrated database must not crash boot; db push is part of setup.
    console.error('[startup] Failed to ensure default workspace', error instanceof Error ? error.message : error);
  });
  const app = await buildApp();

  const scheduler: AutomationSchedulerHandle | null = env.automationSchedulerEnabled
    ? startAutomationScheduler()
    : null;

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, 'Shutting down');
    scheduler?.stop();
    await app.close().catch(() => undefined);
    await disconnectDatabase().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ host: env.host, port: env.port });
  app.log.info(`AtomKit Server listening on http://localhost:${env.port}`);
  if (scheduler) app.log.info({ intervalMs: env.automationSchedulerIntervalMs }, 'Automation scheduler started');
}

main().catch(async (error: unknown) => {
  console.error('Fatal server startup error', error);
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
