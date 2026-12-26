import type { EntityDef, FieldDef } from '@atomkit/shared';
import { prisma } from '../db.js';
import { AppError } from '../app-error.js';

export type RecordData = Record<string, unknown> & { id?: string };

export function getEntity(spec: { entities: EntityDef[] }, entityName: string): EntityDef {
  const entity = spec.entities.find((item) => item.name.toLowerCase() === entityName.toLowerCase());
  if (!entity) throw AppError.notFound('entity_not_found', `Entity “${entityName}” is not part of this AppSpec.`);
  return entity;
}

function validateField(field: FieldDef, value: unknown, partial: boolean): unknown {
  if (value === undefined || value === null || value === '') {
    if (field.required && !partial) throw AppError.badRequest('validation_error', `${field.label} is required.`, { field: field.name });
    return value === '' ? null : value;
  }

  switch (field.type) {
    case 'number': {
      const numberValue = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(numberValue)) throw AppError.badRequest('validation_error', `${field.label} must be a number.`, { field: field.name });
      return numberValue;
    }
    case 'boolean': {
      if (typeof value === 'boolean') return value;
      if (value === 'true' || value === 'on' || value === 1) return true;
      if (value === 'false' || value === 'off' || value === 0) return false;
      throw AppError.badRequest('validation_error', `${field.label} must be a boolean.`, { field: field.name });
    }
    case 'select': {
      const stringValue = String(value);
      if (field.options && !field.options.includes(stringValue)) {
        throw AppError.badRequest('validation_error', `${field.label} must be one of: ${field.options.join(', ')}.`, { field: field.name });
      }
      return stringValue;
    }
    case 'email': {
      const stringValue = String(value);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(stringValue)) throw AppError.badRequest('validation_error', `${field.label} must be a valid email.`, { field: field.name });
      return stringValue;
    }
    case 'url': {
      try {
        const url = new URL(String(value));
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('bad protocol');
        return url.toString();
      } catch {
        throw AppError.badRequest('validation_error', `${field.label} must be a valid http(s) URL.`, { field: field.name });
      }
    }
    case 'date': {
      const stringValue = String(value);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(stringValue) && Number.isNaN(Date.parse(stringValue))) {
        throw AppError.badRequest('validation_error', `${field.label} must be a date.`, { field: field.name });
      }
      return stringValue;
    }
    default:
      if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
        throw AppError.badRequest('validation_error', `${field.label} must be a scalar value.`, { field: field.name });
      }
      return String(value);
  }
}

export function validateRecord(entity: EntityDef, input: unknown, partial = false): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw AppError.badRequest('validation_error', 'Record data must be an object.');
  }
  const source = input as Record<string, unknown>;
  const allowed = new Map(entity.fields.map((field) => [field.name, field]));
  const output: Record<string, unknown> = {};

  for (const field of entity.fields) {
    if (source[field.name] !== undefined) {
      output[field.name] = validateField(field, source[field.name], partial);
    } else if (!partial && field.defaultValue !== undefined) {
      output[field.name] = field.defaultValue;
    } else if (field.required && !partial) {
      throw AppError.badRequest('validation_error', `${field.label} is required.`, { field: field.name });
    }
  }

  for (const key of Object.keys(source)) {
    if (key === 'id') continue;
    if (!allowed.has(key)) throw AppError.badRequest('unknown_field', `Field “${key}” is not allowed for ${entity.label}.`, { field: key });
  }
  return output;
}

function hydrate(row: { id: string; dataJson: string }): RecordData {
  const data = JSON.parse(row.dataJson) as Record<string, unknown>;
  return { ...data, id: row.id };
}

export async function listRecords(projectId: string, entityName: string): Promise<RecordData[]> {
  const rows = await prisma.entityRecord.findMany({
    where: { projectId, entityName },
    orderBy: { createdAt: 'desc' },
    take: 500,
  });
  return rows.map(hydrate);
}

export async function createRecord(projectId: string, entity: EntityDef, input: unknown): Promise<RecordData> {
  const data = validateRecord(entity, input);
  const row = await prisma.entityRecord.create({
    data: { projectId, entityName: entity.name, dataJson: JSON.stringify(data) },
  });
  return hydrate(row);
}

export async function updateRecord(projectId: string, entity: EntityDef, recordId: string, input: unknown): Promise<RecordData> {
  const existing = await prisma.entityRecord.findFirst({ where: { id: recordId, projectId, entityName: entity.name } });
  if (!existing) throw AppError.notFound('record_not_found', 'Record not found.');
  const current = JSON.parse(existing.dataJson) as Record<string, unknown>;
  const patch = validateRecord(entity, input, true);
  const merged = { ...current, ...patch };
  const row = await prisma.entityRecord.update({ where: { id: existing.id }, data: { dataJson: JSON.stringify(merged) } });
  return hydrate(row);
}

export async function deleteRecord(projectId: string, entityName: string, recordId: string): Promise<void> {
  const result = await prisma.entityRecord.deleteMany({ where: { id: recordId, projectId, entityName } });
  if (result.count === 0) throw AppError.notFound('record_not_found', 'Record not found.');
}

export async function seedRecords(projectId: string, records: Record<string, Array<Record<string, unknown>>>): Promise<number> {
  const rows = Object.entries(records).flatMap(([entityName, items]) =>
    items.map((item) => {
      const { id: _seedId, ...data } = item;
      return prisma.entityRecord.create({
        data: {
          projectId,
          entityName,
          dataJson: JSON.stringify(data),
        },
      });
    }),
  );
  await prisma.$transaction(rows);
  return rows.length;
}
