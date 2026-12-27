import { describe, expect, it, vi } from 'vitest';
import type { ResolvedProvider } from '../services/provider-service.js';
import { validateCodeFiles } from '../services/code-sandbox-service.js';
import {
  detectCodeRequest,
  generateCodeFiles,
  generateEditedCodeFiles,
  is2048Request,
  type CodeModelCall,
} from './code-generator.js';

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

const PROMPT_2048 = '请使用 React 生成一个可直接运行的 2048 小游戏，支持方向键移动、相同数字合并、分数统计和重新开始，并提供可交互的预览。';

function modelReply(value: unknown, model = 'ark-code-latest'): Awaited<ReturnType<CodeModelCall>> {
  return {
    content: typeof value === 'string' ? value : JSON.stringify(value),
    model,
    usage: { promptTokens: 100, completionTokens: 500, totalTokens: 600 },
  };
}

function fakeModel(...responses: Array<Awaited<ReturnType<CodeModelCall>> | Error>): ReturnType<typeof vi.fn<CodeModelCall>> {
  let index = 0;
  return vi.fn<CodeModelCall>(async () => {
    const next = responses[Math.min(index, responses.length - 1)];
    index += 1;
    if (next instanceof Error) throw next;
    return next;
  });
}

const MODEL_FILES = {
  'index.html': '<!doctype html><html><head><title>Counter</title></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
  'src/main.tsx': "import { createRoot } from 'react-dom/client';\nimport App from './App';\ncreateRoot(document.getElementById('root')!).render(<App />);",
  'src/App.tsx': "export default function App() { return <main><h1>Counter</h1></main>; }",
};

describe('code request detection', () => {
  it('detects explicit React/HTML/game requests without hijacking regular CRUD prompts', () => {
    expect(detectCodeRequest(PROMPT_2048)).toBe(true);
    expect(detectCodeRequest('请用 HTML 做一个计算器')).toBe(true);
    expect(detectCodeRequest('Build a customer follow-up CRM with contacts and deals.')).toBe(false);
    expect(detectCodeRequest('创建一个咖啡店官网，包含预订表单和菜单。')).toBe(false);
    expect(is2048Request(PROMPT_2048)).toBe(true);
    expect(is2048Request('做一个数字合并的小游戏')).toBe(true);
    expect(is2048Request('Build a CRM dashboard')).toBe(false);
  });
});

describe('generateCodeFiles', () => {
  it('uses validated model files when available', async () => {
    const callModel = fakeModel(modelReply({ name: 'Interactive Counter', files: MODEL_FILES }));
    const outcome = await generateCodeFiles({ prompt: 'Build a React counter', provider, remoteReady: true, callModel });

    expect(outcome.source).toBe('model');
    expect(outcome.model).toBe('ark-code-latest');
    expect(outcome.usage?.totalTokens).toBe(600);
    expect(outcome.appName).toBe('Interactive Counter');
    expect(outcome.files).toEqual(MODEL_FILES);
    expect(callModel).toHaveBeenCalledTimes(1);
    const request = callModel.mock.calls[0]?.[1];
    expect(request?.disableReasoning).toBe(true);
    expect(request?.messages[0]?.content).toContain('ALLOWED FILE PATHS');
    expect(request?.messages[0]?.content).toContain('Mounted skill: frontend-design');
    expect(JSON.parse(String(request?.messages[1]?.content)).requirement).toBe('Build a React counter');
  });

  it('falls back to deterministic React 2048 files offline', async () => {
    const callModel = fakeModel(modelReply({ files: MODEL_FILES }));
    const outcome = await generateCodeFiles({ prompt: PROMPT_2048, appName: '测试 2048', provider, remoteReady: false, callModel });

    expect(outcome.source).toBe('deterministic');
    expect(outcome.fallbackReason).toBeUndefined();
    expect(callModel).not.toHaveBeenCalled();
    expect(outcome.files).not.toBeNull();
    const validation = validateCodeFiles(outcome.files);
    expect(validation.ok).toBe(true);
    const files = outcome.files as Record<string, string>;
    expect(Object.keys(files).sort()).toEqual(['index.html', 'src/App.tsx', 'src/main.tsx', 'src/styles.css']);
    expect(files['index.html']).toContain('测试 2048');
    expect(files['src/App.tsx']).toContain('重新开始');
    expect(files['src/App.tsx']).toContain('2048');
    expect(files['src/App.tsx']).not.toContain('localStorage');
  });

  it('falls back to deterministic 2048 files with a redacted reason when the model output is invalid', async () => {
    const callModel = fakeModel(modelReply({ files: { 'package.json': '{}' } }));
    const outcome = await generateCodeFiles({ prompt: PROMPT_2048, provider, remoteReady: true, callModel });

    expect(outcome.source).toBe('deterministic');
    expect(outcome.fallbackReason).toContain('not allowed');
    expect(outcome.fallbackReason).not.toContain(provider.apiKey);
    expect(outcome.files?.['src/App.tsx']).toContain('重新开始');
    expect(callModel).toHaveBeenCalledTimes(2);
  });

  it('returns no files for unsupported offline non-2048 code requests', async () => {
    const outcome = await generateCodeFiles({ prompt: '请用 HTML 做一个计算器', provider, remoteReady: false });
    expect(outcome.source).toBe('deterministic');
    expect(outcome.files).toBeNull();
  });

  it('redacts provider errors in fallback reasons', async () => {
    const callModel = fakeModel(new Error(`auth failed with ${provider.apiKey}`));
    const outcome = await generateCodeFiles({ prompt: PROMPT_2048, provider, remoteReady: true, callModel });
    expect(outcome.source).toBe('deterministic');
    expect(outcome.files).not.toBeNull();
    expect(outcome.fallbackReason).toContain('[redacted]');
    expect(outcome.fallbackReason).not.toContain(provider.apiKey);
  });
});

