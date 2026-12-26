import { z } from 'zod';
import type { Automation, AutomationRun } from '@prisma/client';
import { prisma } from '../db.js';
import { AppError } from '../app-error.js';
import { findActiveRun } from './run-service.js';
import { queuePromptForActiveRun, startRunForNewMessage } from '../agents/orchestrator.js';
import { createProjectWithInitialRun } from './project-creation-service.js';
import { resolveWorkspaceRuntime } from './workspace-service.js';
import { redactProviderError } from './error-redaction.js';
import {
  COMMON_TIMEZONES,
  computeNextRunAt,
  describeScheduleZh,
  isValidTimeOfDay,
  isValidTimezone,
  type RepeatUnit,
} from './automation-schedule.js';

export const AutomationScheduleInputSchema = z.object({
  frequency: z.enum(['custom', 'hourly', 'daily', 'weekly', 'monthly']).optional(),
  repeatUnit: z.enum(['hourly', 'daily', 'weekly', 'monthly']).optional(),
  intervalValue: z.number().int().min(1).max(365).optional(),
  timeOfDay: z.string().max(5).nullable().optional(),
  timezone: z.string().min(1).max(64).optional(),
});

export const CreateAutomationSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  task: z.string().trim().min(2).max(12000),
  enabled: z.boolean().optional(),
  runScope: z.enum(['new_chat', 'existing_chat']).default('new_chat'),
  projectId: z.string().max(80).nullable().optional(),
  workspaceId: z.string().min(1).max(80).optional(),
  notifyLevel: z.enum(['all', 'important', 'none']).default('important'),
  schedule: AutomationScheduleInputSchema.optional(),
  // Flat schedule fields are also accepted for simple clients.
  frequency: z.enum(['custom', 'hourly', 'daily', 'weekly', 'monthly']).optional(),
  repeatUnit: z.enum(['hourly', 'daily', 'weekly', 'monthly']).optional(),
  intervalValue: z.number().int().min(1).max(365).optional(),
  timeOfDay: z.string().max(5).nullable().optional(),
  timezone: z.string().min(1).max(64).optional(),
});

export const UpdateAutomationSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  task: z.string().trim().min(2).max(12000).optional(),
  enabled: z.boolean().optional(),
  runScope: z.enum(['new_chat', 'existing_chat']).optional(),
  projectId: z.string().max(80).nullable().optional(),
  workspaceId: z.string().min(1).max(80).optional(),
  notifyLevel: z.enum(['all', 'important', 'none']).optional(),
  schedule: AutomationScheduleInputSchema.optional(),
  frequency: z.enum(['custom', 'hourly', 'daily', 'weekly', 'monthly']).optional(),
  repeatUnit: z.enum(['hourly', 'daily', 'weekly', 'monthly']).optional(),
  intervalValue: z.number().int().min(1).max(365).optional(),
  timeOfDay: z.string().max(5).nullable().optional(),
  timezone: z.string().min(1).max(64).optional(),
});

export type CreateAutomationInput = z.infer<typeof CreateAutomationSchema>;
export type UpdateAutomationInput = z.infer<typeof UpdateAutomationSchema>;

export interface AutomationRunDTO {
  id: string;
  automationId: string;
  status: 'running' | 'succeeded' | 'failed';
  trigger: 'schedule' | 'manual';
  projectId: string | null;
  agentRunId: string | null;
  messageId: string | null;
  detail: string | null;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

export interface AutomationDTO {
  id: string;
  workspaceId: string;
  name: string;
  task: string;
  enabled: boolean;
  runScope: 'new_chat' | 'existing_chat';
  projectId: string | null;
  projectName: string | null;
  frequency: string;
  repeatUnit: RepeatUnit;
  intervalValue: number;
  timeOfDay: string | null;
  timezone: string;
  notifyLevel: 'all' | 'important' | 'none';
  scheduleLabel: string;
  nextRunAt: string | null;
  lastRunAt: string | null;
  lastStatus: string | null;
  createdAt: string;
  updatedAt: string;
  runs?: AutomationRunDTO[];
}

export function automationRunToDTO(row: AutomationRun): AutomationRunDTO {
  return {
    id: row.id,
    automationId: row.automationId,
    status: row.status as AutomationRunDTO['status'],
    trigger: row.trigger as AutomationRunDTO['trigger'],
    projectId: row.projectId,
    agentRunId: row.agentRunId,
    messageId: row.messageId,
    detail: row.detail,
    error: row.error,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
  };
}

interface AutomationWithRelations extends Automation {
  project?: { id: string; name: string } | null;
  runs?: AutomationRun[];
}

export function automationToDTO(row: AutomationWithRelations): AutomationDTO {
  const schedule = {
    repeatUnit: row.repeatUnit as RepeatUnit,
    intervalValue: row.intervalValue,
    timeOfDay: row.timeOfDay,
    timezone: row.timezone,
  };
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    task: row.task,
    enabled: row.enabled,
    runScope: row.runScope as AutomationDTO['runScope'],
    projectId: row.projectId,
    projectName: row.project?.name ?? null,
    frequency: row.frequency,
    repeatUnit: schedule.repeatUnit,
    intervalValue: row.intervalValue,
    timeOfDay: row.timeOfDay,
    timezone: row.timezone,
    notifyLevel: row.notifyLevel as AutomationDTO['notifyLevel'],
    scheduleLabel: describeScheduleZh(schedule),
    nextRunAt: row.nextRunAt ? row.nextRunAt.toISOString() : null,
    lastRunAt: row.lastRunAt ? row.lastRunAt.toISOString() : null,
    lastStatus: row.lastStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...(row.runs ? { runs: row.runs.map(automationRunToDTO) } : {}),
  };
}

