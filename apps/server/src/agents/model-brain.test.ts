import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResolvedProvider } from '../services/provider-service.js';
import { callChatCompletion } from '../services/provider-service.js';
import { generateBrainTurn } from './model-brain.js';

vi.mock('../services/provider-service.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/provider-service.js')>();
  return { ...actual, callChatCompletion: vi.fn() };
});

const mockedCallChatCompletion = vi.mocked(callChatCompletion);

const provider: ResolvedProvider = {
  id: 'ark-agent-plan',
  kind: 'ark-agent-plan',
  protocol: 'openai',
  label: 'Volcengine Ark · Agent Plan',
  baseUrl: 'https://ark.example.test/api/plan/v3',
  model: 'ark-code-latest',
  apiKey: 'ark-test-secret',
  source: 'env',
  capabilities: { chat: true, structuredJson: true, toolCalling: true, usage: true },
};

const baseInput = {
  role: 'emma' as const,
  stage: 'product-scope-proposal',
  instruction: 'Act as Emma and propose a concise product scope.',
  prompt: '做一个最简单的待办清单',
  context: { mode: 'initial' as const },
};

beforeEach(() => {
  mockedCallChatCompletion.mockReset();
});

describe('generateBrainTurn reasoning-model token budget', () => {
  it('floors small call-site maxTokens so hidden reasoning cannot exhaust the budget', async () => {
    mockedCallChatCompletion.mockResolvedValueOnce({
      content: '这是一段足够长的真实模型提案内容，超过最小可用长度。',
      model: 'ark-code-latest',
      usage: { promptTokens: 166, completionTokens: 520, totalTokens: 686 },
    });

    await generateBrainTurn(provider, { ...baseInput, maxTokens: 360 });

    expect(mockedCallChatCompletion).toHaveBeenCalledTimes(1);
    const request = mockedCallChatCompletion.mock.calls[0]?.[1];
    expect(request?.maxTokens).toBeGreaterThanOrEqual(1200);
    expect(request?.disableReasoning).toBe(true);
  });

  it('retries once with a larger budget when the first completion is empty due to finish_reason=length', async () => {
    mockedCallChatCompletion
      .mockResolvedValueOnce({
        content: '',
        model: 'ark-code-latest',
        raw: { choices: [{ finish_reason: 'length' }] },
        usage: { promptTokens: 166, completionTokens: 360, totalTokens: 526 },
      })
      .mockResolvedValueOnce({
        content: '扩容重试后返回的完整提案内容，长度超过十二个字符。',
        model: 'ark-code-latest',
        usage: { promptTokens: 166, completionTokens: 700, totalTokens: 866 },
      });

    const result = await generateBrainTurn(provider, { ...baseInput, maxTokens: 360 });

    expect(mockedCallChatCompletion).toHaveBeenCalledTimes(2);
    const firstBudget = mockedCallChatCompletion.mock.calls[0]?.[1]?.maxTokens ?? 0;
    const secondBudget = mockedCallChatCompletion.mock.calls[1]?.[1]?.maxTokens ?? 0;
    expect(secondBudget).toBeGreaterThan(firstBudget);
    expect(result.content).toContain('扩容重试');
  });

  it('throws the stable fallback reason after the retry still returns unusable content', async () => {
    mockedCallChatCompletion.mockResolvedValue({
      content: '   ',
      model: 'ark-code-latest',
      raw: { choices: [{ finish_reason: 'length' }] },
    });

    await expect(generateBrainTurn(provider, baseInput)).rejects.toThrow(
      'Model Brain returned an empty or unusable agent turn',
    );
    expect(mockedCallChatCompletion).toHaveBeenCalledTimes(2);
  });

  it('injects the role pre-mounted skills into the system prompt', async () => {
    mockedCallChatCompletion.mockResolvedValueOnce({
      content: '这是一段足够长的前端实现说明，包含已验证的技能指导。',
      model: 'ark-code-latest',
      usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
    });

    await generateBrainTurn(provider, { ...baseInput, role: 'alex', stage: 'single-agent-build' });

    const request = mockedCallChatCompletion.mock.calls[0]?.[1];
    const system = String(request?.messages[0]?.content ?? '');
    expect(system).toContain('Pre-mounted Agent Skills');
    expect(system).toContain('Mounted skill: frontend-design');
    expect(system).toContain('Mounted skill: theme-factory');
  });

  it('does not call the remote provider when no API key is configured', async () => {
    const keylessProvider: ResolvedProvider = { ...provider, apiKey: undefined, source: 'fallback' };

    await expect(generateBrainTurn(keylessProvider, baseInput)).rejects.toThrow();
    expect(mockedCallChatCompletion).not.toHaveBeenCalled();
  });
});
