import { describe, expect, it } from 'vitest';
import type { AppSpec } from './types';
import {
  createTemplateRecord,
  deleteTemplateRecord,
  listTemplateRecords,
  seedTemplatePreview,
  updateTemplateRecord,
} from './template-preview-store';

function specWithEntities(entities: Array<{ name: string; seed?: Array<Record<string, unknown>> }>): AppSpec {
  return { entities } as unknown as AppSpec;
}

const TEMPLATE_A = 'tpl_crm';
const TEMPLATE_B = 'tpl_booking';

// The store is a module-level Map with no clear(); scenarios use unique
// template ids so cross-test state cannot interfere.
describe('template-preview-store seeding', () => {
  it('seeds entities with deterministic preview ids and seed rows', () => {
    const templateId = 'tpl_seed_basic';
    seedTemplatePreview(
      templateId,
      specWithEntities([
        { name: 'customers', seed: [{ name: 'Ada', stage: 'lead' }, { name: 'Bo', stage: 'won' }] },
        { name: 'notes' }, // no seed → empty list
      ]),
    );

    const customers = listTemplateRecords(templateId, 'customers');
    expect(customers).toHaveLength(2);
    expect(customers[0]).toMatchObject({ id: 'preview_seed_customers_1', name: 'Ada', stage: 'lead' });
    expect(customers[1].id).toBe('preview_seed_customers_2');
    expect(listTemplateRecords(templateId, 'notes')).toEqual([]);
    expect(listTemplateRecords(templateId, 'missing_entity')).toEqual([]);
  });

  it('never overwrites user-created rows when seeding runs again after a refetch', () => {
    const templateId = 'tpl_seed_idempotent';
    const spec = specWithEntities([{ name: 'customers', seed: [{ name: 'Seed' }] }]);

    seedTemplatePreview(templateId, spec);
    const created = createTemplateRecord(templateId, 'customers', { name: 'User row' });
    expect(listTemplateRecords(templateId, 'customers')).toHaveLength(2);

    // TanStack refetch/re-render calls seed again with the same spec.
    seedTemplatePreview(templateId, spec);
    const rows = listTemplateRecords(templateId, 'customers');
    expect(rows).toHaveLength(2);
    expect(rows[0].id).toBe(created.id);
    expect(rows.map((row) => row.name)).toEqual(['User row', 'Seed']);
  });

  it('isolates records by template id', () => {
    seedTemplatePreview(TEMPLATE_A, specWithEntities([{ name: 'items', seed: [{ title: 'A' }] }]));
    seedTemplatePreview(TEMPLATE_B, specWithEntities([{ name: 'items', seed: [{ title: 'B' }] }]));

    expect(listTemplateRecords(TEMPLATE_A, 'items')[0].title).toBe('A');
    expect(listTemplateRecords(TEMPLATE_B, 'items')[0].title).toBe('B');
  });
});

describe('template-preview-store mutations', () => {
  const templateId = 'tpl_mutations';

  it('creates, updates immutably and deletes preview records', () => {
    seedTemplatePreview(templateId, specWithEntities([{ name: 'tasks', seed: [{ title: 'One', done: false }] }]));

    const created = createTemplateRecord(templateId, 'tasks', { title: 'Two', done: false });
    expect(created.id).toMatch(/^preview_local_/);
    expect(listTemplateRecords(templateId, 'tasks')[0]).toMatchObject({ id: created.id, title: 'Two' });

    const originalSeed = listTemplateRecords(templateId, 'tasks')[1];
    const updated = updateTemplateRecord(templateId, 'tasks', created.id, { done: true });
    expect(updated).toMatchObject({ id: created.id, title: 'Two', done: true });

    // Stored row is replaced, not mutated in place.
    const storedCreated = listTemplateRecords(templateId, 'tasks').find((row) => row.id === created.id);
    expect(storedCreated?.done).toBe(true);
    expect(originalSeed.done).toBe(false);

    // Updating a missing id still returns a usable merged record.
    const fallback = updateTemplateRecord(templateId, 'tasks', 'ghost', { title: 'Ghost' });
    expect(fallback).toMatchObject({ id: 'ghost', title: 'Ghost' });

    deleteTemplateRecord(templateId, 'tasks', created.id);
    const remaining = listTemplateRecords(templateId, 'tasks');
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('preview_seed_tasks_1');
  });
});