interface ResolvedScheduleFields {
  frequency: string;
  repeatUnit: RepeatUnit;
  intervalValue: number;
  timeOfDay: string | null;
  timezone: string;
}

function resolveScheduleFields(input: {
  frequency?: string;
  repeatUnit?: string;
  intervalValue?: number;
  timeOfDay?: string | null;
  timezone?: string;
  schedule?: CreateAutomationInput['schedule'];
}): ResolvedScheduleFields {
  const nested = input.schedule ?? {};
  const frequency = input.frequency ?? nested.frequency ?? 'custom';
  let repeatUnit = (input.repeatUnit ?? nested.repeatUnit ?? 'daily') as RepeatUnit;
  let intervalValue = input.intervalValue ?? nested.intervalValue ?? 1;
  let timeOfDay: string | null = input.timeOfDay !== undefined ? input.timeOfDay : (nested.timeOfDay ?? '09:00');
  const rawTimezone = input.timezone ?? nested.timezone ?? 'Asia/Shanghai';
  if (!isValidTimezone(rawTimezone)) {
    throw AppError.badRequest('invalid_timezone', `Unknown timezone: ${rawTimezone}`, { supported: COMMON_TIMEZONES });
  }
  const timezone = rawTimezone;

  // High-level presets imply their repeat contract.
  if (frequency === 'hourly' || frequency === 'daily' || frequency === 'weekly' || frequency === 'monthly') {
    repeatUnit = frequency;
    intervalValue = 1;
  }
  if (repeatUnit === 'hourly') timeOfDay = null;
  if (timeOfDay !== null && !isValidTimeOfDay(timeOfDay)) {
    throw AppError.badRequest('invalid_schedule', 'timeOfDay must be HH:MM (24-hour).');
  }
  if (!Number.isInteger(intervalValue) || intervalValue < 1 || intervalValue > 365) {
    throw AppError.badRequest('invalid_schedule', 'intervalValue must be an integer between 1 and 365.');
  }
  return { frequency, repeatUnit, intervalValue, timeOfDay, timezone };
}

async function assertTargetProject(runScope: string, projectId: string | null | undefined): Promise<string | null> {
  if (runScope !== 'existing_chat') return null;
  if (!projectId) throw AppError.badRequest('project_required', 'Choose an existing chat/project for this automation.');
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true } });
  if (!project) throw AppError.badRequest('project_not_found', 'The selected chat/project no longer exists.');
  return projectId;
}

function deriveName(task: string): string {
  const firstLine = task.split('\n').map((line) => line.trim()).find(Boolean) ?? task.trim();
  return firstLine.slice(0, 60) || 'Untitled automation';
}

export async function listAutomations(workspaceId?: string): Promise<AutomationDTO[]> {
  const rows = await prisma.automation.findMany({
    where: workspaceId ? { workspaceId } : undefined,
    orderBy: { updatedAt: 'desc' },
    include: { runs: { orderBy: { startedAt: 'desc' }, take: 5 } },
  });
  const projectIds = Array.from(new Set(rows.map((row) => row.projectId).filter((value): value is string => Boolean(value))));
  const projects = projectIds.length
    ? await prisma.project.findMany({ where: { id: { in: projectIds } }, select: { id: true, name: true } })
    : [];
  const projectNameById = new Map(projects.map((project) => [project.id, project.name]));
  return rows.map((row) => automationToDTO({ ...row, project: row.projectId ? { id: row.projectId, name: projectNameById.get(row.projectId) ?? '' } : null }));
}

