export const ACTIVE_RUN_STATUSES = ['queued', 'running', 'awaiting_approval'] as const;
export const TERMINAL_RUN_STATUSES = ['succeeded', 'failed', 'stopped'] as const;

export type ActiveRunStatus = (typeof ACTIVE_RUN_STATUSES)[number];
export type TerminalRunStatus = (typeof TERMINAL_RUN_STATUSES)[number];

export function isActiveRunStatus(status: string | null | undefined): status is ActiveRunStatus {
  return typeof status === 'string' && (ACTIVE_RUN_STATUSES as readonly string[]).includes(status);
}

export function isTerminalRunStatus(status: string | null | undefined): status is TerminalRunStatus {
  return typeof status === 'string' && (TERMINAL_RUN_STATUSES as readonly string[]).includes(status);
}