describe('generateEditedCodeFiles', () => {
  const currentFiles = { ...MODEL_FILES };
  const updatedFiles = {
    ...MODEL_FILES,
    'src/App.tsx': "export default function App() { return <main><h1>Updated Counter</h1></main>; }",
  };

  it('applies valid model file updates', async () => {
    const callModel = fakeModel(modelReply({ changed: true, reply: 'Updated heading.', files: updatedFiles }));
    const outcome = await generateEditedCodeFiles({ instruction: 'Change heading', currentFiles, provider, remoteReady: true, callModel });

    expect(outcome.changed).toBe(true);
    expect(outcome.source).toBe('model');
    expect(outcome.files?.['src/App.tsx']).toContain('Updated Counter');
    expect(outcome.reply).toBe('Updated heading.');
    expect(callModel.mock.calls[0]?.[1]?.messages[0]?.content).toContain('COMPLETE updated file map');
  });

  it('keeps current files when the model edit is invalid or unavailable', async () => {
    const invalidModel = fakeModel(modelReply('not json'));
    const invalid = await generateEditedCodeFiles({ instruction: 'Change heading', currentFiles, provider, remoteReady: true, callModel: invalidModel });
    expect(invalid.changed).toBe(false);
    expect(invalid.files).toEqual(currentFiles);
    expect(invalid.fallbackReason).toBeTruthy();

    const offline = await generateEditedCodeFiles({ instruction: 'Change heading', currentFiles, provider, remoteReady: false });
    expect(offline.changed).toBe(false);
    expect(offline.files).toEqual(currentFiles);
  });

  it('treats identical files as unchanged', async () => {
    const callModel = fakeModel(modelReply({ changed: true, reply: 'No-op', files: currentFiles }));
    const outcome = await generateEditedCodeFiles({ instruction: 'Format files', currentFiles, provider, remoteReady: true, callModel });
    expect(outcome.changed).toBe(false);
    expect(outcome.files).toEqual(currentFiles);
  });

  it('edits large codebases file-by-file to avoid full-map output truncation', async () => {
    const updatedApp = "export default function App() { return <main><h1>大型应用已更新</h1></main>; }";
    const largeFiles = {
      ...MODEL_FILES,
      'src/App.tsx': `${'// large generated UI source padding\n'.repeat(320)}${updatedApp}`,
      'src/styles.css': 'body { margin: 0; }',
    };
    const calls: Array<{ path: string; maxTokens: number | undefined }> = [];
    const callModel = vi.fn<CodeModelCall>(async (_provider, request) => {
      const system = String(request.messages[0]?.content ?? '');
      if (system.includes('edit planner')) {
        calls.push({ path: '(plan)', maxTokens: request.maxTokens });
        return modelReply({
          summary: '已更新 App.tsx。',
          files: [
            { path: 'index.html', action: 'keep', instructions: '' },
            { path: 'src/main.tsx', action: 'keep', instructions: '' },
            { path: 'src/styles.css', action: 'keep', instructions: '' },
            { path: 'src/App.tsx', action: 'rewrite', instructions: 'Change the main heading' },
          ],
        });
      }
      const payload = JSON.parse(String(request.messages[1]?.content ?? '{}')) as { path?: string };
      const path = payload.path ?? '';
      calls.push({ path, maxTokens: request.maxTokens });
      if (path === 'src/App.tsx') {
        return modelReply({ changed: true, reply: '已更新 App.tsx。', content: updatedApp });
      }
      return modelReply({ changed: false, reply: '' });
    });

    const outcome = await generateEditedCodeFiles({
      instruction: '把主标题改掉',
      currentFiles: largeFiles,
      provider,
      remoteReady: true,
      callModel,
    });

    expect(outcome.changed).toBe(true);
    expect(outcome.source).toBe('model');
    expect(outcome.files?.['src/App.tsx']).toBe(updatedApp);
    expect(outcome.files?.['src/styles.css']).toBe('body { margin: 0; }');
    expect(outcome.changedFiles).toEqual(['src/App.tsx']);
    expect(outcome.reply).toBe('已更新 App.tsx。');
    expect(outcome.usage?.totalTokens).toBe(2 * 600);
    expect(calls[0]).toMatchObject({ path: '(plan)', maxTokens: 2500 });
    expect(calls.slice(1).map((call) => call.path)).toEqual(['src/App.tsx']);
    expect(calls[1]?.maxTokens).toBe(16000);
  });

  it('retries a truncated per-file edit once with a larger budget', async () => {
    const largeFiles = {
      ...MODEL_FILES,
      'src/App.tsx': `${'// pad\n'.repeat(1400)}export default function App() { return <main />; }`,
    };
    const attemptsByPath = new Map<string, number>();
    const callModel = vi.fn<CodeModelCall>(async (_provider, request) => {
      const system = String(request.messages[0]?.content ?? '');
      if (system.includes('edit planner')) {
        return modelReply({
          summary: 'Change layout in App.tsx',
          files: [
            { path: 'index.html', action: 'keep', instructions: '' },
            { path: 'src/main.tsx', action: 'keep', instructions: '' },
            { path: 'src/styles.css', action: 'keep', instructions: '' },
            { path: 'src/App.tsx', action: 'rewrite', instructions: 'Change layout' },
          ],
        });
      }
      const payload = JSON.parse(String(request.messages[1]?.content ?? '{}')) as { path?: string };
      const path = payload.path ?? '';
      const count = (attemptsByPath.get(path) ?? 0) + 1;
      attemptsByPath.set(path, count);
      if (path === 'src/App.tsx' && count === 1) {
        return { ...modelReply('{"changed":true,"reply":"cut off","content":"export default'), raw: { choices: [{ finish_reason: 'length' }] } };
      }
      if (path === 'src/App.tsx') {
        return modelReply({ changed: true, reply: 'retry ok', content: 'export default function App() { return <main>ok</main>; }' });
      }
      return modelReply({ changed: false, reply: '' });
    });

    const outcome = await generateEditedCodeFiles({
      instruction: 'Change layout',
      currentFiles: largeFiles,
      provider,
      remoteReady: true,
      callModel,
    });
    expect(outcome.changed).toBe(true);
    expect(outcome.files?.['src/App.tsx']).toContain('<main>ok</main>');
    expect(attemptsByPath.get('src/App.tsx')).toBe(2);
  });

  it('rejects a planned file that the model refuses to change instead of claiming success', async () => {
    const largeFiles = {
      ...MODEL_FILES,
      'src/App.tsx': `${'// pad\n'.repeat(1400)}export default function App() { return <main />; }`,
    };
    const callModel = vi.fn<CodeModelCall>(async (_provider, request) => {
      const system = String(request.messages[0]?.content ?? '');
      if (system.includes('edit planner')) {
        return modelReply({
          summary: 'Rewrite App.tsx',
          files: [
            { path: 'index.html', action: 'keep', instructions: '' },
            { path: 'src/main.tsx', action: 'keep', instructions: '' },
            { path: 'src/styles.css', action: 'keep', instructions: '' },
            { path: 'src/App.tsx', action: 'rewrite', instructions: 'Implement Subway Runner' },
          ],
        });
      }
      return modelReply({ changed: false, reply: '不需要修改' });
    });
    const outcome = await generateEditedCodeFiles({
      instruction: 'Implement the full Subway Runner brief',
      currentFiles: largeFiles,
      provider,
      remoteReady: true,
      callModel,
    });
    expect(outcome.changed).toBe(false);
    expect(outcome.fallbackReason).toContain('requires src/App.tsx to change');
    expect(outcome.files?.['src/App.tsx']).toContain('return <main />');
  });
});