export async function getAutomationOrThrow(automationId: string): Promise<AutomationWithRelations> {
  const row = await prisma.automation.findUnique({
    where: { id: automationId },
    include: { runs: { orderBy: { startedAt: 'desc' }, take: 20 } },
  });
  if (!row) throw AppError.notFound('automation_not_found', 'Automation not found.');
  return row;
}

export async function getAutomationDTO(automationId: string): Promise<AutomationDTO> {
  const row = await getAutomationOrThrow(automationId);
  const project = row.projectId
    ? await prisma.project.findUnique({ where: { id: row.projectId }, select: { id: true, name: true } })
    : null;
  return automationToDTO({ ...row, project });
}

export async function listAutomationRuns(automationId: string): Promise<AutomationRunDTO[]> {
  await getAutomationOrThrow(automationId);
  const rows = await prisma.automationRun.findMany({
    where: { automationId },
    orderBy: { startedAt: 'desc' },
    take: 50,
  });
  return rows.map(automationRunToDTO);
}

export async function createAutomation(rawInput: unknown): Promise<AutomationDTO> {
  const parsed = CreateAutomationSchema.safeParse(rawInput);
  if (!parsed.success) throw AppError.badRequest('validation_error', 'Invalid automation request.', parsed.error.flatten());
  const input = parsed.data;
  const schedule = resolveScheduleFields(input);
  const projectId = await assertTargetProject(input.runScope, input.projectId);
  const workspaceId = input.workspaceId ?? 'local';
  const workspace = await prisma.workspace.findUnique({ where: { id: workspaceId }, select: { id: true } });
  if (!workspace) throw AppError.badRequest('workspace_not_found', 'Workspace not found.');

  const nextRunAt = input.enabled === false
    ? null
    : computeNextRunAt({ from: new Date(), ...schedule });

  const row = await prisma.automation.create({
    data: {
      workspaceId,
      name: input.name?.trim() || deriveName(input.task),
      task: input.task.trim(),
      enabled: input.enabled ?? true,
      runScope: input.runScope,
      projectId,
      notifyLevel: input.notifyLevel,
      ...schedule,
      nextRunAt,
    },
  });
  return getAutomationDTO(row.id);
}

export async function updateAutomation(automationId: string, rawPatch: unknown): Promise<AutomationDTO> {
  const parsed = UpdateAutomationSchema.safeParse(rawPatch);
  if (!parsed.success) throw AppError.badRequest('validation_error', 'Invalid automation update.', parsed.error.flatten());
  const patch = parsed.data;
  const existing = await getAutomationOrThrow(automationId);

  // Precedence: explicit flat patch fields > fields inside patch.schedule >
  // the persisted values.
  const nested = patch.schedule;
  const mergedForValidation = {
    frequency: patch.frequency ?? nested?.frequency ?? existing.frequency,
    repeatUnit: patch.repeatUnit ?? nested?.repeatUnit ?? existing.repeatUnit,
    intervalValue: patch.intervalValue ?? nested?.intervalValue ?? existing.intervalValue,
    timeOfDay: patch.timeOfDay !== undefined
      ? patch.timeOfDay
      : nested?.timeOfDay !== undefined ? nested.timeOfDay : existing.timeOfDay,
    timezone: patch.timezone ?? nested?.timezone ?? existing.timezone,
  };
  const schedule = resolveScheduleFields(mergedForValidation);
  const runScope = patch.runScope ?? (existing.runScope as 'new_chat' | 'existing_chat');
  const projectId = await assertTargetProject(
    runScope,
    patch.projectId !== undefined ? patch.projectId : existing.projectId,
  );

  const enabled = patch.enabled ?? existing.enabled;
  // Recompute the schedule whenever schedule fields or re-enabling change it.
  const scheduleChanged = patch.frequency !== undefined
    || patch.repeatUnit !== undefined
    || patch.intervalValue !== undefined
    || patch.timeOfDay !== undefined
    || patch.timezone !== undefined
    || nested !== undefined;
  const nextRunAt = !enabled
    ? null
    : scheduleChanged || !existing.nextRunAt
      ? computeNextRunAt({ from: new Date(), ...schedule })
      : existing.nextRunAt;

  await prisma.automation.update({
    where: { id: automationId },
    data: {
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.task !== undefined ? { task: patch.task.trim() } : {}),
      ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
      ...(patch.notifyLevel !== undefined ? { notifyLevel: patch.notifyLevel } : {}),
      runScope,
      projectId,
      ...schedule,
      nextRunAt,
    },
  });
  return getAutomationDTO(automationId);
}

