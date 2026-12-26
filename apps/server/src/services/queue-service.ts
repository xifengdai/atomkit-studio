import type { PromptQueueItemDTO } from '@atomkit/shared';
import { prisma } from '../db.js';
import { AppError } from '../app-error.js';
import { queueItemToDTO } from '../serializers.js';
import { toPersistedProviderOverride } from './provider-service.js';

export async function listQueue(projectId: string): Promise<PromptQueueItemDTO[]> {
  const rows = await prisma.promptQueueItem.findMany({
    where: { projectId, status: { in: ['queued', 'processing', 'failed'] } },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
  });
  return rows.map(queueItemToDTO);
}

export async function enqueueItem(input: {
  projectId: string;
  content: string;
  clientMessageId?: string;
  selection?: unknown;
  providerOverride?: unknown;
  position?: number;
}): Promise<PromptQueueItemDTO> {
  const count = await prisma.promptQueueItem.count({ where: { projectId: input.projectId, status: 'queued' } });
  const row = await prisma.promptQueueItem.create({
    data: {
      projectId: input.projectId,
      content: input.content,
      clientMessageId: input.clientMessageId,
      position: input.position ?? count,
      selectionJson: input.selection === undefined ? null : JSON.stringify(input.selection),
      providerOverrideJson: input.providerOverride === undefined
        ? null
        : JSON.stringify(toPersistedProviderOverride(input.providerOverride, `project:${input.projectId}`)),
      status: 'queued',
    },
  });
  return queueItemToDTO(row);
}

export async function updateQueueItem(projectId: string, itemId: string, patch: { content?: string; position?: number; status?: string }): Promise<PromptQueueItemDTO> {
  const item = await prisma.promptQueueItem.findFirst({ where: { id: itemId, projectId } });
  if (!item) throw AppError.notFound('queue_item_not_found', 'Queue item not found.');
  const row = await prisma.promptQueueItem.update({
    where: { id: item.id },
    data: {
      ...(patch.content !== undefined ? { content: patch.content } : {}),
      ...(patch.position !== undefined ? { position: patch.position } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
    },
  });
  return queueItemToDTO(row);
}

export async function deleteQueueItem(projectId: string, itemId: string): Promise<void> {
  const item = await prisma.promptQueueItem.findFirst({ where: { id: itemId, projectId } });
  if (!item) throw AppError.notFound('queue_item_not_found', 'Queue item not found.');
  if (item.status === 'processing') {
    await prisma.promptQueueItem.update({ where: { id: item.id }, data: { status: 'cancelled' } });
    return;
  }
  await prisma.promptQueueItem.delete({ where: { id: item.id } });
}

export async function setQueuePaused(projectId: string, paused: boolean): Promise<{ queuePaused: boolean }> {
  const project = await prisma.project.update({ where: { id: projectId }, data: { queuePaused: paused } });
  return { queuePaused: project.queuePaused };
}

export async function claimNextQueueItem(projectId: string) {
  const next = await prisma.promptQueueItem.findFirst({
    where: {
      projectId,
      status: 'queued',
      project: { queuePaused: false },
    },
    orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
  });
  if (!next) return null;

  // Re-check pause and queued state atomically. A drain from the previous run
  // can overlap with a reviewer pressing pause and enqueueing the next prompt.
  const claim = await prisma.promptQueueItem.updateMany({
    where: {
      id: next.id,
      projectId,
      status: 'queued',
      project: { queuePaused: false },
    },
    data: { status: 'processing', sentAt: new Date() },
  });
  if (claim.count === 0) return null;

  return prisma.promptQueueItem.findUniqueOrThrow({ where: { id: next.id } });
}

export async function markQueueItemSent(itemId: string, messageId: string): Promise<void> {
  await prisma.promptQueueItem.update({ where: { id: itemId }, data: { status: 'sent', messageId } });
}

export async function failQueueItem(itemId: string, message: string): Promise<void> {
  await prisma.promptQueueItem.update({ where: { id: itemId }, data: { status: 'failed', lastError: message } });
}
