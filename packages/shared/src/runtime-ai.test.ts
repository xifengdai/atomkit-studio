import { describe, expect, it } from 'vitest';
import type { AppSpec, EntityDef } from './app-spec.js';
import { matchRuntimeAiAction, resolveRuntimeAiConfig } from './runtime-ai.js';

function specWith(entities: EntityDef[], ai?: AppSpec['ai']): AppSpec {
  return {
    schemaVersion: '1.0',
    name: 'AI Spec',
    description: 'spec for tests',
    theme: { mode: 'light', primaryColor: '#4f46e5', radius: 12 },
    navigation: { brand: 'AI Spec', items: [] },
    pages: [{ id: 'home', title: 'Home', slug: 'home', blocks: [{ id: 'b1', type: 'hero' }] }],
    entities,
    ...(ai ? { ai } : {}),
  };
}

const noteEntity: EntityDef = {
  name: 'Note',
  label: '笔记',
  fields: [
    { name: 'title', label: '标题', type: 'text' },
    { name: 'content', label: '正文内容', type: 'textarea' },
    { name: 'category', label: '分类', type: 'select', options: ['工作', '生活', '灵感'] },
  ],
};

describe('resolveRuntimeAiConfig', () => {
  it('returns no actions for entities without usable text fields', () => {
    const config = resolveRuntimeAiConfig(specWith([
      { name: 'Counter', label: '计数', fields: [{ name: 'count', label: '数量', type: 'number' }] },
    ]));
    expect(config.enabled).toBe(true);
    expect(config.assistant).toBe(true);
    expect(config.actions).toEqual([]);
  });

  it('derives summarize and classify from textarea + select', () => {
    const config = resolveRuntimeAiConfig(specWith([noteEntity]));
    const kinds = config.actions.map((action) => action.id);
    expect(kinds).toContain('Note.summarize.content');
    expect(kinds).toContain('Note.classify.content.category');

    const summarize = config.actions.find((action) => action.kind === 'summarize');
    expect(summarize?.targetField).toBeUndefined();
    const classify = config.actions.find((action) => action.kind === 'classify');
    expect(classify).toMatchObject({ entity: 'Note', sourceField: 'content', targetField: 'category' });
  });

  it('uses the other textarea as the summarize adopt target when two exist', () => {
    const entity: EntityDef = {
      name: 'Article',
      label: '文章',
      fields: [
        { name: 'body', label: '正文', type: 'textarea' },
        { name: 'summary', label: '摘要', type: 'textarea' },
      ],
    };
    const config = resolveRuntimeAiConfig(specWith([entity]));
    const summarize = config.actions.find((action) => action.kind === 'summarize');
    expect(summarize?.sourceField).toBe('body');
    expect(summarize?.targetField).toBe('summary');
  });

  it('disables every action when ai.enabled is false', () => {
    const config = resolveRuntimeAiConfig(specWith([noteEntity], { enabled: false }));
    expect(config.enabled).toBe(false);
    expect(config.actions).toEqual([]);
  });

  it('defaults to enabled for legacy specs without an ai key', () => {
    const legacy = specWith([noteEntity]);
    delete legacy.ai;
    const config = resolveRuntimeAiConfig(legacy);
    expect(config.enabled).toBe(true);
    expect(config.actions.length).toBeGreaterThan(0);
  });

  it('respects assistant=false independently and stays id-stable across calls', () => {
    const config = resolveRuntimeAiConfig(specWith([noteEntity], { assistant: false }));
    expect(config.assistant).toBe(false);
    expect(config.actions.length).toBeGreaterThan(0);

    const second = resolveRuntimeAiConfig(specWith([noteEntity], { assistant: false }));
    expect(second.actions.map((action) => action.id)).toEqual(config.actions.map((action) => action.id));
  });

  it('deduplicates multiple selects and skips selects outside the 2-8 option bound', () => {
    const entity: EntityDef = {
      name: 'Ticket',
      label: '工单',
      fields: [
        { name: 'description', label: '问题描述', type: 'textarea' },
        { name: 'priority', label: '优先级', type: 'select', options: ['P0', 'P1', 'P2'] },
        { name: 'channel', label: '渠道', type: 'select', options: ['Web', 'Phone', 'Email'] },
        { name: 'tiny', label: '单选项', type: 'select', options: ['Only'] },
      ],
    };
    const config = resolveRuntimeAiConfig(specWith([entity, entity]));
    const classifyTargets = config.actions
      .filter((action) => action.kind === 'classify')
      .map((action) => action.targetField)
      .sort();
    expect(classifyTargets).toEqual(['channel', 'priority']);
  });

  it('matches incoming request coordinates and ignores assistant', () => {
    const config = resolveRuntimeAiConfig(specWith([noteEntity]));
    const matched = matchRuntimeAiAction(config, {
      action: 'classify',
      entity: 'Note',
      sourceField: 'content',
      targetField: 'category',
    });
    expect(matched?.id).toBe('Note.classify.content.category');

    expect(matchRuntimeAiAction(config, { action: 'assistant' })).toBeUndefined();
    expect(matchRuntimeAiAction(config, {
      action: 'classify',
      entity: 'Note',
      sourceField: 'title',
      targetField: 'category',
    })).toBeUndefined();
  });
});
