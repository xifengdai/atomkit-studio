import { describe, expect, it, vi } from 'vitest';
import type { AppSpec } from '@atomkit/shared';
import type { ResolvedProvider } from './provider-service.js';
import {
  buildRuntimeAiMessages,
  executeRuntimeAi,
  localAssistant,
  localClassify,
  localSummarize,
  sanitizeRecords,
  type RuntimeAiModelCall,
} from './runtime-ai-service.js';

const spec: AppSpec = {
  schemaVersion: '1.0',
  name: '笔记应用',
  description: 'test',
  theme: { mode: 'light', primaryColor: '#4f46e5', radius: 12 },
  navigation: { brand: '笔记', items: [] },
  pages: [{ id: 'home', title: '首页', slug: 'home', blocks: [{ id: 'b1', type: 'hero' }] }],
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
};

const provider: ResolvedProvider = {
  id: 'ark-agent-plan',
  kind: 'ark-agent-plan',
  protocol: 'openai',
  label: 'Ark',
  baseUrl: 'https://ark.example.test/api/plan/v3',
  model: 'ark-code-latest',
  apiKey: 'ark-test-secret',
  source: 'env',
  capabilities: { chat: true, structuredJson: true, toolCalling: true, usage: true },
};

describe('local AI engines', () => {
  it('summarizes by keeping the first complete sentences and handling empty text', () => {
    const summary = localSummarize('第一句话很重要。第二句话补充细节。第三句应该被丢弃因为摘要只保留前两句。');
    expect(summary).toContain('第一句话很重要');
    expect(summary).toContain('第二句话补充细节');
    expect(summary).not.toContain('第三句');
    expect(localSummarize('   ')).toBe('没有可摘要的文本内容。');
  });

  it('classifies against options with keyword overlap and flags no-match', () => {
    expect(localClassify('今天要完成季度工作汇报', ['工作', '生活', '灵感']).value).toBe('工作');
    const unknown = localClassify('zzz qqq', ['工作', '生活']);
    expect(unknown.value).toBe('工作');
    expect(unknown.lowConfidence).toBe(true);
  });

  it('answers from bounded record context deterministically', () => {
    const answer = localAssistant('有多少记录', [
      { id: '1', title: '周报', category: '工作' },
      { id: '2', title: '买菜', category: '生活' },
    ]);
    expect(answer).toContain('2 条记录');
    expect(answer).toContain('周报');
    expect(localAssistant('问题', [])).toContain('还没有可引用的记录');
  });

  it('sanitizes record count and per-record size', () => {
    const records = Array.from({ length: 30 }, (_, index) => ({ id: `r${index}`, big: 'x'.repeat(5000) }));
    const clean = sanitizeRecords(records, 5);
    expect(clean).toHaveLength(5);
    expect(JSON.stringify(clean[0]).length).toBeLessThanOrEqual(2100);
  });

  it('builds bounded messages for each action', () => {
    const messages = buildRuntimeAiMessages({
      action: 'classify',
      spec,
      entity: 'Note',
      targetField: 'category',
      text: '工作安排',
      remoteEnabled: false,
      provider,
    });
    expect(messages[0]?.content).toContain('JSON');
    expect(messages[1]?.content).toContain('工作');
  });
});

describe('executeRuntimeAi', () => {
  it('uses the local engine immediately when remote is disabled', async () => {
    const callModel = vi.fn();
    const result = await executeRuntimeAi({
      action: 'summarize',
      spec,
      entity: 'Note',
      sourceField: 'content',
      text: '这是第一段内容。还有第二句补充。',
      remoteEnabled: false,
      provider,
      callModel,
    });
    expect(result.engine).toBe('local');
    expect(result.text).toContain('第一段');
    expect(callModel).not.toHaveBeenCalled();
  });

  it('returns validated model JSON for classify', async () => {
    const callModel = vi.fn<RuntimeAiModelCall>(async () => ({
      content: '{"value":"生活"}',
      model: 'ark-code-latest',
      usage: { promptTokens: 10, completionTokens: 4, totalTokens: 14 },
    }));
    const result = await executeRuntimeAi({
      action: 'classify',
      spec,
      entity: 'Note',
      sourceField: 'content',
      targetField: 'category',
      text: '周末买菜做饭',
      remoteEnabled: true,
      provider,
      callModel,
    });
    expect(result.engine).toBe('model');
    expect(result.value).toBe('生活');
    expect(result.usage?.totalTokens).toBe(14);
    expect(callModel.mock.calls[0]?.[1]?.responseJson).toBe(true);
  });

  it('falls back to local classify when the model returns an out-of-options value', async () => {
    const callModel = vi.fn(async () => ({ content: '{"value":"不存在的分类"}' }));
    const result = await executeRuntimeAi({
      action: 'classify',
      spec,
      entity: 'Note',
      sourceField: 'content',
      targetField: 'category',
      text: '工作会议',
      remoteEnabled: true,
      provider,
      callModel,
    });
    expect(result.engine).toBe('local');
    expect(result.value).toBe('工作');
  });

  it('degrades to local output when the model call throws', async () => {
    const callModel = vi.fn(async () => {
      throw new Error('boom');
    });
    const result = await executeRuntimeAi({
      action: 'summarize',
      spec,
      entity: 'Note',
      sourceField: 'content',
      text: '本地兜底句子。第二句。',
      remoteEnabled: true,
      provider,
      callModel,
    });
    expect(result.engine).toBe('local');
    expect(result.text).toContain('本地兜底');
  });

  it('runs the assistant remotely and returns model prose', async () => {
    const callModel = vi.fn(async () => ({ content: '共有一条工作笔记。' }));
    const result = await executeRuntimeAi({
      action: 'assistant',
      spec,
      question: '有什么记录？',
      records: [{ title: '周报' }],
      remoteEnabled: true,
      provider,
      callModel,
    });
    expect(result.engine).toBe('model');
    expect(result.text).toContain('工作笔记');
  });
});
