import { describe, expect, it, vi } from 'vitest';
import { createTemplateSpec, type AppSpec } from '@atomkit/shared';
import type { ResolvedProvider } from '../services/provider-service.js';
import {
  extractModelJson,
  generateEditedAppSpec,
  generateInitialAppSpec,
  validateGeneratedAppSpec,
  type AppSpecModelCall,
} from './appspec-generator.js';

const provider: ResolvedProvider = {
  id: 'ark-agent-plan',
  kind: 'ark-agent-plan',
  protocol: 'openai',
  label: 'Volcengine Ark · Agent Plan',
  baseUrl: 'https://ark.example.test/api/plan/v3',
  model: 'ark-code-latest',
  apiKey: 'ark-test-secret-value',
  source: 'env',
  capabilities: { chat: true, structuredJson: true, toolCalling: true, usage: true },
};

function modelReply(value: unknown, model = 'ark-code-latest'): Awaited<ReturnType<AppSpecModelCall>> {
  return {
    content: typeof value === 'string' ? value : JSON.stringify(value),
    model,
    usage: { promptTokens: 120, completionTokens: 340, totalTokens: 460 },
  };
}

function fakeModel(...responses: Array<Awaited<ReturnType<AppSpecModelCall>> | Error>): ReturnType<typeof vi.fn<AppSpecModelCall>> {
  let index = 0;
  return vi.fn<AppSpecModelCall>(async () => {
    const next = responses[Math.min(index, responses.length - 1)];
    index += 1;
    if (next instanceof Error) throw next;
    return next;
  });
}

