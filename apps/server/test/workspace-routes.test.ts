import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/db.js';

const token = `wstest${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

type Envelope<T = any> = { success: boolean; data?: T; error?: { code: string; message: string } };

describe('Workspaces API + project binding', () => {
  let app: FastifyInstance;
  let workspaceId = '';
  const projectIds: string[] = [];

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    if (projectIds.length) {
      await prisma.project.deleteMany({ where: { id: { in: projectIds } } }).catch(() => undefined);
    }
    await prisma.workspace.deleteMany({ where: { name: { contains: token } } }).catch(() => undefined);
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

  async function waitForRun(runId: string, timeoutMs = 60_000): Promise<any> {
    const started = Date.now();
    let last: any;
    while (Date.now() - started < timeoutMs) {
      const response = await api('GET', `/api/runs/${runId}`);
      last = response.body.data;
      if (last && ['succeeded', 'failed', 'stopped'].includes(last.status)) return last;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`Run ${runId} did not finish: ${JSON.stringify(last)}`);
  }

  it('seeds the protected default local workspace', async () => {
    const list = await api('GET', '/api/workspaces');
    expect(list.status).toBe(200);
    const local = list.body.data.find((workspace: any) => workspace.id === 'local');
    expect(local).toBeTruthy();
    expect(local.isDefault).toBe(true);
    expect(local.agentMode).toBe('system');
    expect(Array.isArray(local.enabledAgents)).toBe(true);

    const forbidden = await api('DELETE', '/api/workspaces/local');
    expect(forbidden.status).toBe(400);
    expect(forbidden.body.error?.code).toBe('default_workspace_protected');
  });

  it('creates, reads and updates a workspace with model + agent bindings', async () => {
    const created = await api('POST', '/api/workspaces', {
      name: `QA Workspace ${token}`,
      description: 'Integration test workspace',
      agentMode: 'solo',
      model: 'qa-test-model',
      enabledAgents: ['mike'],
    });
    expect(created.status, created.body.error?.message).toBe(201);
    workspaceId = created.body.data.id;
    expect(workspaceId).not.toBe('local');
    expect(created.body.data.avatarColor).toBeTruthy();
    expect(created.body.data.model).toBe('qa-test-model');
    expect(created.body.data.enabledAgents).toEqual(['mike']);

    const fetched = await api('GET', `/api/workspaces/${workspaceId}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.data.name).toContain(token);

    const patched = await api('PATCH', `/api/workspaces/${workspaceId}`, {
      agentMode: 'team',
      model: null,
      enabledAgents: ['mike', 'emma', 'bob', 'alex'],
    });
    expect(patched.status, patched.body.error?.message).toBe(200);
    expect(patched.body.data.agentMode).toBe('team');
    expect(patched.body.data.model).toBeNull();
    expect(patched.body.data.enabledAgents).toHaveLength(4);

    const invalid = await api('POST', '/api/workspaces', { name: '' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error?.code).toBe('validation_error');
  });

  it('binds new projects to the workspace agent mode and filters by workspaceId', async () => {
    // Workspace is currently in team mode.
    const teamProject = await api('POST', '/api/projects', {
      prompt: `${token} team workspace CRM with contacts`,
      workspaceId,
      teamMode: false, // workspace binding must win over the request default
    });
    expect(teamProject.status, teamProject.body.error?.message).toBe(201);
    expect(teamProject.body.data.workspaceId).toBe(workspaceId);
    expect(teamProject.body.data.project.workspaceId).toBe(workspaceId);
    expect(teamProject.body.data.project.teamMode).toBe(true);
    projectIds.push(teamProject.body.data.project.id);
    const teamRun = await waitForRun(teamProject.body.data.run.id);
    expect(teamRun.status, teamRun.error).toBe('succeeded');

    // Switch the same workspace to solo and create another project.
    const switched = await api('PATCH', `/api/workspaces/${workspaceId}`, { agentMode: 'solo' });
    expect(switched.body.data.agentMode).toBe('solo');

    const soloProject = await api('POST', '/api/projects', {
      prompt: `${token} solo workspace landing page`,
      workspaceId,
    });
    expect(soloProject.status, soloProject.body.error?.message).toBe(201);
    expect(soloProject.body.data.project.teamMode).toBe(false);
    projectIds.push(soloProject.body.data.project.id);
    const soloRun = await waitForRun(soloProject.body.data.run.id);
    expect(soloRun.status, soloRun.error).toBe('succeeded');

    const filtered = await api('GET', `/api/projects?workspaceId=${encodeURIComponent(workspaceId)}&pageSize=100`);
    expect(filtered.status).toBe(200);
    const ids = filtered.body.data.map((project: any) => project.id);
    expect(ids).toContain(teamProject.body.data.project.id);
    expect(ids).toContain(soloProject.body.data.project.id);
    expect(filtered.body.data.every((project: any) => project.workspaceId === workspaceId)).toBe(true);
  }, 120_000);

  it('rejects project creation for an unknown workspace', async () => {
    const response = await api('POST', '/api/projects', {
      prompt: `${token} phantom workspace project`,
      workspaceId: 'ws_does_not_exist_000',
    });
    expect(response.status).toBe(400);
    expect(response.body.error?.code).toBe('workspace_not_found');
  });

  it('falls back to the default workspace for projects without workspaceId', async () => {
    const response = await api('POST', '/api/projects', {
      prompt: `${token} default workspace cafe page`,
      templateId: 'cafe',
    });
    expect(response.status, response.body.error?.message).toBe(201);
    expect(response.body.data.workspaceId).toBe('local');
    expect(response.body.data.project.workspaceId).toBe('local');
    projectIds.push(response.body.data.project.id);
    const run = await waitForRun(response.body.data.run.id);
    expect(run.status, run.error).toBe('succeeded');
  }, 120_000);

  it('deletes a non-default workspace while keeping its projects listable', async () => {
    const deleted = await api('DELETE', `/api/workspaces/${workspaceId}`);
    expect(deleted.status).toBe(200);
    expect(deleted.body.data.deleted).toBe(true);

    const list = await api('GET', '/api/workspaces');
    expect(list.body.data.map((workspace: any) => workspace.id)).not.toContain(workspaceId);

    const projects = await api('GET', `/api/projects?workspaceId=${encodeURIComponent(workspaceId)}`);
    expect(projects.status).toBe(200);
    expect(projects.body.data.map((project: any) => project.id)).toContain(projectIds[0]);
  });
});
