import { ApiClientError } from './api';
import { isTerminalRunStatus } from './run-status';
import type { Run } from './types';

interface RunRefetchQueryState {
  data?: Run;
  error: unknown;
}

interface RunRefetchQuery {
  state: RunRefetchQueryState;
}

const ACTIVE_RUN_REFETCH_INTERVAL_MS = 2_000;

export function isMissingRunError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError && error.status === 404;
}

export function getRunRefetchInterval(query: RunRefetchQuery): number | false {
  // A missing deep-linked Run is deterministic and must not generate endless 404s.
  if (isMissingRunError(query.state.error)) return false;

  if (isTerminalRunStatus(query.state.data?.status)) return false;

  // Continue polling active runs, and also retry an initial non-404 loading failure.
  return ACTIVE_RUN_REFETCH_INTERVAL_MS;
}
