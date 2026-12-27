import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/db.js';
import { env } from '../src/env.js';

type ApiEnvelope<T = any> = { success: boolean; data?: T; error?: { code: string; message: string } };

const originalEnv = { ...env };

function notesSpec(name = '读书笔记'): Record<string, unknown> {
  return {
    schemaVersion: '1.0',
    name,
    description: '记录书籍、摘录与阅读状态的读书笔记应用。',
    theme: { mode: 'light', primaryColor: '#2563eb', radius: 16 },
    navigation: {
      brand: name,
      items: [
        { label: '首页', pageId: 'page_home' },
        { label: '书架', pageId: 'page_books' },
      ],
    },
    pages: [
      {
        id: 'page_home',
        title: '首页',
        slug: 'home',
        blocks: [
          { id: 'hero_home', type: 'hero', title: `${name} · 我的书架`, subtitle: '记录每本书的收获。' },
          { id: 'stats_home', type: 'stats', items: [{ label: '书籍', value: '{{Book.count}}' }] },
        ],
      },
      {
        id: 'page_books',
        title: '书架',
        slug: 'books',
        blocks: [
          { id: 'form_book', type: 'recordForm', entityName: 'Book', title: '新增书籍' },
          { id: 'table_book', type: 'entityTable', entityName: 'Book', title: '书籍列表' },
        ],
      },
    ],
    entities: [
      {
        name: 'Book',
        label: '书籍',
        fields: [
          { name: 'title', label: '书名', type: 'text', required: true },
          { name: 'status', label: '状态', type: 'select', required: true, options: ['想读', '在读', '已读'] },
          { name: 'notes', label: '读书笔记', type: 'textarea' },
        ],
      },
    ],
  };
}

