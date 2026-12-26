import { describe, expect, it } from 'vitest';
import { ApiClientError } from './api';
import { getRunRefetchInterval } from './run-polling';
import type { Run } from './types';

const activeRun = { id: 'run-active', status: 'running' } as Run;
const succeededRun = { id: 'run-done', status: 'succeeded' } as Run;

describe('getRunRefetchInterval', () => {
  it('stops only the deterministic missing-run 404 before data exists', () => {
    const error = new ApiClientError('Run not found', 404, 'RUN_NOT_FOUND');

    expect(getRunRefetchInterval({ state: { data: undefined, error } })).toBe(false);
  });

  it('keeps polling an active run after a transient background refetch error', () => {
    const error = new ApiClientError('database is busy', 503, 'DATABASE_BUSY', undefined, true);

    expect(getRunRefetchInterval({ state: { data: activeRun, error } })).toBe(2_000);
  });

  it('keeps retrying an initial non-404 load failure', () => {
    const error = new ApiClientError('network unavailable', 0, 'NETWORK_ERROR', undefined, true);

    expect(getRunRefetchInterval({ state: { data: undefined, error } })).toBe(2_000);
  });

  it('stops polling terminal runs even when the final background refetch errors', () => {
    const error = new ApiClientError('temporary server error', 500, 'SERVER_ERROR');

    expect(getRunRefetchInterval({ state: { data: succeededRun, error } })).toBe(false);
  });
});
