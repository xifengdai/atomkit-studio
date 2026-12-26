import { randomUUID } from 'node:crypto';
import type { SseEvent, SseEventType } from '@atomkit/shared';
import { prisma } from '../db.js';
import { eventBus } from './event-bus.js';

export interface AppendEventInput {
  runId: string;
  type: SseEventType | string;
  agent?: string;
  message?: string;
  payload?: unknown;
}

function toIso(value: Date): string {
  return value.toISOString();
}

export async function appendEvent(input: AppendEventInput): Promise<SseEvent> {
  const aggregate = await prisma.agentEvent.aggregate({
    where: { runId: input.runId },
    _max: { sequence: true },
  });
  const sequence = (aggregate._max.sequence ?? 0) + 1;
  const created = await prisma.agentEvent.create({
    data: {
      id: randomUUID(),
      runId: input.runId,
      sequence,
      type: input.type,
      agent: input.agent ?? null,
      message: input.message ?? null,
      payloadJson: input.payload === undefined ? null : JSON.stringify(input.payload),
    },
  });

  const event: SseEvent = {
    id: created.id,
    runId: created.runId,
    sequence: created.sequence,
    type: created.type,
    agent: (created.agent as SseEvent['agent']) ?? undefined,
    message: created.message ?? undefined,
    payload: created.payloadJson ? JSON.parse(created.payloadJson) : undefined,
    createdAt: toIso(created.createdAt),
  };
  eventBus.publish(input.runId, event);
  return event;
}

export async function listEvents(runId: string, afterSequence = 0): Promise<SseEvent[]> {
  const rows = await prisma.agentEvent.findMany({
    where: { runId, sequence: { gt: afterSequence } },
    orderBy: { sequence: 'asc' },
  });
  return rows.map((row) => ({
    id: row.id,
    runId: row.runId,
    sequence: row.sequence,
    type: row.type,
    agent: (row.agent as SseEvent['agent']) ?? undefined,
    message: row.message ?? undefined,
    payload: row.payloadJson ? JSON.parse(row.payloadJson) : undefined,
    createdAt: toIso(row.createdAt),
  }));
}
