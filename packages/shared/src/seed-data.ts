import type { AppSpec } from './app-spec.js';

export type SeedRecord = Record<string, unknown>;

/**
 * New projects start with an empty dataset for every entity. User-created
 * records are persisted through the normal record API, so refreshes and
 * restarts keep them without re-seeding demo rows.
 */
export function getSeedRecords(spec: AppSpec): Record<string, SeedRecord[]> {
  const byEntity: Record<string, SeedRecord[]> = {};
  for (const entity of spec.entities) byEntity[entity.name] = [];
  return byEntity;
}
