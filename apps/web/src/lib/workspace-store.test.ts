import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_WORKSPACE_ID,
  getWorkspaceId,
  setWorkspaceId,
  subscribeWorkspace,
} from './workspace-store';

interface MemoryStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  clear(): void;
}

function createMemoryStorage(initial: Record<string, string> = {}): MemoryStorage & { store: Map<string, string> } {
  const store = new Map(Object.entries(initial));
  return {
    store,
    getItem: (key) => (store.has(key) ? store.get(key) ?? null : null),
    setItem: (key, value) => {
      store.set(key, String(value));
    },
    removeItem: (key) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  setWorkspaceId(DEFAULT_WORKSPACE_ID);
});

describe('workspace-store selection', () => {
  it('defaults to the protected built-in local workspace', () => {
    expect(DEFAULT_WORKSPACE_ID).toBe('local');
    setWorkspaceId('local');
    expect(getWorkspaceId()).toBe('local');
  });

  it('notifies subscribers only on real changes and supports unsubscribe', () => {
    const seen: string[] = [];
    const unsubscribe = subscribeWorkspace(() => seen.push(getWorkspaceId()));

    setWorkspaceId('ws_1');
    expect(getWorkspaceId()).toBe('ws_1');
    setWorkspaceId('ws_1'); // identical → no notification
    setWorkspaceId(' ws_2 '); // trims
    expect(getWorkspaceId()).toBe('ws_2');
    setWorkspaceId('   '); // blank → default
    expect(getWorkspaceId()).toBe('local');

    expect(seen).toEqual(['ws_1', 'ws_2', 'local']);
    unsubscribe();

    setWorkspaceId('ws_3');
    expect(seen).toEqual(['ws_1', 'ws_2', 'local']);
  });

  it('persists selections to localStorage under the atomkit key', () => {
    const storage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage: storage });

    setWorkspaceId('ws_persist');
    expect(storage.getItem('atomkit.workspaceId')).toBe('ws_persist');

    setWorkspaceId('local');
    expect(storage.getItem('atomkit.workspaceId')).toBe('local');
  });

  it('stays in-memory when localStorage writes throw (private mode)', () => {
    const brokenStorage: MemoryStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
      removeItem: () => undefined,
      clear: () => undefined,
    };
    vi.stubGlobal('window', { localStorage: brokenStorage });

    expect(() => setWorkspaceId('ws_memory')).not.toThrow();
    expect(getWorkspaceId()).toBe('ws_memory');
  });

  it('hydrates the initial selection from persisted storage on module load', async () => {
    const storage = createMemoryStorage({ 'atomkit.workspaceId': 'ws_seeded' });
    vi.stubGlobal('window', { localStorage: storage });
    vi.resetModules();

    const fresh = await import('./workspace-store');
    expect(fresh.getWorkspaceId()).toBe('ws_seeded');
  });

  it('falls back to local when persisted storage is missing or blank', async () => {
    const storage = createMemoryStorage({ 'atomkit.workspaceId': '   ' });
    vi.stubGlobal('window', { localStorage: storage });
    vi.resetModules();

    const fresh = await import('./workspace-store');
    expect(fresh.getWorkspaceId()).toBe('local');
  });
});