function chatResponse(content: string): Response {
  return new Response(JSON.stringify({
    choices: [{ message: { content }, finish_reason: 'stop' }],
    model: 'stub-model',
    usage: { prompt_tokens: 10, completion_tokens: 12, total_tokens: 22 },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

describe('model-driven AppSpec generation flow', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  beforeEach(() => {
    Object.assign(env, originalEnv);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Object.assign(env, originalEnv);
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function api<T = any>(method: string, url: string, body?: unknown, headers?: Record<string, string>): Promise<{ status: number; body: ApiEnvelope<T> }> {
    const response = await app.inject({
      method,
      url,
      payload: body as never,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(headers ?? {}),
      },
    });
    return { status: response.statusCode, body: response.json() as ApiEnvelope<T> };
  }

  async function waitForRun(runId: string, timeoutMs = 20_000): Promise<any> {
    const started = Date.now();
    let last: any;
    while (Date.now() - started < timeoutMs) {
      const response = await api('GET', `/api/runs/${runId}`);
      last = response.body.data;
      if (last && ['succeeded', 'failed', 'stopped'].includes(last.status)) return last;
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    throw new Error(`Run ${runId} did not finish: ${JSON.stringify(last)}`);
  }

  function enableStubProvider(): void {
    env.multiAgentMode = 'real';
    env.modelProvider = 'ark-agent-plan';
    env.arkApiKey = 'ark-stub-test-secret-value';
    env.arkBaseUrl = 'https://ark.example.test/api/plan/v3';
    env.arkModel = 'ark-stub-model';
  }

  it('replaces the deterministic baseline with a model-generated AppSpec on an initial run', async () => {
    enableStubProvider();
    let specCalls = 0;
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { messages?: Array<{ content?: string }> };
      const system = body.messages?.[0]?.content ?? '';
      if (system.includes('APP_SPEC_JSON_CONTRACT') && system.includes('AppSpec architect')) {
        specCalls += 1;
        return chatResponse(JSON.stringify(notesSpec()));
      }
      return chatResponse('模型协商发言：基于读书笔记需求，建议先覆盖首页统计和书架表单表格。');
    });
    vi.stubGlobal('fetch', fetchMock);
    const created = await api('POST', '/api/projects', {
      prompt: '做一个读书笔记应用，记录书名、阅读状态和阅读笔记。',
    });
    expect(created.status, JSON.stringify(created.body.error)).toBe(201);
    const projectId = created.body.data.project.id as string;
    const run = await waitForRun(created.body.data.run.id);
    expect(run.status, run.error).toBe('succeeded');
    expect(run.orchestrationMode).toBe('multi-agent-real');
    expect(run.totalTokens).toBeGreaterThan(0);
    const working = await api('GET', `/api/projects/${projectId}/working-spec`);
    expect(working.body.data.spec.name).toBe('读书笔记');
    expect(working.body.data.spec.entities.map((entity: any) => entity.name)).toContain('Book');

    const project = await api('GET', `/api/projects/${projectId}`);
    expect(project.body.data.name).toBe('读书笔记');
    const [events, proposals] = await Promise.all([
      api('GET', `/api/runs/${run.id}/events`, undefined, { accept: 'application/json' }),
      api('GET', `/api/runs/${run.id}/proposals`),
    ]);
    const eventList = events.body.data as Array<{ type: string; payload?: Record<string, unknown> }>;
    const generated = eventList.find((event) => event.type === 'spec.generated');
    expect(generated?.payload).toMatchObject({ mode: 'initial', source: 'model', model: 'stub-model' });
    const appSpecProposal = (proposals.body.data as Array<{ kind?: string; payload?: Record<string, unknown> }>)
      .find((proposal) => proposal.kind === 'app-spec');
    expect(appSpecProposal?.payload).toMatchObject({ specSource: 'model', specModel: 'stub-model' });

    // Stale seed records for the replaced baseline entity are cleaned up.
    const staleLeadRecords = await prisma.entityRecord.count({ where: { projectId, entityName: 'Lead' } });
    expect(staleLeadRecords).toBe(0);
    expect(specCalls).toBe(1);
  });

  it('applies a model-generated AppSpec patch on a chat edit run', async () => {
    enableStubProvider();
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { messages?: Array<{ content?: string }> };
      const system = body.messages?.[0]?.content ?? '';
      const user = body.messages?.[1]?.content ?? '{}';
      if (system.includes('AppSpec patch architect')) {
        const payload = JSON.parse(user) as { currentSpec: Record<string, unknown> };
        const next = structuredClone(payload.currentSpec) as Record<string, any>;
        next.name = '我的书架';
        next.navigation.brand = '我的书架';
        return chatResponse(JSON.stringify({
          changed: true,
          reply: '已将应用改名为我的书架。',
          operations: ['Rename application to 我的书架'],
          spec: next,
        }));
      }
      if (system.includes('AppSpec architect')) {
        return chatResponse(JSON.stringify(notesSpec()));
      }
      return chatResponse('模型协商发言：按需求完成本次修改并准备校验。');
    });
    vi.stubGlobal('fetch', fetchMock);

    const created = await api('POST', '/api/projects', {
      prompt: '做一个读书笔记应用，记录书名、阅读状态和阅读笔记。',
    });
    expect(created.status, JSON.stringify(created.body.error)).toBe(201);
    const projectId = created.body.data.project.id as string;
    const initialRun = await waitForRun(created.body.data.run.id);
    expect(initialRun.status, initialRun.error).toBe('succeeded');

    const message = await api('POST', `/api/projects/${projectId}/messages`, { content: '把应用改名为我的书架' });
    expect(message.status, JSON.stringify(message.body.error)).toBe(201);
    expect(message.body.data.run?.id).toBeTruthy();
    const editRun = await waitForRun(message.body.data.run.id);
    expect(editRun.status, editRun.error).toBe('succeeded');

    const working = await api('GET', `/api/projects/${projectId}/working-spec`);
    expect(working.body.data.spec.name).toBe('我的书架');

    const versions = await api('GET', `/api/projects/${projectId}/versions`);
    expect(versions.body.data).toHaveLength(2);

    const events = await api('GET', `/api/runs/${editRun.id}/events`, undefined, { accept: 'application/json' });
    const generated = (events.body.data as Array<{ type: string; payload?: Record<string, unknown> }>)
      .find((event) => event.type === 'spec.generated');
    expect(generated?.payload).toMatchObject({ mode: 'edit', source: 'model' });
  });

  it('records a deterministic fallback event when the model AppSpec is invalid', async () => {
    enableStubProvider();
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { messages?: Array<{ content?: string }> };
      const system = body.messages?.[0]?.content ?? '';
      if (system.includes('APP_SPEC_JSON_CONTRACT')) {
        return chatResponse('not a valid json spec at all');
      }
      return chatResponse('模型协商发言：回退到确定性模板继续完成应用生成。');
    });
    vi.stubGlobal('fetch', fetchMock);

    const created = await api('POST', '/api/projects', {
      prompt: 'Build a customer follow-up CRM with contacts, deals and statuses.',
    });
    expect(created.status, JSON.stringify(created.body.error)).toBe(201);
    const projectId = created.body.data.project.id as string;
    const run = await waitForRun(created.body.data.run.id);
    expect(run.status, run.error).toBe('succeeded');

    const working = await api('GET', `/api/projects/${projectId}/working-spec`);
    expect(working.body.data.spec.name).toBe('Acme 客户 CRM');
    expect(working.body.data.spec.entities.map((entity: any) => entity.name)).toContain('Contact');

    const events = await api('GET', `/api/runs/${run.id}/events`, undefined, { accept: 'application/json' });
    const fallback = (events.body.data as Array<{ type: string; payload?: Record<string, unknown> }>)
      .find((event) => event.type === 'spec.generation.fallback');
    expect(fallback?.payload).toMatchObject({ mode: 'initial', source: 'deterministic' });
    expect(String(fallback?.payload?.reason)).toContain('not valid JSON');
    expect(String(fallback?.payload?.reason)).not.toContain(env.arkApiKey);
  });
});
