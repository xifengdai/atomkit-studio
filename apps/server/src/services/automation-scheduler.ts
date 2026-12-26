import { env } from '../env.js';
import { runDueAutomations } from './automation-service.js';

export interface AutomationSchedulerHandle {
  stop: () => void;
}

/**
 * In-process real scheduler. It is started only from main.ts (never from
 * buildApp), so Fastify inject-based tests stay deterministic and own their
 * timing via the exported runDueAutomations tick.
 *
 * Each tick asks the service to atomically claim due rows and advance their
 * nextRunAt before executing, so overlapping ticks / multiple worker loops
 * cannot double-fire the same schedule occurrence.
 */
export function startAutomationScheduler(
  intervalMs: number = env.automationSchedulerIntervalMs,
): AutomationSchedulerHandle {
  let stopped = false;
  let tickInFlight = false;

  const tick = async (): Promise<void> => {
    if (stopped || tickInFlight) return;
    tickInFlight = true;
    try {
      const result = await runDueAutomations(new Date());
      if (result.claimed.length > 0 && env.logLevel !== 'silent') {
        // eslint-disable-next-line no-console
        console.info(`[automation-scheduler] claimed ${result.claimed.length} due automation(s)`);
      }
    } catch (error) {
      // The scheduler must never die on a failed tick; the next interval retries.
      // eslint-disable-next-line no-console
      console.error('[automation-scheduler] tick failed', error instanceof Error ? error.message : error);
    } finally {
      tickInFlight = false;
    }
  };

  // First check shortly after boot, then on the configured cadence.
  const initialTimer = setTimeout(() => {
    void tick();
  }, 2_000);
  initialTimer.unref?.();

  const timer = setInterval(() => {
    void tick();
  }, intervalMs);
  timer.unref?.();

  return {
    stop() {
      stopped = true;
      clearTimeout(initialTimer);
      clearInterval(timer);
    },
  };
}