export async function deleteAutomation(automationId: string): Promise<{ id: string; deleted: true }> {
  await getAutomationOrThrow(automationId);
  await prisma.automation.delete({ where: { id: automationId } });
  return { id: automationId, deleted: true };
}

const TERMINAL_RUN_STATUSES = new Set(['succeeded', 'failed', 'stopped']);
const EXECUTION_TIMEOUT_MS = 120_000;

async function waitForAgentRunTerminal(agentRunId: string): Promise<{ status: string; error: string | null }> {
  const started = Date.now();
  let lastStatus = 'running';
  let lastError: string | null = null;
  while (Date.now() - started < EXECUTION_TIMEOUT_MS) {
    const run = await prisma.agentRun.findUnique({ where: { id: agentRunId }, select: { status: true, error: true } });
    if (run) {
      lastStatus = run.status;
      lastError = run.error;
      if (TERMINAL_RUN_STATUSES.has(run.status)) return { status: run.status, error: run.error };
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return { status: lastStatus === 'running' ? 'failed' : lastStatus, error: lastError ?? 'Automation wait timed out before the Agent Run reached a terminal state.' };
}

async function finishAutomationRun(
  automationRunId: string,
  data: { status: 'succeeded' | 'failed'; detail: string; error?: string | null; projectId?: string | null; agentRunId?: string | null; messageId?: string | null },
): Promise<void> {
  await prisma.automationRun.update({
    where: { id: automationRunId },
    data: {
      status: data.status,
      detail: data.detail,
      error: data.error ?? null,
      projectId: data.projectId ?? undefined,
      agentRunId: data.agentRunId ?? undefined,
      messageId: data.messageId ?? undefined,
      finishedAt: new Date(),
    },
  });
}

const inFlightRunIds = new Set<string>();

/**
 * Execute one AutomationRun row to completion. Real work:
 * - new_chat  → creates a real Project/Message/initial Agent Run via the same
 *   pipeline as the dashboard composer;
 * - existing_chat → posts the task as a real Message/edit Run, or enqueues it
 *   into the persistent queue when the chat already has an active Run.
 * The AutomationRun is settled from the AgentRun's terminal status.
 */
export async function executeAutomationRun(automationRunId: string): Promise<void> {
  if (inFlightRunIds.has(automationRunId)) return;
  inFlightRunIds.add(automationRunId);
  try {
    const runRow = await prisma.automationRun.findUnique({ where: { id: automationRunId } });
    if (!runRow || runRow.status !== 'running') return;
    const automation = await prisma.automation.findUnique({ where: { id: runRow.automationId } });
    if (!automation) {
      await finishAutomationRun(automationRunId, { status: 'failed', detail: 'Automation was deleted before execution.' });
      return;
    }

    let projectId: string | null = automation.projectId;
    let agentRunId: string | null = null;
    let messageId: string | null = null;
    let detail = '';

    const workspaceRuntime = await resolveWorkspaceRuntime(automation.workspaceId);
    const workspaceProviderOverride = workspaceRuntime.providerOverride;

    if (automation.runScope === 'new_chat') {
      const created = await createProjectWithInitialRun({
        prompt: automation.task,
        name: automation.name,
        workspaceId: automation.workspaceId,
        teamMode: workspaceRuntime.teamMode ?? true,
        providerOverride: workspaceProviderOverride,
      });
      projectId = created.project.id;
      agentRunId = created.run.id;
      messageId = created.message.id;
      detail = `Created a new chat/project “${created.project.name}” and started Agent Run ${created.run.id}.`;
      await prisma.automationRun.update({
        where: { id: automationRunId },
        data: { projectId, agentRunId, messageId, detail },
      });
    } else {
      if (!automation.projectId) throw AppError.badRequest('project_required', 'The target chat is missing.');
      const project = await prisma.project.findUnique({ where: { id: automation.projectId } });
      if (!project) throw AppError.badRequest('project_not_found', 'The selected chat/project no longer exists.');
      projectId = project.id;

      const active = await findActiveRun(project.id);
      if (active) {
        const queued = await queuePromptForActiveRun({ projectId: project.id, content: automation.task });
        detail = `Chat has an active Agent Run; task was persisted to the run queue (${queued.queueItemId}).`;
        await finishAutomationRun(automationRunId, { status: 'succeeded', detail, projectId });
        await prisma.automation.update({ where: { id: automation.id }, data: { lastRunAt: new Date(), lastStatus: 'succeeded' } });
        return;
      }

      const message = await prisma.message.create({
        data: {
          projectId: project.id,
          role: 'user',
          content: automation.task,
          kind: 'prompt',
          metadataJson: JSON.stringify({ origin: 'automation', automationId: automation.id }),
        },
      });
      messageId = message.id;
      const agentRun = await startRunForNewMessage({
        projectId: project.id,
        messageId: message.id,
        content: automation.task,
        mode: 'edit',
        options: { providerOverride: workspaceProviderOverride },
      });
      agentRunId = agentRun.id;
      detail = `Sent the task to the existing chat and started Agent Run ${agentRun.id}.`;
      await prisma.automationRun.update({
        where: { id: automationRunId },
        data: { projectId, agentRunId, messageId, detail },
      });
    }

    if (!agentRunId) {
      await finishAutomationRun(automationRunId, { status: 'failed', detail: 'Execution did not start an Agent Run.' });
      return;
    }

    const terminal = await waitForAgentRunTerminal(agentRunId);
    const succeeded = terminal.status === 'succeeded';
    const safeError = terminal.error ? redactProviderError(terminal.error, []) : null;
    const finalDetail = `${detail} Agent Run finished with status “${terminal.status}”.`;
    await finishAutomationRun(automationRunId, {
      status: succeeded ? 'succeeded' : 'failed',
      detail: finalDetail,
      error: safeError,
      projectId,
      agentRunId,
      messageId,
    });
    await prisma.automation.update({
      where: { id: automation.id },
      data: { lastRunAt: new Date(), lastStatus: succeeded ? 'succeeded' : 'failed' },
    });
  } catch (error) {
    const message = error instanceof Error ? redactProviderError(error.message, []) : 'Automation execution failed.';
    await finishAutomationRun(automationRunId, { status: 'failed', detail: 'Automation execution failed.', error: message }).catch(() => undefined);
    const runRow = await prisma.automationRun.findUnique({ where: { id: automationRunId }, select: { automationId: true } }).catch(() => null);
    if (runRow) {
      await prisma.automation.update({ where: { id: runRow.automationId }, data: { lastRunAt: new Date(), lastStatus: 'failed' } }).catch(() => undefined);
    }
  } finally {
    inFlightRunIds.delete(automationRunId);
  }
}

/** Manual "Run now": create the run row and execute in the background. */
export async function startAutomationRunNow(automationId: string, trigger: 'manual' | 'schedule' = 'manual'): Promise<AutomationRunDTO> {
  const automation = await getAutomationOrThrow(automationId);
  const active = await prisma.automationRun.findFirst({
    where: { automationId, status: 'running' },
    orderBy: { startedAt: 'desc' },
  });
  if (active) throw AppError.conflict('automation_run_active', 'This automation already has a running execution.');

  const run = await prisma.automationRun.create({
    data: { automationId, status: 'running', trigger, startedAt: new Date() },
  });
  await prisma.automation.update({ where: { id: automationId }, data: { lastStatus: 'running' } });
  void executeAutomationRun(run.id).catch(() => undefined);
  return automationRunToDTO(run);
}

/**
 * Scheduler tick: atomically claim every enabled automation whose nextRunAt
 * is due, advance nextRunAt immediately (so a slow run cannot double-fire),
 * then execute each claimed run.
 */
export async function runDueAutomations(now: Date = new Date()): Promise<{ claimed: string[] }> {
  const due = await prisma.automation.findMany({
    where: { enabled: true, nextRunAt: { lte: now } },
    take: 25,
    orderBy: { nextRunAt: 'asc' },
  });
  const claimed: string[] = [];
  for (const automation of due) {
    const nextRunAt = computeNextRunAt({
      from: now,
      repeatUnit: automation.repeatUnit as RepeatUnit,
      intervalValue: automation.intervalValue,
      timeOfDay: automation.timeOfDay,
      timezone: automation.timezone,
    });
    const claim = await prisma.automation.updateMany({
      where: { id: automation.id, enabled: true, nextRunAt: automation.nextRunAt },
      data: { nextRunAt, lastRunAt: now, lastStatus: 'running' },
    });
    if (claim.count !== 1) continue;
    const run = await prisma.automationRun.create({
      data: { automationId: automation.id, status: 'running', trigger: 'schedule', startedAt: now },
    });
    claimed.push(automation.id);
    void executeAutomationRun(run.id).catch(() => undefined);
  }
  return { claimed };
}
