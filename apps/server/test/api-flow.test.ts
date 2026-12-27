import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/db.js';
import { respondToInteraction } from '../src/services/interaction-service.js';

type ApiEnvelope<T = any> = { success: boolean; data?: T; error?: { code: string; message: string } };

describe('AtomKit API end-to-end flow', () => {
  let app: FastifyInstance;
  let projectId = '';
  let slug = '';

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  async function api<T = any>(method: string, url: string, body?: unknown): Promise<{ status: number; body: ApiEnvelope<T> }> {
    const response = await app.inject({
      method,
      url,
      payload: body as never,
      headers: body ? { 'content-type': 'application/json' } : undefined,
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

  async function waitForRunStatus(runId: string, expected: string, timeoutMs = 10_000): Promise<any> {
    const started = Date.now();
    let last: any;
    while (Date.now() - started < timeoutMs) {
      const response = await api('GET', `/api/runs/${runId}`);
      last = response.body.data;
      if (last?.status === expected) return last;
      if (last && ['succeeded', 'failed', 'stopped'].includes(last.status) && expected !== last.status) {
        throw new Error(`Run reached ${last.status}, wanted ${expected}: ${last.error ?? ''}`);
      }
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    throw new Error(`Run ${runId} did not reach ${expected}: ${JSON.stringify(last)}`);
  }

  it('exposes health, provider presets and deterministic status', async () => {
    const health = await api('GET', '/api/health');
    expect(health.status).toBe(200);
    expect(health.body.success).toBe(true);

    const status = await api('GET', '/api/provider/status');
    expect(status.body.data?.activeProviderId).toBe('deterministic');
    expect(status.body.data?.orchestrationMode).toBe('multi-agent-local');
    expect(status.body.data?.keyConfigured).toBe(false);

    const presets = await api('GET', '/api/provider/presets');
    expect(presets.body.data?.map((preset: any) => preset.id)).toContain('ark-agent-plan');
    expect(presets.body.data?.find((preset: any) => preset.id === 'ark-agent-plan').baseUrl).toBe('https://ark.cn-beijing.volces.com/api/plan/v3');

    const testLocal = await api('POST', '/api/provider/test', { kind: 'deterministic' });
    expect(testLocal.body.data?.ok).toBe(true);
  });

  it('creates a project and completes persisted multi-agent negotiation', async () => {
    const created = await api('POST', '/api/projects', {
      prompt: 'Build a customer follow-up CRM with contacts, deals, statuses and a blue dashboard.',
      name: 'Integration CRM',
      templateId: 'crm',
    });
    expect(created.status).toBe(201);
    expect(created.body.success).toBe(true);
    projectId = created.body.data.project.id;
    expect(created.body.data.seedCount).toBeGreaterThan(0);

    const run = await waitForRun(created.body.data.run.id);
    expect(run.status, run.error).toBe('succeeded');
    expect(run.orchestrationMode).toBe('multi-agent-local');

    const [messages, proposals, critiques, negotiation, versions] = await Promise.all([
      api('GET', `/api/runs/${run.id}/agent-messages`),
      api('GET', `/api/runs/${run.id}/proposals`),
      api('GET', `/api/runs/${run.id}/critiques`),
      api('GET', `/api/runs/${run.id}/negotiation`),
      api('GET', `/api/projects/${projectId}/versions`),
    ]);

    expect(messages.body.data.length).toBeGreaterThan(8);
    expect(proposals.body.data.length).toBeGreaterThanOrEqual(4);
    expect(critiques.body.data.some((critique: any) => critique.verdict === 'blocking')).toBe(true);
    expect(negotiation.body.data.consensusReached).toBe(true);
    expect(negotiation.body.data.rounds.length).toBeGreaterThanOrEqual(2);
    expect(versions.body.data.length).toBe(1);
    expect(versions.body.data[0].changeSummary.highlights.length).toBeGreaterThan(0);
  });

  it('uses the persisted Single Agent fast path when Team mode is off', async () => {
    const created = await api('POST', '/api/projects', {
      prompt: 'Create a simple task tracker with tasks, statuses and a focused workspace.',
      name: 'Solo Tasks',
      templateId: 'tasks',
      teamMode: false,
    });
    expect(created.status, JSON.stringify(created.body.error)).toBe(201);
    expect(created.body.data.project.teamMode).toBe(false);

    const soloProjectId = created.body.data.project.id;
    const run = await waitForRun(created.body.data.run.id);
    expect(run.status, run.error).toBe('succeeded');
    expect(run.orchestrationMode).toBe('single-agent');

    const [messages, proposals, critiques, versions] = await Promise.all([
      api('GET', `/api/runs/${run.id}/agent-messages`),
      api('GET', `/api/runs/${run.id}/proposals`),
      api('GET', `/api/runs/${run.id}/critiques`),
      api('GET', `/api/projects/${soloProjectId}/versions`),
    ]);

    expect(messages.body.data.some((message: any) => message.fromAgent === 'alex')).toBe(true);
    expect(messages.body.data.some((message: any) => message.fromAgent === 'validator')).toBe(true);
    expect(messages.body.data.some((message: any) => ['mike', 'emma', 'bob'].includes(message.fromAgent))).toBe(false);
    expect(proposals.body.data).toHaveLength(0);
    expect(critiques.body.data).toHaveLength(0);
    expect(versions.body.data).toHaveLength(1);
  });

  it('preserves Solo identity when a BYOK brain call fails and never persists the key', async () => {
    const previousGeneratorMode = process.env.GENERATOR_MODE;
    process.env.GENERATOR_MODE = 'llm-first';
    const secret = `test-byok-${Date.now()}-secret`;

    try {
      const created = await api('POST', '/api/projects', {
        prompt: 'Create a focused reading list with books, statuses and notes.',
        name: 'Solo Provider Fallback',
        templateId: 'tasks',
        teamMode: false,
        providerOverride: {
          kind: 'openai-compatible',
          baseUrl: 'http://127.0.0.1:9/v1',
          model: 'unavailable-test-model',
          apiKey: secret,
        },
      });
      expect(created.status, JSON.stringify(created.body.error)).toBe(201);

      const soloProjectId = created.body.data.project.id;
      const run = await waitForRun(created.body.data.run.id, 30_000);
      expect(run.status, run.error).toBe('succeeded');
      expect(run.orchestrationMode).toBe('single-agent');
      expect(run.generatorMode).toBe('deterministic');
      expect(run.error).toBeNull();

      const [messages, proposals, critiques, versions] = await Promise.all([
        api('GET', `/api/runs/${run.id}/agent-messages`),
        api('GET', `/api/runs/${run.id}/proposals`),
        api('GET', `/api/runs/${run.id}/critiques`),
        api('GET', `/api/projects/${soloProjectId}/versions`),
      ]);

      expect(messages.body.data.some((message: any) => message.fromAgent === 'alex')).toBe(true);
      expect(messages.body.data.some((message: any) => message.fromAgent === 'validator')).toBe(true);
      expect(messages.body.data.some((message: any) =>
        message.fromAgent === 'system' && message.payload?.fallback === 'deterministic-single-agent',
      )).toBe(true);
      expect(messages.body.data.some((message: any) => ['mike', 'emma', 'bob'].includes(message.fromAgent))).toBe(false);
      expect(proposals.body.data).toHaveLength(0);
      expect(critiques.body.data).toHaveLength(0);
      expect(versions.body.data).toHaveLength(1);

      const dbRun = await prisma.agentRun.findUniqueOrThrow({ where: { id: run.id } });
      expect(dbRun.budgetJson).toBeTruthy();
      expect(dbRun.budgetJson).not.toContain(secret);
      const budget = JSON.parse(dbRun.budgetJson ?? '{}') as {
        providerOverride?: { apiKey?: string; credentialId?: string };
      };
      expect(budget.providerOverride?.apiKey).toBeUndefined();
      expect(budget.providerOverride?.credentialId).toMatch(/^cred_/);
    } finally {
      if (previousGeneratorMode === undefined) delete process.env.GENERATOR_MODE;
      else process.env.GENERATOR_MODE = previousGeneratorMode;
    }
  });

  it('redacts queued BYOK keys and restores the ephemeral credential during drain', async () => {
    const previousGeneratorMode = process.env.GENERATOR_MODE;
    process.env.GENERATOR_MODE = 'llm-first';
    const secret = `queued-byok-${Date.now()}-secret`;

    try {
      const created = await api('POST', '/api/projects', {
        prompt: 'Create a simple launch checklist with owners and statuses.',
        name: 'Queue Credential Handoff',
        templateId: 'tasks',
        teamMode: false,
      });
      expect(created.status, JSON.stringify(created.body.error)).toBe(201);
      const projectId = created.body.data.project.id;
      const initialRun = await waitForRun(created.body.data.run.id);
      expect(initialRun.status, initialRun.error).toBe('succeeded');

      await api('POST', `/api/projects/${projectId}/queue/pause`);
      const enqueued = await api('POST', `/api/projects/${projectId}/queue`, {
        content: 'Make the launch checklist interface rounded and friendly.',
        providerOverride: {
          kind: 'openai-compatible',
          baseUrl: 'http://127.0.0.1:9/v1',
          model: 'unavailable-queue-model',
          apiKey: secret,
        },
      });
      expect(enqueued.status, JSON.stringify(enqueued.body.error)).toBe(201);
      expect(JSON.stringify(enqueued.body)).not.toContain(secret);
      expect(enqueued.body.data.providerOverride?.apiKey).toBeUndefined();
      expect(enqueued.body.data.providerOverride?.credentialId).toBeUndefined();

      const queue = await api('GET', `/api/projects/${projectId}/queue`);
      expect(JSON.stringify(queue.body)).not.toContain(secret);

      const dbItem = await prisma.promptQueueItem.findFirstOrThrow({
        where: { projectId },
        orderBy: { createdAt: 'desc' },
      });
      expect(dbItem.providerOverrideJson).toBeTruthy();
      expect(dbItem.providerOverrideJson).not.toContain(secret);
      expect(dbItem.providerOverrideJson).toContain('cred_');

      await api('POST', `/api/projects/${projectId}/queue/resume`);
      const drainDeadline = Date.now() + 15_000;
      let drained = false;
      while (Date.now() < drainDeadline) {
        const currentQueue = await api('GET', `/api/projects/${projectId}/queue`);
        if (currentQueue.body.data.length === 0) {
          drained = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
      expect(drained).toBe(true);

      const runs = await api('GET', `/api/projects/${projectId}/runs`);
      const queuedRun = await waitForRun(runs.body.data[0].id, 30_000);
      expect(queuedRun.status, queuedRun.error).toBe('succeeded');
      expect(queuedRun.orchestrationMode).toBe('single-agent');
      expect(queuedRun.generatorMode).toBe('deterministic');
      expect(queuedRun.error).toBeNull();

      const dbRun = await prisma.agentRun.findUniqueOrThrow({ where: { id: queuedRun.id } });
      expect(dbRun.budgetJson).not.toContain(secret);
      const runBudget = JSON.parse(dbRun.budgetJson ?? '{}') as {
        providerOverride?: { apiKey?: string; credentialId?: string };
      };
      expect(runBudget.providerOverride?.apiKey).toBeUndefined();
      expect(runBudget.providerOverride?.credentialId).toMatch(/^cred_/);
    } finally {
      if (previousGeneratorMode === undefined) delete process.env.GENERATOR_MODE;
      else process.env.GENERATOR_MODE = previousGeneratorMode;
    }
  });

  it('does not let a queued client select an existing ephemeral credential by ID', async () => {
    const previousGeneratorMode = process.env.GENERATOR_MODE;
    process.env.GENERATOR_MODE = 'llm-first';
    const secret = `queue-credential-guard-${Date.now()}-secret`;

    try {
      const created = await api('POST', '/api/projects', {
        prompt: 'Create a simple reading queue with book statuses.',
        name: 'Credential ID Guard',
        templateId: 'tasks',
        teamMode: false,
      });
      expect(created.status, JSON.stringify(created.body.error)).toBe(201);
      const projectId = created.body.data.project.id;
      const initialRun = await waitForRun(created.body.data.run.id);
      expect(initialRun.status, initialRun.error).toBe('succeeded');

      await api('POST', `/api/projects/${projectId}/queue/pause`);
      const first = await api('POST', `/api/projects/${projectId}/queue`, {
        content: 'Temporarily store a legitimate BYOK credential.',
        providerOverride: {
          kind: 'openai-compatible',
          baseUrl: 'http://127.0.0.1:9/v1',
          model: 'credential-owner-model',
          apiKey: secret,
        },
      });
      expect(first.status).toBe(201);

      const ownedItem = await prisma.promptQueueItem.findFirstOrThrow({
        where: { projectId },
        orderBy: { createdAt: 'desc' },
      });
      const ownedOverride = JSON.parse(ownedItem.providerOverrideJson ?? '{}') as { credentialId?: string };
      expect(ownedOverride.credentialId).toMatch(/^cred_/);
      const credentialId = ownedOverride.credentialId ?? '';

      await api('DELETE', `/api/projects/${projectId}/queue/${ownedItem.id}`);

      const invalid = await api('POST', `/api/projects/${projectId}/queue`, {
        content: 'Invalid provider override should be rejected.',
        providerOverride: { baseUrl: 'not-a-url' },
      });
      expect(invalid.status).toBe(400);

      const smuggled = await api('POST', `/api/projects/${projectId}/queue`, {
        content: 'Try to reuse a server credential ID.',
        providerOverride: {
          kind: 'openai-compatible',
          baseUrl: 'http://127.0.0.1:9/v1',
          model: 'smuggled-model',
          credentialId,
        },
      });
      expect(smuggled.status, JSON.stringify(smuggled.body.error)).toBe(201);
      expect(JSON.stringify(smuggled.body)).not.toContain(credentialId);

      const guardedItem = await prisma.promptQueueItem.findFirstOrThrow({
        where: { projectId },
        orderBy: { createdAt: 'desc' },
      });
      expect(guardedItem.providerOverrideJson).not.toContain(secret);
      expect(guardedItem.providerOverrideJson).not.toContain(credentialId);

      await api('POST', `/api/projects/${projectId}/queue/resume`);
      const drainDeadline = Date.now() + 15_000;
      let drained = false;
      while (Date.now() < drainDeadline) {
        const queue = await api('GET', `/api/projects/${projectId}/queue`);
        if (queue.body.data.length === 0) {
          drained = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
      expect(drained).toBe(true);

      const runs = await api('GET', `/api/projects/${projectId}/runs`);
      const run = await waitForRun(runs.body.data[0].id);
      expect(run.status, run.error).toBe('succeeded');
      expect(run.orchestrationMode).toBe('single-agent');
      expect(run.generatorMode).toBe('auto');

      const dbRun = await prisma.agentRun.findUniqueOrThrow({ where: { id: run.id } });
      expect(dbRun.budgetJson).not.toContain(credentialId);
      expect(dbRun.budgetJson).not.toContain(secret);
      const budget = JSON.parse(dbRun.budgetJson ?? '{}') as {
        providerOverride?: { apiKey?: string; credentialId?: string };
      };
      expect(budget.providerOverride?.apiKey).toBeUndefined();
      expect(budget.providerOverride?.credentialId).toBeUndefined();
    } finally {
      if (previousGeneratorMode === undefined) delete process.env.GENERATOR_MODE;
      else process.env.GENERATOR_MODE = previousGeneratorMode;
    }
  });

  it('validates and persists entity records', async () => {
    const initial = await api('GET', `/api/projects/${projectId}/data/Contact`);
    expect(initial.body.data.length).toBeGreaterThan(0);

    const invalid = await api('POST', `/api/projects/${projectId}/data/Contact`, { name: '', email: 'not-an-email' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.success).toBe(false);

    const created = await api('POST', `/api/projects/${projectId}/data/Contact`, {
      name: 'Test Reviewer',
      email: 'reviewer@example.com',
      company: 'Exam Demo',
      status: '新客户',
    });
    expect(created.status).toBe(201);
    const list = await api('GET', `/api/projects/${projectId}/data/Contact`);
    expect(list.body.data.some((record: any) => record.email === 'reviewer@example.com')).toBe(true);
  });

  it('applies a chat edit and creates a described version', async () => {
    const message = await api('POST', `/api/projects/${projectId}/messages`, {
      content: '把主题改成绿色，并把主标题改成 Customer clarity workspace',
    });
    expect(message.status).toBe(201);
    const run = await waitForRun(message.body.data.run.id);
    expect(run.status, run.error).toBe('succeeded');

    const specResponse = await api('GET', `/api/projects/${projectId}/working-spec`);
    expect(specResponse.body.data.spec.theme.primaryColor.toLowerCase()).toBe('#059669');
    const hero = specResponse.body.data.spec.pages.flatMap((page: any) => page.blocks).find((block: any) => block.type === 'hero');
    expect(hero.title).toBe('Customer clarity workspace');

    const versions = await api('GET', `/api/projects/${projectId}/versions`);
    expect(versions.body.data.length).toBe(2);
    expect(versions.body.data[0].source).toBe('theme');
    expect(versions.body.data[0].title.length).toBeGreaterThan(0);
    expect(versions.body.data[0].description).toContain('green');
  });

  it('merges run summaries into chat history and answers progress questions without a version', async () => {
    const runsBefore = await api('GET', `/api/projects/${projectId}/runs`);
    expect(runsBefore.body.data.length).toBeGreaterThan(0);

    const transcriptBefore = await api('GET', `/api/projects/${projectId}/messages`);
    expect(transcriptBefore.status).toBe(200);
    for (const run of runsBefore.body.data as any[]) {
      expect(transcriptBefore.body.data).toContainEqual(expect.objectContaining({
        id: `run-summary:${run.id}`,
        role: 'assistant',
        authorAgent: run.orchestrationMode === 'single-agent' ? 'alex' : 'mike',
        metadata: expect.objectContaining({ runId: run.id, processAvailable: true }),
      }));
    }

    const versionsBefore = await api('GET', `/api/projects/${projectId}/versions`);
    const progress = await api('POST', `/api/projects/${projectId}/messages`, { content: '当前进度' });
    expect(progress.status, JSON.stringify(progress.body.error)).toBe(200);
    expect(progress.body.data.progress).toBe(true);
    expect(progress.body.data.assistantMessage.role).toBe('assistant');
    expect(progress.body.data.assistantMessage.kind).toBe('progress-report');
    expect(progress.body.data.assistantMessage.content).toContain('只读状态查询');
    expect(progress.body.data.run.id).toBe(runsBefore.body.data[0].id);

    const [versionsAfter, runsAfter, transcriptAfter] = await Promise.all([
      api('GET', `/api/projects/${projectId}/versions`),
      api('GET', `/api/projects/${projectId}/runs`),
      api('GET', `/api/projects/${projectId}/messages`),
    ]);
    expect(versionsAfter.body.data).toHaveLength(versionsBefore.body.data.length);
    expect(runsAfter.body.data).toHaveLength(runsBefore.body.data.length);
    expect(transcriptAfter.body.data.some((message: any) => message.kind === 'progress-report')).toBe(true);
  });

  it('does not create a version for an unsupported non-edit chat message', async () => {
    const created = await api('POST', '/api/projects', {
      prompt: 'Create a simple launch landing page with hero and FAQ.',
      name: 'Unsupported Chat No-op',
      templateId: 'landing',
      teamMode: false,
    });
    expect(created.status, JSON.stringify(created.body.error)).toBe(201);
    const noopProjectId = created.body.data.project.id;
    const initialRun = await waitForRun(created.body.data.run.id);
    expect(initialRun.status, initialRun.error).toBe('succeeded');

    const versionsBefore = await api('GET', `/api/projects/${noopProjectId}/versions`);
    const reply = await api('POST', `/api/projects/${noopProjectId}/messages`, {
      content: '随便聊聊今天的天气和产品灵感',
    });
    expect(reply.status).toBe(201);
    const noopRun = await waitForRun(reply.body.data.run.id);
    expect(noopRun.status, noopRun.error).toBe('succeeded');
    expect(noopRun.currentStep).toBe('No AppSpec change needed');

    const versionsAfter = await api('GET', `/api/projects/${noopProjectId}/versions`);
    expect(versionsAfter.body.data).toHaveLength(versionsBefore.body.data.length);

    const transcript = await api('GET', `/api/projects/${noopProjectId}/messages`);
    const summary = transcript.body.data.find((message: any) => message.id === `run-summary:${noopRun.id}`);
    expect(summary?.content).toContain('没有创建新版本');
  });

  it('preserves visual editor overrides when the working spec is saved', async () => {
    const current = await api('GET', `/api/projects/${projectId}/working-spec`);
    const spec = current.body.data.spec;
    const hero = spec.pages.flatMap((page: any) => page.blocks).find((block: any) => block.type === 'hero');
    const visual = { radius: 20, background: '#ecfdf5', shadow: 'md', flow: 'vertical' as const };
    spec.visualOverrides = { [hero.id]: visual };
    hero.visual = visual;

    const saved = await api('PUT', `/api/projects/${projectId}/working-spec`, { spec, workingSpec: spec });
    expect(saved.status, JSON.stringify(saved.body.error)).toBe(200);
    expect(saved.body.data.spec.visualOverrides[hero.id]).toMatchObject({ radius: 20, background: '#ecfdf5' });
    expect(saved.body.data.spec.pages[0].blocks.find((block: any) => block.id === hero.id).visual.flow).toBe('vertical');

    const reloaded = await api('GET', `/api/projects/${projectId}/working-spec`);
    expect(reloaded.body.data.spec.visualOverrides[hero.id].shadow).toBe('md');
  });

  it('persists queue items, supports pause/resume and drains', async () => {
    await api('POST', `/api/projects/${projectId}/queue/pause`);
    const first = await api('POST', `/api/projects/${projectId}/queue`, { content: 'Queue message one: add an FAQ block.' });
    const second = await api('POST', `/api/projects/${projectId}/queue`, { content: 'Queue message two: make the radius rounded.' });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    let queue = await api('GET', `/api/projects/${projectId}/queue`);
    expect(queue.body.data.length).toBe(2);

    const deleted = await api('DELETE', `/api/projects/${projectId}/queue/${first.body.data.id}`);
    expect(deleted.status).toBe(200);
    const patched = await api('PATCH', `/api/projects/${projectId}/queue/${second.body.data.id}`, { content: 'Make the interface rounded and friendly.' });
    expect(patched.body.data.content).toContain('rounded');

    await api('POST', `/api/projects/${projectId}/queue/resume`);
    const started = Date.now();
    let drained = false;
    while (Date.now() - started < 10_000) {
      queue = await api('GET', `/api/projects/${projectId}/queue`);
      if (queue.body.data.length === 0) {
        drained = true;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    expect(drained).toBe(true);

    const runs = await api('GET', `/api/projects/${projectId}/runs`);
    const latest = await waitForRun(runs.body.data[0].id);
    expect(latest.status, latest.error).toBe('succeeded');
  });

  it('creates a recoverable question interaction and resumes the run', async () => {
    const created = await api('POST', '/api/projects', {
      prompt: 'Create a warm cafe website with menu and table booking.',
      templateId: 'cafe',
      guided: true,
    });
    expect(created.status).toBe(201);
    const run = await waitForRunStatus(created.body.data.run.id, 'awaiting_approval');
    expect(run.status).toBe('awaiting_approval');

    const interactions = await api('GET', `/api/projects/${created.body.data.project.id}/interactions`);
    expect(interactions.body.data.length).toBeGreaterThan(0);
    const question = interactions.body.data[0];
    expect(question.status).toBe('pending');
    expect(question.schema.questions[0].options.map((option: any) => option.value)).toContain('crud-first');

    const answered = await api('POST', `/api/projects/${created.body.data.project.id}/interactions/${question.id}/respond`, {
      answers: [{ questionId: 'optionId', value: 'crud-first' }],
    });
    expect(answered.body.data.status).toBe('answered');
    expect(answered.body.data.response.answers[0].value).toBe('crud-first');
    const resumed = await waitForRun(question.runId);
    expect(resumed.status, resumed.error).toBe('succeeded');

    const recovered = await api('GET', `/api/projects/${created.body.data.project.id}/interactions`);
    expect(recovered.body.data[0].status).toBe('answered');
    expect(recovered.body.data[0].responseText).toContain('CRUD');
    expect(recovered.body.data[0].response.answers[0].value).toBe('crud-first');
  });

  it('resumes a guided run only once for duplicate concurrent responses', async () => {
    const created = await api('POST', '/api/projects', {
      prompt: 'Create a focused study planner with weekly goals and progress tracking.',
      templateId: 'tasks',
      guided: true,
      teamMode: false,
    });
    expect(created.status, JSON.stringify(created.body.error)).toBe(201);
    const run = await waitForRunStatus(created.body.data.run.id, 'awaiting_approval');
    const projectId = created.body.data.project.id;

    const interactions = await api('GET', `/api/projects/${projectId}/interactions`);
    const question = interactions.body.data[0];
    const responseBody = { answers: [{ questionId: 'optionId', value: 'crud-first' }] };

    const [firstResponse, secondResponse] = await Promise.all([
      api('POST', `/api/projects/${projectId}/interactions/${question.id}/respond`, responseBody),
      api('POST', `/api/projects/${projectId}/interactions/${question.id}/respond`, responseBody),
    ]);

    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status).toBe(200);
    expect(firstResponse.body.data.status).toBe('answered');
    expect(secondResponse.body.data.status).toBe('answered');

    const resumed = await waitForRun(run.id);
    expect(resumed.status, resumed.error).toBe('succeeded');

    const [versions, answeredEvents] = await Promise.all([
      api('GET', `/api/projects/${projectId}/versions`),
      prisma.agentEvent.count({ where: { runId: run.id, type: 'interaction.answered' } }),
    ]);
    expect(versions.body.data).toHaveLength(1);
    expect(answeredEvents).toBe(1);
  });

  it('retries continuation when an already-answered guided response is replayed', async () => {
    const created = await api('POST', '/api/projects', {
      prompt: 'Create a focused language learning streak tracker with lessons and review status.',
      templateId: 'tasks',
      guided: true,
      teamMode: false,
    });
    expect(created.status, JSON.stringify(created.body.error)).toBe(201);
    const run = await waitForRunStatus(created.body.data.run.id, 'awaiting_approval');
    const projectId = created.body.data.project.id;

    const interactions = await api('GET', `/api/projects/${projectId}/interactions`);
    const question = interactions.body.data[0];
    const responseBody = { answers: [{ questionId: 'optionId', value: 'story-first' }] };

    // Simulate an answer transaction that committed before the detached resume
    // was lost. The follow-up HTTP replay must still trigger the CAS-protected resume.
    const directAnswer = await respondToInteraction(projectId, question.id, responseBody);
    expect(directAnswer.newlyAnswered).toBe(true);

    const replay = await api('POST', `/api/projects/${projectId}/interactions/${question.id}/respond`, responseBody);
    expect(replay.status).toBe(200);
    expect(replay.body.data.status).toBe('answered');

    const resumed = await waitForRun(run.id);
    expect(resumed.status, resumed.error).toBe('succeeded');
    const versions = await api('GET', `/api/projects/${projectId}/versions`);
    expect(versions.body.data).toHaveLength(1);
  });

  it('restores a previous version without deleting history', async () => {
    const before = await api('GET', `/api/projects/${projectId}/versions`);
    const countBefore = before.body.data.length;
    const oldest = before.body.data[before.body.data.length - 1];
    const restored = await api('POST', `/api/projects/${projectId}/versions/${oldest.id}/restore`);
    expect(restored.status).toBe(200);
    expect(restored.body.data.source).toBe('restore');
    expect(restored.body.data.parentVersionId).toBeTruthy();

    const after = await api('GET', `/api/projects/${projectId}/versions`);
    expect(after.body.data.length).toBe(countBefore + 1);
  });

  it('exposes code workspace files and JSON export', async () => {
    const files = await api('GET', `/api/projects/${projectId}/files`);
    expect(files.body.data.map((file: any) => file.path)).toContain('app.spec.json');
    const content = await api('GET', `/api/projects/${projectId}/files/content?path=database-schema.sql`);
    expect(content.body.data.content).toContain('entity_record');
    const exportResponse = await api('GET', `/api/projects/${projectId}/export?format=json`);
    expect(exportResponse.body.data.files['app.spec.json']).toContain('Integration CRM');
  });

  it('publishes, serves public data and supports remix/discover', async () => {
    slug = `integration-${Date.now().toString(36)}`;
    const checkBefore = await api('GET', `/api/projects/${projectId}/publish/check?slug=${slug}`);
    expect(checkBefore.body.data.canPublish).toBe(true);

    const published = await api('POST', `/api/projects/${projectId}/publish`, { slug, showInDiscover: true });
    expect(published.status).toBe(201);
    expect(published.body.data.publishedSite.publicUrl).toContain(`/p/${slug}`);

    const publicSite = await api('GET', `/api/public/sites/${slug}`);
    expect(publicSite.status).toBe(200);
    expect(publicSite.body.data.spec.name).toBe('Integration CRM');

    const publicCreate = await api('POST', `/api/public/sites/${slug}/data/Contact`, {
      name: 'Public Visitor',
      email: 'visitor@example.com',
      status: '新客户',
    });
    expect(publicCreate.status).toBe(201);

    const discover = await api('GET', '/api/discover');
    expect(discover.body.data.some((site: any) => site.slug === slug)).toBe(true);

    const remix = await api('POST', `/api/public/sites/${slug}/remix`, { name: 'Remixed Integration App' });
    expect(remix.status).toBe(201);
    expect(remix.body.data.projectId).toBeTruthy();
    const remixVersions = await api('GET', `/api/projects/${remix.body.data.projectId}/versions`);
    expect(remixVersions.body.data[0].source).toBe('remix');
  });

  it('synthesizes a playable 2048 project from the prompt instead of a preset template', async () => {
    const created = await api('POST', '/api/projects', {
      prompt: '请使用 React 生成一个可直接运行的 2048 小游戏，支持方向键移动、相同数字合并、分数统计和重新开始，并提供可交互的预览。',
      teamMode: false,
    });
    expect(created.status, JSON.stringify(created.body.error)).toBe(201);
    expect(created.body.data.project.name).toBe('2048 小游戏');
    expect(created.body.data.project.templateId).toBeNull();

    const run = await waitForRun(created.body.data.run.id);
    expect(run.status, run.error).toBe('succeeded');

    const working = await api('GET', `/api/projects/${created.body.data.project.id}/working-spec`);
    const spec = working.body.data.spec;
    expect(spec.name).toBe('2048 小游戏');
    expect(spec.entities.map((entity: any) => entity.name)).toContain('Score');
    const blocks = spec.pages.flatMap((page: any) => page.blocks);
    expect(blocks.some((block: any) => block.type === 'game2048')).toBe(true);
    expect(blocks.some((block: any) => block.type === 'features')).toBe(true);
    expect(blocks.some((block: any) => block.type === 'entityTable')).toBe(true);
  });
});
