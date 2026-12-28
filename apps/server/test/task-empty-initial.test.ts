import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/db.js';

type ApiEnvelope<T = unknown> = { success: boolean; data?: T; error?: { code: string; message: string } };

describe('new task projects start empty and keep user data', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function api<T = unknown>(method: string, url: string, body?: unknown): Promise<{ status: number; body: ApiEnvelope<T> }> {
    const response = await app.inject({
      method,
      url,
      payload: body as never,
      headers: body ? { 'content-type': 'application/json' } : undefined,
    });
    return { status: response.statusCode, body: response.json() as ApiEnvelope<T> };
  }

  async function waitForRun(runId: string, timeoutMs = 20_000): Promise<Record<string, unknown>> {
    const started = Date.now();
    let last: Record<string, unknown> | undefined;
    while (Date.now() - started < timeoutMs) {
      const response = await api<Record<string, unknown>>('GET', `/api/runs/${runId}`);
      last = response.body.data;
      if (last && ['succeeded', 'failed', 'stopped'].includes(String(last.status))) return last;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    throw new Error(`Run ${runId} did not finish: ${JSON.stringify(last)}`);
  }

  it('creates no sample tasks, then persists a user task marked as completed', async () => {
    const created = await api<{
      project: { id: string };
      run: { id: string };
      seedCount: number;
    }>('POST', '/api/projects', {
      prompt: '做一个最简单的待办清单，初始为空，支持新增、完成、删除和刷新后保留数据。',
      name: '空初始待办',
    });
    expect(created.status, JSON.stringify(created.body.error)).toBe(201);
    expect(created.body.data?.seedCount).toBe(0);
    const projectId = created.body.data!.project.id;
    const run = await waitForRun(created.body.data!.run.id);
    expect(run.status, String(run.error ?? '')).toBe('succeeded');

    const specResponse = await api<{ spec: { entities: Array<{ name: string }> } }>('GET', `/api/projects/${projectId}/working-spec`);
    const entityName = specResponse.body.data?.spec.entities[0]?.name ?? 'Task';

    const initial = await api<unknown[]>('GET', `/api/projects/${projectId}/data/${entityName}`);
    expect(initial.status).toBe(200);
    expect(initial.body.data).toEqual([]);

    const createdRecord = await api<{ id: string; title: string; status: string }>('POST', `/api/projects/${projectId}/data/${entityName}`, {
      title: 'Verification task',
      status: '待办',
      priority: '中',
    });
    expect(createdRecord.status).toBe(201);
    const recordId = createdRecord.body.data!.id;
    expect(recordId).toBeTruthy();

    const completed = await api<{ id: string; status: string }>('PATCH', `/api/projects/${projectId}/data/${entityName}/${recordId}`, {
      status: '已完成',
    });
    expect(completed.status).toBe(200);
    expect(completed.body.data?.status).toBe('已完成');

    // A fresh fetch after "refresh" must still return the user-created task.
    const afterRefresh = await api<Array<{ id: string; title: string; status: string }>>('GET', `/api/projects/${projectId}/data/${entityName}`);
    expect(afterRefresh.status).toBe(200);
    expect(afterRefresh.body.data).toHaveLength(1);
    expect(afterRefresh.body.data?.[0]).toMatchObject({ id: recordId, title: 'Verification task', status: '已完成' });
  });

  it('starts every built-in template project with empty entity tables', async () => {
    for (const templateId of ['crm', 'cafe', 'tasks', 'feedback', 'landing']) {
      const created = await api<{
        project: { id: string };
        run: { id: string };
        seedCount: number;
      }>('POST', '/api/projects', {
        prompt: `Create a template demo for ${templateId}.`,
        name: `Empty ${templateId}`,
        templateId,
        teamMode: false,
      });
      expect(created.status, JSON.stringify(created.body.error)).toBe(201);
      expect(created.body.data?.seedCount).toBe(0);
      const projectId = created.body.data!.project.id;
      const run = await waitForRun(created.body.data!.run.id);
      expect(run.status, String(run.error ?? '')).toBe('succeeded');

      const specResponse = await api<{ spec: { entities: Array<{ name: string }> } }>('GET', `/api/projects/${projectId}/working-spec`);
      const entities = specResponse.body.data?.spec.entities ?? [];
      for (const entity of entities) {
        const records = await api<unknown[]>('GET', `/api/projects/${projectId}/data/${entity.name}`);
        expect(records.status, `${templateId}.${entity.name}`).toBe(200);
        expect(records.body.data, `${templateId}.${entity.name}`).toEqual([]);
      }
    }
  });
});
