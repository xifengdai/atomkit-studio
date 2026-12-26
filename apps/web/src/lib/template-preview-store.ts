import type { AppSpec, RecordItem } from './types';

/**
 * Browser-only data store for stateless template previews (/templates/:id).
 * The preview runtime renders the same EntityTable/RecordForm components as a
 * real project, but its records live in memory seeded from the generated
 * AppSpec — no Project/Run/database rows are created. Mutations update this
 * module store and TanStack Query invalidation refetches the rows.
 */

const recordsByEntity = new Map<string, RecordItem[]>();

function keyOf(templateId: string, entity: string): string {
  return `${templateId}::${entity}`;
}

export function seedTemplatePreview(templateId: string, spec: AppSpec): void {
  for (const entity of spec.entities ?? []) {
    const key = keyOf(templateId, entity.name);
    if (recordsByEntity.has(key)) continue; // never overwrite user edits on refetch/re-render
    const seedRows = Array.isArray(entity.seed) ? entity.seed : [];
    recordsByEntity.set(
      key,
      seedRows.map((row, index) => ({
        id: `preview_seed_${entity.name}_${index + 1}`,
        ...row,
      })),
    );
  }
}

export function listTemplateRecords(templateId: string, entity: string): RecordItem[] {
  return recordsByEntity.get(keyOf(templateId, entity)) ?? [];
}

export function createTemplateRecord(templateId: string, entity: string, body: Record<string, unknown>): RecordItem {
  const key = keyOf(templateId, entity);
  const record: RecordItem = {
    id: `preview_local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    ...body,
  };
  recordsByEntity.set(key, [record, ...listTemplateRecords(templateId, entity)]);
  return record;
}

export function updateTemplateRecord(
  templateId: string,
  entity: string,
  recordId: string,
  body: Record<string, unknown>,
): RecordItem {
  const key = keyOf(templateId, entity);
  const next = listTemplateRecords(templateId, entity).map((record) =>
    record.id === recordId ? { ...record, ...body } : record,
  );
  recordsByEntity.set(key, next);
  return next.find((record) => record.id === recordId) ?? { id: recordId, ...body };
}

export function deleteTemplateRecord(templateId: string, entity: string, recordId: string): { id: string } {
  const key = keyOf(templateId, entity);
  recordsByEntity.set(key, listTemplateRecords(templateId, entity).filter((record) => record.id !== recordId));
  return { id: recordId };
}
