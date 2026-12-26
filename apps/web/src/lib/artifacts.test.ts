import { describe, expect, it } from 'vitest';
import { filterFileTree, normalizeFileTree } from './artifacts';
import type { FileArtifact, FileNode } from './types';

describe('artifact file tree helpers', () => {
  it('normalizes flat server metadata into searchable typed file nodes', () => {
    const serverFiles: FileArtifact[] = [
      { name: 'app.spec.json', path: 'app.spec.json', language: 'json', size: 128 },
      { name: 'api-contract.json', path: 'api-contract.json', language: 'json', size: 256 },
      { name: 'site.ts', path: 'generated/site.ts', language: 'typescript', size: 512 },
    ];

    const tree = normalizeFileTree(serverFiles);

    expect(tree.map((node) => node.name)).toEqual(
      expect.arrayContaining(['app.spec.json', 'api-contract.json', 'generated']),
    );
    expect(tree.find((node) => node.path === 'api-contract.json')).toMatchObject({
      type: 'file',
      language: 'json',
    });

    const matches = filterFileTree(tree, 'api-contract');
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({ type: 'file', path: 'api-contract.json' });
  });

  it('preserves an already hierarchical file tree', () => {
    const hierarchical: FileNode[] = [
      {
        name: 'generated',
        path: 'generated',
        type: 'directory',
        children: [
          { name: 'site.ts', path: 'generated/site.ts', type: 'file', language: 'typescript' },
        ],
      },
    ];

    expect(normalizeFileTree(hierarchical)).toBe(hierarchical);
    expect(filterFileTree(hierarchical, 'site.ts')).toHaveLength(1);
  });

  it('prunes directories without matching descendants', () => {
    const tree = normalizeFileTree([
      { name: 'api-contract.json', path: 'api-contract.json' },
      { name: 'theme.css', path: 'theme.css' },
    ]);

    expect(filterFileTree(tree, 'api-contract')).toEqual([
      expect.objectContaining({ path: 'api-contract.json' }),
    ]);
  });
});
