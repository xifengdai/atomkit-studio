import { rm } from 'node:fs/promises';
import path from 'node:path';
import { validateAppSpec } from '@atomkit/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/db.js';
import { env } from '../src/env.js';

type ApiEnvelope<T = any> = { success: boolean; data?: T; error?: { code: string; message: string } };

const originalEnv = { ...env };
const PROMPT_2048 = '请使用 React 生成一个可直接运行的 2048 小游戏，支持方向键移动、相同数字合并、分数统计和重新开始，并提供可交互的预览。';

function chatResponse(content: string): Response {
  return new Response(JSON.stringify({
    choices: [{ message: { content }, finish_reason: 'stop' }],
    model: 'stub-model',
    usage: { prompt_tokens: 10, completion_tokens: 12, total_tokens: 22 },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

describe('generated React/HTML code artifacts and npm build sandbox', () => {
  let app: FastifyInstance;
  const projectIds: string[] = [];
  const buildIds = new Set<string>();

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
    for (const buildId of buildIds) {
      await rm(path.join(env.codeSandboxRoot, buildId), { recursive: true, force: true }).catch(() => undefined);
    }
    for (const projectId of projectIds) {
      await prisma.project.delete({ where: { id: projectId } }).catch(() => undefined);
    }
    await app.close();
    await prisma.$disconnect();
  });

  async function api<T = any>(method: string, url: string, body?: unknown, headers?: Record<string, string>): Promise<{ status: number; body: ApiEnvelope<T>; raw?: string; headers?: Record<string, unknown> }> {
    const response = await app.inject({
      method,
      url,
      payload: body as never,
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(headers ?? {}) },
    });
    const contentType = response.headers['content-type'] ?? '';
    return {
      status: response.statusCode,
      body: contentType.includes('application/json') ? response.json() as ApiEnvelope<T> : { success: response.statusCode < 400 } as ApiEnvelope<T>,
      raw: response.body,
      headers: response.headers as Record<string, unknown>,
    };
  }

  async function waitForRun(runId: string, timeoutMs = 25_000): Promise<any> {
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

  it('builds the deterministic React 2048 app, previews it with CSP, publishes it and remixes it', async () => {
    const created = await api('POST', '/api/projects', { prompt: PROMPT_2048, teamMode: false });
    expect(created.status, JSON.stringify(created.body.error)).toBe(201);
    const projectId = created.body.data.project.id as string;
    projectIds.push(projectId);
    const run = await waitForRun(created.body.data.run.id);
    expect(run.status, run.error).toBe('succeeded');

    const runEvents = await prisma.agentEvent.findMany({ where: { runId: run.id }, orderBy: { sequence: 'asc' } });
    const previewVerified = runEvents.find((event) => event.type === 'preview.verified');
    expect(previewVerified).toBeTruthy();
    expect(previewVerified?.message).toContain('验证结论');
    const runAgentMessages = await prisma.agentMessage.findMany({ where: { runId: run.id }, orderBy: { sequence: 'asc' } });
    expect(runAgentMessages.some((message) => message.content.includes('验证结论：本次需求已处理并通过服务端预览检查'))).toBe(true);
    const initialTranscript = await api('GET', `/api/projects/${projectId}/messages`);
    const initialSummary = (initialTranscript.body.data as Array<{ id: string; content: string }>)
      .find((message) => message.id === `run-summary:${run.id}`);
    expect(initialSummary?.content).toContain('验证结论：本次需求已处理并通过服务端预览检查');

    const versions = await api('GET', `/api/projects/${projectId}/versions`);
    expect(versions.body.data).toHaveLength(1);
    expect(versions.body.data[0]).toMatchObject({ artifactKind: 'code', codeBuildStatus: 'built' });
    const buildId = (await prisma.appVersion.findUniqueOrThrow({ where: { id: versions.body.data[0].id } })).codeBuildId;
    if (buildId) buildIds.add(buildId);

    const artifact = await api('GET', `/api/projects/${projectId}/artifact`);
    expect(artifact.status).toBe(200);
    expect(artifact.body.data).toMatchObject({ artifactKind: 'code' });
    expect(artifact.body.data.code.files).toContain('index.html');
    expect(artifact.body.data.code.files).toContain('src/App.tsx');

    // Studio Code tab reads real generated source files, not AppSpec virtual artifacts.
    const files = await api('GET', `/api/projects/${projectId}/files`);
    expect(files.status).toBe(200);
    expect((files.body.data as Array<{ path: string }>).map((file) => file.path)).toEqual([
      'index.html',
      'src/App.tsx',
      'src/main.tsx',
      'src/styles.css',
    ]);
    const source = await api('GET', `/api/projects/${projectId}/files/content?path=src%2FApp.tsx`);
    expect(source.status).toBe(200);
    expect(source.body.data).toMatchObject({ path: 'src/App.tsx', language: 'typescript' });
    expect(source.body.data.content).toContain('重新开始');
    const exported = await api('GET', `/api/projects/${projectId}/export?format=json`);
    expect(exported.status).toBe(200);
    expect(exported.body.data).toMatchObject({ artifactKind: 'code' });
    expect(exported.body.data.files['src/App.tsx']).toContain('重新开始');
    expect(artifact.body.data.code.previewUrl).toContain(`/api/projects/${projectId}/code-preview/index.html`);

    const htmlResponse = await api('GET', `/api/projects/${projectId}/code-preview/index.html`);
    expect(htmlResponse.status).toBe(200);
    expect(String(htmlResponse.headers?.['content-type'])).toContain('text/html');
    expect(String(htmlResponse.headers?.['content-security-policy'])).toContain("connect-src 'none'");
    expect(String(htmlResponse.headers?.['content-security-policy'])).toContain("script-src 'unsafe-inline'");
    expect(String(htmlResponse.headers?.['x-content-type-options'])).toBe('nosniff');
    expect(htmlResponse.raw).toContain('2048 小游戏');
    expect(htmlResponse.raw).toContain('<script type="module">');
    expect(htmlResponse.raw).toContain('重新开始');
    expect(htmlResponse.raw).not.toContain('src="./assets/');

    // Offline edits on a code project do not corrupt it with an AppSpec patch.
    const editMessage = await api('POST', `/api/projects/${projectId}/messages`, { content: '把按钮改成蓝色' });
    expect(editMessage.status, JSON.stringify(editMessage.body.error)).toBe(201);
    const editRun = await waitForRun(editMessage.body.data.run.id);
    expect(editRun.status, editRun.error).toBe('succeeded');
    expect(editRun.currentStep).toBe('No generated code change needed');
    const versionsAfterEdit = await api('GET', `/api/projects/${projectId}/versions`);
    expect(versionsAfterEdit.body.data).toHaveLength(1);

    // The main chat transcript must surface the actual reply instead of the
    // generic AppSpec no-op wording, with a code-aware Run suffix.
    const transcript = await api('GET', `/api/projects/${projectId}/messages`);
    const editSummary = (transcript.body.data as Array<{ id: string; content: string; metadata?: Record<string, unknown> }>)
      .find((message) => message.id === `run-summary:${editRun.id}`);
    expect(editSummary?.content).toContain('这个代码应用需要可用的远程模型');
    expect(editSummary?.content).not.toContain('AppSpec');
    expect(editSummary?.metadata).toMatchObject({ artifactKind: 'code' });
    const editAgentMessages = await prisma.agentMessage.findMany({ where: { runId: editRun.id } });
    expect(editAgentMessages.some((message) => message.content.includes('No generated code files or immutable version were changed'))).toBe(true);

    const slug = `code-2048-${Math.random().toString(36).slice(2, 10)}`;
    const published = await api('POST', `/api/projects/${projectId}/publish`, { slug, showInDiscover: false });
    expect(published.status, JSON.stringify(published.body.error)).toBe(201);

    const site = await api('GET', `/api/public/sites/${slug}`);
    expect(site.status).toBe(200);
    expect(site.body.data).toMatchObject({ artifactKind: 'code' });
    expect(site.body.data.code.previewUrl).toContain(`/api/public/sites/${slug}/code/index.html`);

    const publicHtml = await api('GET', `/api/public/sites/${slug}/code/index.html`);
    expect(publicHtml.status).toBe(200);
    expect(publicHtml.raw).toContain('2048 小游戏');
    expect(String(publicHtml.headers?.['content-security-policy'])).toContain("connect-src 'none'");

    const remix = await api('POST', `/api/public/sites/${slug}/remix`, { copyData: false });
    expect(remix.status, JSON.stringify(remix.body.error)).toBe(201);
    const remixProjectId = remix.body.data.projectId as string;
    projectIds.push(remixProjectId);
    const remixArtifact = await api('GET', `/api/projects/${remixProjectId}/artifact`);
    expect(remixArtifact.body.data).toMatchObject({ artifactKind: 'code' });
    expect(remixArtifact.body.data.code.buildStatus).toBe('built');
    const remixHtml = await api('GET', `/api/projects/${remixProjectId}/code-preview/index.html`);
    expect(remixHtml.status).toBe(200);
  }, 45_000);

  it('accepts model-generated React code, builds it in the sandbox and records the code event', async () => {
    enableStubProvider();
    const modelFiles = {
      'index.html': '<!doctype html><html><head><meta charset="utf-8"><title>Stub Counter</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
      'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);",
      'src/App.tsx': "import { useState } from 'react';\nexport default function App() { const [n, setN] = useState(0); return <main><h1>Stub Counter</h1><button onClick={() => setN(n + 1)}>count {n}</button></main>; }",
      'src/styles.css': 'body { margin: 0; font-family: system-ui; }',
    };
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { messages?: Array<{ content?: string }> };
      const system = body.messages?.[0]?.content ?? '';
      if (system.includes('ALLOWED FILE PATHS')) {
        return chatResponse(JSON.stringify({ name: 'Stub Counter', files: modelFiles }));
      }
      return chatResponse('模型发言：根据需求生成 React 计数器应用并准备校验。');
    });
    vi.stubGlobal('fetch', fetchMock);

    const created = await api('POST', '/api/projects', { prompt: '请用 React 生成一个可交互计数器', teamMode: false });
    expect(created.status, JSON.stringify(created.body.error)).toBe(201);
    const projectId = created.body.data.project.id as string;
    projectIds.push(projectId);
    const run = await waitForRun(created.body.data.run.id);
    expect(run.status, run.error).toBe('succeeded');

    const versionRow = await prisma.appVersion.findFirstOrThrow({ where: { projectId }, orderBy: { versionNumber: 'desc' } });
    if (versionRow.codeBuildId) buildIds.add(versionRow.codeBuildId);
    expect(versionRow.artifactKind).toBe('code');
    expect(versionRow.codeBuildStatus).toBe('built');

    const html = await api('GET', `/api/projects/${projectId}/code-preview/index.html`);
    expect(html.raw).toContain('Stub Counter');
    const artifact = await api('GET', `/api/projects/${projectId}/artifact`);
    expect(artifact.body.data.code.files).toContain('src/App.tsx');

    const events = await prisma.agentEvent.findMany({ where: { runId: run.id }, orderBy: { sequence: 'asc' } });
    const generated = events.find((event) => event.type === 'code.generated');
    expect(generated?.payloadJson).toBeTruthy();
    expect(JSON.parse(generated?.payloadJson ?? '{}')).toMatchObject({ source: 'model', model: 'stub-model', fileCount: 4 });
  }, 45_000);

  it('promotes an AppSpec project to a code artifact when a later prompt explicitly requests React code', async () => {
    enableStubProvider();
    const modelFiles = {
      'index.html': '<!doctype html><html><head><meta charset="utf-8"><title>Counter</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
      'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);",
      'src/App.tsx': "import { useState } from 'react';\nexport default function App() { const [n, setN] = useState(0); return <main><h1>Counter</h1><button onClick={() => setN(n + 1)}>count {n}</button></main>; }",
      'src/styles.css': 'body { margin: 0; font-family: system-ui; }',
    };
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { messages?: Array<{ content?: string }> };
      const system = body.messages?.[0]?.content ?? '';
      if (system.includes('ALLOWED FILE PATHS')) {
        return chatResponse(JSON.stringify({ name: 'Counter', files: modelFiles }));
      }
      if (system.includes('APP_SPEC_JSON_CONTRACT')) {
        return chatResponse('not a valid AppSpec json');
      }
      return chatResponse('模型发言：按需求完成应用生成或修改。');
    });
    vi.stubGlobal('fetch', fetchMock);

    const created = await api('POST', '/api/projects', {
      prompt: 'Build a customer follow-up CRM with contacts and deals.',
      teamMode: false,
    });
    expect(created.status, JSON.stringify(created.body.error)).toBe(201);
    const projectId = created.body.data.project.id as string;
    projectIds.push(projectId);
    const initialRun = await waitForRun(created.body.data.run.id);
    expect(initialRun.status, initialRun.error).toBe('succeeded');
    const initialVersion = await prisma.appVersion.findFirstOrThrow({ where: { projectId }, orderBy: { versionNumber: 'desc' } });
    expect(initialVersion.artifactKind).toBe('appspec');
    // Simulate an older working spec with a dangling CTA anchor.
    const brokenSpec = JSON.parse(initialVersion.specJson);
    const brokenHero = brokenSpec.pages.flatMap((page: any) => page.blocks).find((block: any) => block.type === 'hero');
    if (brokenHero) brokenHero.primaryCta = { label: '开始挑战', href: '#sudoku-board' };
    await prisma.project.update({ where: { id: projectId }, data: { workingSpecJson: JSON.stringify(brokenSpec) } });

    const message = await api('POST', `/api/projects/${projectId}/messages`, { content: '请用 React 生成一个可交互计数器' });
    expect(message.status, JSON.stringify(message.body.error)).toBe(201);
    const editRun = await waitForRun(message.body.data.run.id);
    expect(editRun.status, editRun.error).toBe('succeeded');

    const versions = await api('GET', `/api/projects/${projectId}/versions`);
    expect(versions.body.data).toHaveLength(2);
    expect(versions.body.data[0]).toMatchObject({ artifactKind: 'code', codeBuildStatus: 'built' });
    const promoted = await prisma.appVersion.findUniqueOrThrow({ where: { id: versions.body.data[0].id } });
    if (promoted.codeBuildId) buildIds.add(promoted.codeBuildId);
    expect(validateAppSpec(JSON.parse(promoted.specJson)).valid).toBe(true);
    const artifact = await api('GET', `/api/projects/${projectId}/artifact`);
    expect(artifact.body.data).toMatchObject({ artifactKind: 'code' });
    const html = await api('GET', `/api/projects/${projectId}/code-preview/index.html`);
    expect(html.status).toBe(200);
    expect(html.raw).toContain('Counter');
    const events = await prisma.agentEvent.findMany({ where: { runId: editRun.id }, orderBy: { sequence: 'asc' } });
    expect(events.some((event) => event.type === 'code.generated')).toBe(true);
  }, 45_000);

  it('surfaces the model reply for a conversational code-edit turn and rebuilds when files change', async () => {
    enableStubProvider();
    const baseFiles = {
      'index.html': '<!doctype html><html><head><meta charset="utf-8"><title>Stub Counter</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
      'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);",
      'src/App.tsx': "import { useState } from 'react';\nexport default function App() { const [n, setN] = useState(0); return <main><h1>Stub Counter</h1><button onClick={() => setN(n + 1)}>count {n}</button></main>; }",
      'src/styles.css': 'body { margin: 0; font-family: system-ui; }',
    };
    const updatedFiles = {
      ...baseFiles,
      'src/App.tsx': "import { useState } from 'react';\nexport default function App() { const [n, setN] = useState(0); return <main><h1>Counter Pro</h1><button onClick={() => setN(n + 1)}>count {n}</button></main>; }",
    };
    let editCalls = 0;
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { messages?: Array<{ content?: string }> };
      const system = body.messages?.[0]?.content ?? '';
      if (system.includes('ALLOWED FILE PATHS')) {
        return chatResponse(JSON.stringify({ name: 'Stub Counter', files: baseFiles }));
      }
      if (system.includes('React/HTML code editor')) {
        editCalls += 1;
        if (editCalls === 1) {
          return chatResponse(JSON.stringify({
            changed: false,
            reply: '当前源码已完整包含计数器功能，请说明你希望展示的具体部分。',
          }));
        }
        return chatResponse(JSON.stringify({ changed: true, reply: '已将标题改为 Counter Pro。', files: updatedFiles }));
      }
      return chatResponse('模型发言：根据需求生成或调整 React 计数器应用。');
    });
    vi.stubGlobal('fetch', fetchMock);

    const created = await api('POST', '/api/projects', { prompt: '请用 React 生成一个可交互计数器', teamMode: false });
    expect(created.status, JSON.stringify(created.body.error)).toBe(201);
    const projectId = created.body.data.project.id as string;
    projectIds.push(projectId);
    const initialRun = await waitForRun(created.body.data.run.id);
    expect(initialRun.status, initialRun.error).toBe('succeeded');
    const v1 = await prisma.appVersion.findFirstOrThrow({ where: { projectId }, orderBy: { versionNumber: 'desc' } });
    if (v1.codeBuildId) buildIds.add(v1.codeBuildId);

    const conversational = await api('POST', `/api/projects/${projectId}/messages`, { content: '这个未展示出来' });
    expect(conversational.status, JSON.stringify(conversational.body.error)).toBe(201);
    const conversationalRun = await waitForRun(conversational.body.data.run.id);
    expect(conversationalRun.status, conversationalRun.error).toBe('succeeded');
    expect(conversationalRun.currentStep).toBe('No generated code change needed');
    const transcript = await api('GET', `/api/projects/${projectId}/messages`);
    const summary = (transcript.body.data as Array<{ id: string; content: string }>)
      .find((message) => message.id === `run-summary:${conversationalRun.id}`);
    expect(summary?.content).toContain('当前源码已完整包含计数器功能');
    expect(summary?.content).not.toContain('AppSpec');
    expect((await api('GET', `/api/projects/${projectId}/versions`)).body.data).toHaveLength(1);

    const edit = await api('POST', `/api/projects/${projectId}/messages`, { content: '把标题改成 Counter Pro' });
    expect(edit.status, JSON.stringify(edit.body.error)).toBe(201);
    const editRun = await waitForRun(edit.body.data.run.id);
    expect(editRun.status, editRun.error).toBe('succeeded');
    const versions = await api('GET', `/api/projects/${projectId}/versions`);
    expect(versions.body.data).toHaveLength(2);
    expect(versions.body.data[0]).toMatchObject({ artifactKind: 'code', codeBuildStatus: 'built' });
    const v2 = await prisma.appVersion.findUniqueOrThrow({ where: { id: versions.body.data[0].id } });
    if (v2.codeBuildId) buildIds.add(v2.codeBuildId);
    const html = await api('GET', `/api/projects/${projectId}/code-preview/index.html`);
    expect(html.raw).toContain('Counter Pro');
  }, 45_000);

  it('falls back to the AppSpec pipeline when generated code fails to build', async () => {
    enableStubProvider();
    const fetchMock = vi.fn<typeof fetch>(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as { messages?: Array<{ content?: string }> };
      const system = body.messages?.[0]?.content ?? '';
      if (system.includes('ALLOWED FILE PATHS')) {
        return chatResponse(JSON.stringify({
          name: 'Broken App',
          files: {
            'index.html': '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
            'src/main.tsx': 'export const broken = <div>',
          },
        }));
      }
      if (system.includes('APP_SPEC_JSON_CONTRACT')) {
        return chatResponse('not a valid AppSpec json');
      }
      return chatResponse('模型发言：代码构建失败后回退到确定性 AppSpec。');
    });
    vi.stubGlobal('fetch', fetchMock);

    const created = await api('POST', '/api/projects', { prompt: '请用 React 做一个会报错的页面', teamMode: false });
    expect(created.status, JSON.stringify(created.body.error)).toBe(201);
    const projectId = created.body.data.project.id as string;
    projectIds.push(projectId);
    const run = await waitForRun(created.body.data.run.id);
    expect(run.status, run.error).toBe('succeeded');

    const versionRow = await prisma.appVersion.findFirstOrThrow({ where: { projectId }, orderBy: { versionNumber: 'desc' } });
    expect(versionRow.artifactKind).toBe('appspec');
    const events = await prisma.agentEvent.findMany({ where: { runId: run.id }, orderBy: { sequence: 'asc' } });
    expect(events.some((event) => event.type === 'code.build.failed')).toBe(true);
    expect(events.some((event) => event.type === 'spec.generation.fallback')).toBe(true);
  }, 45_000);
});
