import type { RunDetailDTO } from '@atomkit/shared';
import { prisma } from '../db.js';
import { AppError } from '../app-error.js';
import { runToDTO } from '../serializers.js';

export async function createRunRecord(input: {
  projectId: string;
  messageId?: string | null;
  orchestrationMode: RunDetailDTO['orchestrationMode'];
  generatorMode: RunDetailDTO['generatorMode'];
  providerId?: string | null;
  provider?: string | null;
  providerSource?: string | null;
  model?: string | null;
  phase?: RunDetailDTO['phase'];
  currentStep?: string | null;
}): Promise<RunDetailDTO> {
  const row = await prisma.agentRun.create({
    data: {
      projectId: input.projectId,
      messageId: input.messageId ?? null,
      status: 'queued',
      phase: input.phase ?? 'queued',
      currentStep: input.currentStep ?? 'Run queued',
      orchestrationMode: input.orchestrationMode,
      generatorMode: input.generatorMode,
      providerId: input.providerId ?? null,
      provider: input.provider ?? null,
      providerSource: input.providerSource ?? null,
      model: input.model ?? null,
    },
  });
  return runToDTO(row);
}

export async function getRunOrThrow(runId: string): Promise<RunDetailDTO> {
  const row = await prisma.agentRun.findUnique({ where: { id: runId } });
  if (!row) throw AppError.notFound('run_not_found', 'Run not found.');
  return runToDTO(row);
}

export async function getRunRowOrThrow(runId: string) {
  const row = await prisma.agentRun.findUnique({ where: { id: runId } });
  if (!row) throw AppError.notFound('run_not_found', 'Run not found.');
  return row;
}

export async function listProjectRuns(projectId: string): Promise<RunDetailDTO[]> {
  const rows = await prisma.agentRun.findMany({ where: { projectId }, orderBy: { createdAt: 'desc' }, take: 50 });
  return rows.map(runToDTO);
}

export async function findActiveRun(projectId: string) {
  return prisma.agentRun.findFirst({
    where: { projectId, status: { in: ['queued', 'running', 'awaiting_approval'] } },
    orderBy: { createdAt: 'desc' },
  });
}

export async function requestStop(runId: string): Promise<RunDetailDTO> {
  const run = await getRunRowOrThrow(runId);
  if (['succeeded', 'failed', 'stopped'].includes(run.status)) return runToDTO(run);
  const updated = await prisma.agentRun.update({
    where: { id: runId },
    data: { cancelRequested: true, currentStep: 'Stop requested at the next safe boundary' },
  });
  return runToDTO(updated);
}

export async function isStopRequested(runId: string): Promise<boolean> {
  const run = await prisma.agentRun.findUnique({ where: { id: runId }, select: { cancelRequested: true, status: true } });
  return Boolean(run?.cancelRequested || run?.status === 'stopped');
}
