import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { AppSpec } from '@atomkit/shared';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/db.js';
import { env } from '../src/env.js';
import { aiQuota } from '../src/services/ai-quota-service.js';

type Envelope<T = unknown> = { success: boolean; data?: T; error?: { code: string; message: string; details?: unknown } };

function buildSpec(overrides: Partial<AppSpec> = {}): AppSpec {
  return {
    schemaVersion: '1.0',
    name: 'AI Route Spec',
    description: 'integration spec',
    theme: { mode: 'light', primaryColor: '#4f46e5', radius: 12 },
    navigation: { brand: 'AI Route', items: [] },
    pages: [{ id: 'home', title: '首页', slug: 'home', blocks: [{ id: 'hero', type: 'hero' }] }],
    entities: [
      {
        name: 'Note',
        label: '笔记',
        fields: [
          { name: 'title', label: '标题', type: 'text' },
          { name: 'content', label: '正文内容', type: 'textarea' },
          { name: 'category', label: '分类', type: 'select', options: ['工作', '生活', '灵感'] },
        ],
      },
    ],
    ...overrides,
  };
}

describe('Runtime AI routes', () => {
  let app: FastifyInstance;
  const projectIds: string[] = [];
  const slugs: string[] = [];
  const originalLimits = {
    project: env.aiProjectDailyRequests,
    site: env.aiPublicSiteDailyRequests,
    ip: env.aiPublicIpHourlyRequests,
  };

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  beforeEach(() => {
    aiQuota.resetForTests();
  });

  afterEach(() => {
    env.aiProjectDailyRequests = originalLimits.project;
    env.aiPublicSiteDailyRequests = originalLimits.site;
    env.aiPublicIpHourlyRequests = originalLimits.ip;
    aiQuota.resetForTests();
  });

  afterAll(async () => {
    for (const id of projectIds) {
      await prisma.project.delete({ where: { id } }).catch(() => undefined);
    }
    await app.close();
    await prisma.$disconnect();
  });

  async function createProject(spec: AppSpec): Promise<string> {
    const project = await prisma.project.create({
      data: {
        workspaceId: 'local',
        name: spec.name,
        prompt: 'ai route test',
        teamMode: false,
        inputMode: 'build',
        workingSpecJson: JSON.stringify(spec),
      },
    });
    projectIds.push(project.id);
    return project.id;
  }

  async function publishProject(projectId: string, spec: AppSpec): Promise<string> {
    const slug = `ai-test-${Math.random().toString(36).slice(2, 10)}`;
    const version = await prisma.appVersion.create({
      data: {
        projectId,
        versionNumber: 1,
        label: 'v1',
        title: 'v1',
        source: 'initial',
        changeSummaryJson: '{}',
        specJson: JSON.stringify(spec),
      },
    });
    await prisma.publishedSite.create({
      data: { projectId, versionId: version.id, slug, title: spec.name, isPublished: true, showInDiscover: false },
    });
    slugs.push(slug);
    return slug;
  }

  async function call<T = unknown>(method: string, url: string, body?: unknown): Promise<{ status: number; body: Envelope<T> }> {
    const response = await app.inject({
      method,
      url,
      payload: body as never,
      headers: body ? { 'content-type': 'application/json' } : undefined,
    });
    return { status: response.statusCode, body: response.json() as Envelope<T> };
  }

  it('exposes derived actions on project AI status in local test mode', async () => {
    const projectId = await createProject(buildSpec());
    const res = await call('GET', `/api/projects/${projectId}/ai/status`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ enabled: true, assistant: true, engine: 'local' });
    const actions = (res.body.data as { actions: Array<{ id: string }> }).actions;
    expect(actions.map((action) => action.id)).toContain('Note.classify.content.category');
  });

  it('runs summarize, classify and assistant through the project endpoint', async () => {
    const projectId = await createProject(buildSpec());

    const summarize = await call('POST', `/api/projects/${projectId}/ai/actions`, {
      action: 'summarize',
      entity: 'Note',
      sourceField: 'content',
      text: '今天完成了季度汇报。下午和团队开了周会。晚上整理会议纪要。',
    });
    expect(summarize.status, JSON.stringify(summarize.body.error)).toBe(200);
    expect(summarize.body.data).toMatchObject({ engine: 'local' });
    expect(String((summarize.body.data as { text: string }).text).length).toBeGreaterThan(5);

    const classify = await call('POST', `/api/projects/${projectId}/ai/actions`, {
      action: 'classify',
      entity: 'Note',
      sourceField: 'content',
      targetField: 'category',
      text: '完成工作任务和客户沟通',
    });
    expect(classify.status).toBe(200);
    expect((classify.body.data as { value: string }).value).toBe('工作');

    const assistant = await call('POST', `/api/projects/${projectId}/ai/actions`, {
      action: 'assistant',
      question: '有多少条记录？',
      records: [{ title: '周报' }, { title: '会议纪要' }],
    });
    expect(assistant.status).toBe(200);
    expect(String((assistant.body.data as { text: string }).text)).toContain('2 条记录');
  });

  it('rejects actions that were not derived from the spec and empty assistant questions', async () => {
    const projectId = await createProject(buildSpec());

    const bogus = await call('POST', `/api/projects/${projectId}/ai/actions`, {
      action: 'classify',
      entity: 'Note',
      sourceField: 'title',
      targetField: 'category',
      text: 'x',
    });
    expect(bogus.status).toBe(400);
    expect(bogus.body.error?.code).toBe('ai_action_not_allowed');

    const noQuestion = await call('POST', `/api/projects/${projectId}/ai/actions`, { action: 'assistant', question: '  ' });
    expect(noQuestion.status).toBe(400);
    expect(noQuestion.body.error?.code).toBe('ai_question_required');

    const missingProject = await call('POST', '/api/projects/does-not-exist/ai/actions', { action: 'assistant', question: 'hi' });
    expect(missingProject.status).toBe(404);
  });

  it('returns 403 ai_disabled for specs that turned AI off', async () => {
    const projectId = await createProject(buildSpec({ ai: { enabled: false } }));
    const res = await call('POST', `/api/projects/${projectId}/ai/actions`, {
      action: 'summarize',
      entity: 'Note',
      sourceField: 'content',
      text: '一些内容。',
    });
    expect(res.status).toBe(403);
    expect(res.body.error?.code).toBe('ai_disabled');
  });

  it('enforces per-project daily request quotas with 429 and Retry-After', async () => {
    env.aiProjectDailyRequests = 2;
    const projectId = await createProject(buildSpec());
    const url = `/api/projects/${projectId}/ai/actions`;
    const body = { action: 'assistant', question: 'hi' };

    expect((await call('POST', url, body)).status).toBe(200);
    expect((await call('POST', url, body)).status).toBe(200);
    const blocked = await call('POST', url, body);
    expect(blocked.status).toBe(429);
    expect(blocked.body.error?.code).toBe('ai_quota_exceeded');
    expect(blocked.body.error?.details).toMatchObject({ scope: 'project' });
  });

  it('serves published-site AI actions and enforces per-IP hourly quota', async () => {
    const projectId = await createProject(buildSpec());
    const slug = await publishProject(projectId, buildSpec());

    const missing = await call('POST', '/api/public/sites/no-such-slug/ai/actions', { action: 'assistant', question: 'hi' });
    expect(missing.status).toBe(404);

    const okRes = await call('POST', `/api/public/sites/${slug}/ai/actions`, {
      action: 'classify',
      entity: 'Note',
      sourceField: 'content',
      targetField: 'category',
      text: '生活日常：做饭散步',
      apiKey: 'ark-should-be-ignored',
      baseUrl: 'https://evil.example.test',
    });
    expect(okRes.status, JSON.stringify(okRes.body.error)).toBe(200);
    expect((okRes.body.data as { engine: string; value: string }).engine).toBe('local');
    expect((okRes.body.data as { value: string }).value).toBe('生活');

    env.aiPublicIpHourlyRequests = 1;
    aiQuota.resetForTests();
    const allowed = await call('POST', `/api/public/sites/${slug}/ai/actions`, { action: 'assistant', question: 'first' });
    expect(allowed.status).toBe(200);
    const blocked = await call('POST', `/api/public/sites/${slug}/ai/actions`, { action: 'assistant', question: 'again' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error?.details).toMatchObject({ scope: 'public-ip' });
  });

  it('rejects malformed bodies through Zod validation', async () => {
    const projectId = await createProject(buildSpec());
    const res = await call('POST', `/api/projects/${projectId}/ai/actions`, { action: 'delete-everything' });
    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe('validation_error');
  });
});
