import { useSyncExternalStore } from 'react';

/**
 * Currently selected workspace for the web client. The source of truth for
 * workspaces lives on the server (GET /api/workspaces); this store only keeps
 * the active selection across the SPA and persists it per browser profile.
 */
export const DEFAULT_WORKSPACE_ID = 'local';
const STORAGE_KEY = 'atomkit.workspaceId';

function readInitialWorkspaceId(): string {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)?.trim();
    return stored || DEFAULT_WORKSPACE_ID;
  } catch {
    return DEFAULT_WORKSPACE_ID;
  }
}

let currentWorkspaceId: string = readInitialWorkspaceId();
const listeners = new Set<() => void>();

export function getWorkspaceId(): string {
  return currentWorkspaceId;
}

export function setWorkspaceId(workspaceId: string): void {
  const next = workspaceId.trim() || DEFAULT_WORKSPACE_ID;
  if (next === currentWorkspaceId) return;
  currentWorkspaceId = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Storage may be unavailable (private mode); in-memory selection still works.
  }
  listeners.forEach((listener) => listener());
}

export function subscribeWorkspace(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useWorkspaceId(): string {
  return useSyncExternalStore(subscribeWorkspace, getWorkspaceId, getWorkspaceId);
}