function notesSpec(overrides: Partial<AppSpec> = {}): AppSpec {
  return {
    schemaVersion: '1.0',
    name: '读书笔记',
    description: '记录书籍、摘录与阅读状态的读书笔记应用。',
    theme: { mode: 'light', primaryColor: '#2563eb', radius: 16 },
    navigation: {
      brand: '读书笔记',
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
          { id: 'hero_home', type: 'hero', title: '我的读书笔记', subtitle: '记录每本书的收获。' },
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
    ...overrides,
  };
}

describe('extractModelJson', () => {
  it('parses fenced JSON and JSON surrounded by prose', () => {
    expect(extractModelJson('```json\n{"ok":true}\n```')).toEqual({ ok: true });
    expect(extractModelJson('Here is the result: {"ok":true} done')).toEqual({ ok: true });
    expect(() => extractModelJson('not json at all')).toThrow('not valid JSON');
    expect(() => extractModelJson('')).toThrow('empty content');
  });
});

describe('validateGeneratedAppSpec', () => {
  const fallback = createTemplateSpec('landing');

  it('accepts a valid model spec and fills safe defaults for missing ids and entity binding', () => {
    const raw = notesSpec();
    const loose = {
      ...raw,
      schemaVersion: undefined,
      description: '',
      pages: raw.pages.map((page) => ({
        ...page,
        blocks: page.blocks.map((block) => {
          const { entityName, ...rest } = block;
          return entityName ? { ...rest, entity: entityName } : block;
        }),
      })),
    };
    const spec = validateGeneratedAppSpec(loose, fallback, '做一个读书笔记应用');
    expect(spec.schemaVersion).toBe('1.0');
    expect(spec.description).toContain('读书笔记');
    expect(spec.pages[1]?.blocks[0]?.entityName).toBe('Book');
    expect(spec.name).toBe('读书笔记');
  });

  it('rejects unknown block types, missing entity references and oversized specs', () => {
    expect(() => validateGeneratedAppSpec({
      ...notesSpec(),
      pages: [{ id: 'p', title: 'P', slug: 'home', blocks: [{ id: 'b', type: 'rawHtml', html: '<div />' }] }],
    }, fallback, 'prompt')).toThrow('schema validation');

    expect(() => validateGeneratedAppSpec({
      ...notesSpec(),
      entities: [],
    }, fallback, 'prompt')).toThrow('semantic validation');

    const tooManyPages = Array.from({ length: 9 }, (_, index) => ({
      id: `p${index}`,
      title: `P${index}`,
      slug: `p-${index}`,
      blocks: [{ id: `b${index}`, type: 'hero', title: 'Hi' }],
    }));
    expect(() => validateGeneratedAppSpec({ ...notesSpec(), pages: tooManyPages }, fallback, 'prompt')).toThrow('exceeds 8 pages');
  });
});

describe('generateInitialAppSpec', () => {
  const prompt = '做一个读书笔记应用，记录书名、阅读状态和笔记。';
  const baseSpec = createTemplateSpec('crm');

  it('uses a validated model AppSpec and returns usage/source metadata', async () => {
    const callModel = fakeModel(modelReply(notesSpec()));
    const outcome = await generateInitialAppSpec({ prompt, baseSpec, provider, remoteReady: true, callModel });

    expect(outcome.source).toBe('model');
    expect(outcome.spec.name).toBe('读书笔记');
    expect(outcome.model).toBe('ark-code-latest');
    expect(outcome.usage?.totalTokens).toBe(460);
    expect(outcome.fallbackReason).toBeUndefined();
    expect(callModel).toHaveBeenCalledTimes(1);

    const request = callModel.mock.calls[0]?.[1];
    expect(request?.disableReasoning).toBe(true);
    expect(request?.maxTokens).toBeGreaterThanOrEqual(4200);
    expect(request?.messages[0]?.content).toContain('APP_SPEC_JSON_CONTRACT');
    const payload = JSON.parse(String(request?.messages[1]?.content));
    expect(payload.requirement).toContain('读书笔记');
    expect(payload.deterministicFallbackReference.name).toBe('Acme 客户 CRM');
  });

  it('retries once with a correction hint when the first model output is invalid JSON', async () => {
    const callModel = fakeModel(modelReply('not json'), modelReply(notesSpec()));
    const outcome = await generateInitialAppSpec({ prompt, baseSpec, provider, remoteReady: true, callModel });

    expect(outcome.source).toBe('model');
    expect(outcome.spec.name).toBe('读书笔记');
    expect(callModel).toHaveBeenCalledTimes(2);
    const retryMessages = callModel.mock.calls[1]?.[1]?.messages ?? [];
    expect(retryMessages.at(-1)?.content).toContain('previous output was rejected');
    expect(callModel.mock.calls[1]?.[1]?.maxTokens).toBeGreaterThan(callModel.mock.calls[0]?.[1]?.maxTokens ?? 0);
  });

  it('falls back to the deterministic baseline when schema validation keeps failing', async () => {
    const invalid = { ...notesSpec(), pages: [{ id: 'p', title: 'P', slug: 'home', blocks: [{ id: 'b', type: 'rawHtml' }] }] };
    const callModel = fakeModel(modelReply(invalid));
    const outcome = await generateInitialAppSpec({ prompt, baseSpec, provider, remoteReady: true, callModel });

    expect(outcome.source).toBe('deterministic');
    expect(outcome.spec).toBe(baseSpec);
    expect(outcome.fallbackReason).toContain('schema validation');
    expect(outcome.fallbackReason).not.toContain(provider.apiKey);
    expect(callModel).toHaveBeenCalledTimes(2);
  });

  it('falls back when the semantic validator finds a dangling entity reference', async () => {
    const callModel = fakeModel(modelReply(notesSpec({ entities: [] })));
    const outcome = await generateInitialAppSpec({ prompt, baseSpec, provider, remoteReady: true, callModel });
    expect(outcome.source).toBe('deterministic');
    expect(outcome.spec).toBe(baseSpec);
    expect(outcome.fallbackReason).toContain('semantic validation');
  });

  it('does not call the model when remote readiness is false', async () => {
    const callModel = fakeModel(modelReply(notesSpec()));
    const outcome = await generateInitialAppSpec({ prompt, baseSpec, provider, remoteReady: false, callModel });
    expect(outcome.source).toBe('deterministic');
    expect(outcome.spec).toBe(baseSpec);
    expect(outcome.fallbackReason).toBeUndefined();
    expect(callModel).not.toHaveBeenCalled();
  });

  it('redacts provider keys from thrown model errors', async () => {
    const callModel = fakeModel(new Error(`upstream rejected key ${provider.apiKey}`));
    const outcome = await generateInitialAppSpec({ prompt, baseSpec, provider, remoteReady: true, callModel });
    expect(outcome.source).toBe('deterministic');
    expect(outcome.fallbackReason).toContain('[redacted]');
    expect(outcome.fallbackReason).not.toContain(provider.apiKey);
  });
});

describe('generateEditedAppSpec', () => {
  const currentSpec = createTemplateSpec('crm');

  it('applies a validated model AppSpec patch', async () => {
    const next = notesSpec();
    const callModel = fakeModel(modelReply({
      changed: true,
      reply: '已把应用改成读书笔记，并添加书籍表与表单。',
      operations: ['Add Book entity', 'Add books page'],
      spec: next,
    }));
    const outcome = await generateEditedAppSpec({
      currentSpec,
      instruction: '把应用改造成读书笔记应用',
      provider,
      remoteReady: true,
      callModel,
    });

    expect(outcome.changed).toBe(true);
    expect(outcome.source).toBe('model');
    expect(outcome.spec.name).toBe('读书笔记');
    expect(outcome.reply).toContain('读书笔记');
    expect(outcome.operations).toEqual([
      { type: 'chat', detail: 'Add Book entity' },
      { type: 'chat', detail: 'Add books page' },
    ]);
    const payload = JSON.parse(String(callModel.mock.calls[0]?.[1]?.messages[1]?.content));
    expect(payload.instruction).toContain('读书笔记');
    expect(payload.currentSpec.name).toBe('Acme 客户 CRM');
    expect(callModel.mock.calls[0]?.[1]?.messages[0]?.content).toContain('changed');
  });

  it('falls back to deterministic applyChatEdit when model edit output is invalid', async () => {
    const callModel = fakeModel(modelReply('broken json'));
    const outcome = await generateEditedAppSpec({
      currentSpec,
      instruction: '把主题改成绿色',
      provider,
      remoteReady: true,
      callModel,
    });

    expect(outcome.source).toBe('deterministic');
    expect(outcome.changed).toBe(true);
    expect(outcome.spec.theme.primaryColor).toBe('#059669');
    expect(outcome.operations.some((op) => (op as { type?: string }).type === 'theme')).toBe(true);
    expect(outcome.fallbackReason).toBeTruthy();
    expect(callModel).toHaveBeenCalledTimes(2);
  });

  it('keeps a conversational model reply when neither model nor deterministic edit changes the spec', async () => {
    const callModel = fakeModel(modelReply({ changed: false, reply: '你好！这个应用目前不需要修改。', operations: [] }));
    const outcome = await generateEditedAppSpec({
      currentSpec,
      instruction: '你好，介绍一下这个应用',
      provider,
      remoteReady: true,
      callModel,
    });

    expect(outcome.changed).toBe(false);
    expect(outcome.source).toBe('model');
    expect(outcome.reply).toContain('你好');
    expect(outcome.spec).toBe(currentSpec);
  });

  it('prefers a concrete deterministic edit when the model claims no change', async () => {
    const callModel = fakeModel(modelReply({ changed: false, reply: 'Nothing to do.' }));
    const outcome = await generateEditedAppSpec({
      currentSpec,
      instruction: '把主题色改成绿色',
      provider,
      remoteReady: true,
      callModel,
    });

    expect(outcome.changed).toBe(true);
    expect(outcome.source).toBe('deterministic');
    expect(outcome.spec.theme.primaryColor).toBe('#059669');
  });

  it('treats an identical model spec as unchanged rather than creating a no-op version', async () => {
    const callModel = fakeModel(modelReply({ changed: true, reply: 'Done', spec: structuredClone(currentSpec) }));
    const outcome = await generateEditedAppSpec({
      currentSpec,
      instruction: '整理一下页面',
      provider,
      remoteReady: true,
      callModel,
    });
    expect(outcome.changed).toBe(false);
    expect(outcome.source).toBe('model');
  });

  it('uses deterministic edits without calling the model when remote readiness is false', async () => {
    const callModel = fakeModel(modelReply({ changed: true, spec: notesSpec() }));
    const outcome = await generateEditedAppSpec({
      currentSpec,
      instruction: '把主标题改成 Customer clarity',
      provider,
      remoteReady: false,
      callModel,
    });
    expect(outcome.source).toBe('deterministic');
    expect(outcome.changed).toBe(true);
    expect(callModel).not.toHaveBeenCalled();
    const hero = outcome.spec.pages.flatMap((page) => page.blocks).find((block) => block.type === 'hero');
    expect(hero?.title).toBe('Customer clarity');
  });
});
