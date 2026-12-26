import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/db.js';
import { runDueAutomations } from '../src/services/automation-service.js';

const token = `autotest${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

type Envelope<T = any> = { success: boolean; data?: T; error?: { code: string; message: string } };

interface AutomationRunRow {
  id: string;
  status: 'running' | 'succeeded' | 'failed';
  trigger: 'manual' | 'schedule';
  projectId: string | null;
  agentRunId: string | null;
  messageId: string | null;
  detail: string | null;
  error: string | null;
}

describe('Automations API + real scheduler/execution', () => {
  let app: FastifyInstance;
  const automationIds: string[] = [];

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    // Automations cascade their run rows; projects created by executions are
    // loose-linked and removed by the unique task token.
    if (automationIds.length) {
      await prisma.automation.deleteMany({ where: { id: { in: automationIds } } }).catch(() => undefined);
    }
    await prisma.project.deleteMany({ where: { prompt: { contains: token } } }).catch(() => undefined);
    await app.close();
    await prisma.$disconnect();
  });

  async function api<T = any>(method: string, url: string, body?: unknown): Promise<{ status: number; body: Envelope<T> }> {
    const response = await app.inject({
      method,
      url,
      payload: body as never,
      headers: body ? { 'content-type': 'application/json' } : undefined,
    });
    return { status: response.statusCode, body: response.json() as Envelope<T> };
  }

  async function createAutomation(body: Record<string, unknown>): Promise<any> {
    const response = await api('POST', '/api/automations', body);
    expect(response.status, response.body.error?.message).toBe(201);
    expect(response.body.success).toBe(true);
    automationIds.push(response.body.data.id);
    return response.body.data;
  }

  async function waitForAutomationRun(
    automationId: string,
    runId: string,
    timeoutMs = 90_000,
  ): Promise<AutomationRunRow> {
    const started = Date.now();
    let last: AutomationRunRow | undefined;
    while (Date.now() - started < timeoutMs) {
      const response = await api<AutomationRunRow[]>('GET', `/api/automations/${automationId}/runs`);
      last = response.body.data?.find((run) => run.id === runId);
      if (last && last.status !== 'running') return last;
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    throw new Error(`Automation run ${runId} did not finish: ${JSON.stringify(last)}`);
  }

  async function waitForAgentRun(runId: string, timeoutMs = 60_000): Promise<any> {
    const started = Date.now();
    let last: any;
    while (Date.now() - started < timeoutMs) {
      const response = await api('GET', `/api/runs/${runId}`);
      last = response.body.data;
      if (last && ['succeeded', 'failed', 'stopped'].includes(last.status)) return last;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`Agent run ${runId} did not finish: ${JSON.stringify(last)}`);
  }

  it('rejects invalid task, missing target chat and bad schedule fields', async () => {
    const emptyTask = await api('POST', '/api/automations', { task: '' });
    expect(emptyTask.status).toBe(400);
    expect(emptyTask.body.error?.code).toBe('validation_error');

    const missingProject = await api('POST', '/api/automations', {
      task: `${token} existing chat without project`,
      runScope: 'existing_chat',
    });
    expect(missingProject.status).toBe(400);
    expect(missingProject.body.error?.code).toBe('project_required');

    const badTimezone = await api('POST', '/api/automations', {
      task: `${token} bad timezone automation`,
      timezone: 'Atlantis/Nowhere',
    });
    expect(badTimezone.status).toBe(400);
    expect(badTimezone.body.error?.code).toBe('invalid_timezone');

    const badTime = await api('POST', '/api/automations', {
      task: `${token} bad time automation`,
      timeOfDay: '25:99',
    });
    expect(badTime.status).toBe(400);
    expect(badTime.body.error?.code).toBe('invalid_schedule');
  });

  it('creates, lists and edits a manual automation with recomputed next run', async () => {
    const created = await createAutomation({
      name: `Schedule QA ${token}`,
      task: `${token} 每天早上生成项目摘要`,
      runScope: 'new_chat',
      frequency: 'custom',
      repeatUnit: 'daily',
      intervalValue: 1,
      timeOfDay: '09:00',
      timezone: 'Asia/Shanghai',
      notifyLevel: 'important',
    });
    expect(created.id).toBeTruthy();
    expect(created.enabled).toBe(true);
    expect(created.nextRunAt).toBeTruthy();
    expect(new Date(created.nextRunAt).getTime()).toBeGreaterThan(Date.now() - 60_000);
    expect(created.scheduleLabel).toContain('每天');
    expect(created.timezone).toBe('Asia/Shanghai');

    const list = await api('GET', '/api/automations');
    expect(list.status).toBe(200);
    expect(list.body.data.map((item: any) => item.id)).toContain(created.id);

    const patched = await api('PATCH', `/api/automations/${created.id}`, {
      task: `${token} 修改后的任务描述`,
      timeOfDay: '08:30',
    });
    expect(patched.status, patched.body.error?.message).toBe(200);
    expect(patched.body.data.task).toContain('修改后的任务描述');
    expect(patched.body.data.timeOfDay).toBe('08:30');
    expect(patched.body.data.nextRunAt).not.toBe(created.nextRunAt);

    const disabled = await api('PATCH', `/api/automations/${created.id}`, { enabled: false });
    expect(disabled.body.data.enabled).toBe(false);
    expect(disabled.body.data.nextRunAt).toBeNull();

    const reenabled = await api('PATCH', `/api/automations/${created.id}`, { enabled: true });
    expect(reenabled.body.data.enabled).toBe(true);
    expect(reenabled.body.data.nextRunAt).toBeTruthy();

    const missing = await api('PATCH', '/api/automations/nonexistent-id', { name: 'x' });
    expect(missing.status).toBe(404);
    expect(missing.body.error?.code).toBe('automation_not_found');
  });

  it('runs a new-chat automation for real: project, message, agent run and succeeded history', async () => {
    const automation = await createAutomation({
      name: `Run Now QA ${token}`,
      task: `${token} 请创建一个客户跟进 CRM，包含联系人、商机和状态看板`,
      runScope: 'new_chat',
      repeatUnit: 'daily',
      timeOfDay: '09:00',
    });

    const runNow = await api<AutomationRunRow>('POST', `/api/automations/${automation.id}/run-now`);
    expect(runNow.status, runNow.body.error?.message).toBe(202);
    expect(runNow.body.data?.status).toBe('running');
    expect(runNow.body.data?.trigger).toBe('manual');

    const finished = await waitForAutomationRun(automation.id, runNow.body.data!.id);
    expect(finished.status, finished.error ?? finished.detail ?? 'automation run failed').toBe('succeeded');
    expect(finished.projectId).toBeTruthy();
    expect(finished.agentRunId).toBeTruthy();
    expect(finished.messageId).toBeTruthy();
    expect(finished.detail).toContain('Agent Run');

    const agentRun = await waitForAgentRun(finished.agentRunId!);
    expect(agentRun.status, agentRun.error).toBe('succeeded');

    const project = await api('GET', `/api/projects/${finished.projectId}`);
    expect(project.status).toBe(200);
    expect(project.body.data.workspaceId).toBe('local');

    const refreshed = await api('GET', `/api/automations/${automation.id}`);
    expect(refreshed.body.data.lastStatus).toBe('succeeded');
    expect(refreshed.body.data.lastRunAt).toBeTruthy();
  }, 120_000);

  it('runs an existing-chat automation into the selected real project', async () => {
    const project = await api('POST', '/api/projects', {
      prompt: `${token} existing automation target: simple booking page`,
      templateId: 'cafe',
    });
    expect(project.status, project.body.error?.message).toBe(201);
    const projectId = project.body.data.project.id;
    const initialRun = await waitForAgentRun(project.body.data.run.id);
    expect(initialRun.status, initialRun.error).toBe('succeeded');

    const automation = await createAutomation({
      name: `Existing Chat QA ${token}`,
      task: `${token} 在现有应用里增加一个周末特惠横幅区块`,
      runScope: 'existing_chat',
      projectId,
    });

    const runNow = await api<AutomationRunRow>('POST', `/api/automations/${automation.id}/run-now`);
    expect(runNow.status).toBe(202);
    const finished = await waitForAutomationRun(automation.id, runNow.body.data!.id);
    expect(finished.status, finished.error ?? 'existing-chat run failed').toBe('succeeded');
    expect(finished.projectId).toBe(projectId);
    // The initial run has terminated, so the task starts a fresh edit Agent Run.
    expect(finished.agentRunId).toBeTruthy();
    const editRun = await waitForAgentRun(finished.agentRunId!);
    expect(editRun.status, editRun.error).toBe('succeeded');
  }, 120_000);

  it('scheduler tick claims due rows, advances nextRunAt and executes on schedule trigger', async () => {
    const due = await prisma.automation.create({
      data: {
        name: `Due QA ${token}`,
        task: `${token} scheduled tick CRM with contacts and deals`,
        enabled: true,
        runScope: 'new_chat',
        frequency: 'custom',
        repeatUnit: 'daily',
        intervalValue: 1,
        timeOfDay: '09:00',
        timezone: 'Asia/Shanghai',
        notifyLevel: 'important',
        nextRunAt: new Date(Date.now() - 60_000),
      },
    });
    automationIds.push(due.id);

    const tick = await runDueAutomations(new Date());
    expect(tick.claimed).toContain(due.id);

    const claimed = await prisma.automation.findUniqueOrThrow({ where: { id: due.id } });
    expect(claimed.nextRunAt).toBeTruthy();
    expect(claimed.nextRunAt!.getTime()).toBeGreaterThan(Date.now());

    const secondTick = await runDueAutomations(new Date());
    expect(secondTick.claimed).not.toContain(due.id);

    const runs = await api<AutomationRunRow[]>('GET', `/api/automations/${due.id}/runs`);
    const scheduledRun = runs.body.data?.find((run) => run.trigger === 'schedule');
    expect(scheduledRun).toBeTruthy();
    const finished = await waitForAutomationRun(due.id, scheduledRun!.id);
    expect(finished.status, finished.error ?? 'scheduled execution failed').toBe('succeeded');
    expect(finished.trigger).toBe('schedule');
  }, 120_000);

  it('deletes an automation and cascades its run history', async () => {
    const automation = await createAutomation({
      name: `Delete QA ${token}`,
      task: `${token} disposable automation`,
    });
    const runNow = await api('POST', `/api/automations/${automation.id}/run-now`);
    expect(runNow.status).toBe(202);
    await waitForAutomationRun(automation.id, runNow.body.data.id).catch(() => undefined);

    const deleted = await api('DELETE', `/api/automations/${automation.id}`);
    expect(deleted.status).toBe(200);
    expect(deleted.body.data.deleted).toBe(true);

    const getAfterDelete = await api('GET', `/api/automations/${automation.id}`);
    expect(getAfterDelete.status).toBe(404);
    expect(await prisma.automationRun.count({ where: { automationId: automation.id } })).toBe(0);
  }, 120_000);
});
