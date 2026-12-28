import { describe, expect, it } from 'vitest';
import {
  TEMPLATES,
  applyChatEdit,
  buildVirtualFiles,
  createTemplateSpec,
  detectDemandKind,
  diffAppSpec,
  generateInitialSpec,
  getSeedRecords,
  summarizeDeterministic,
  validateAppSpec,
} from './index.js';

describe('AppSpec templates and validation', () => {
  it.each(TEMPLATES.map((template) => template.id))('template %s produces a valid AppSpec', (templateId) => {
    const spec = createTemplateSpec(templateId);
    const result = validateAppSpec(spec);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(spec.pages.length).toBeGreaterThan(0);
    expect(spec.entities.length).toBeGreaterThan(0);
  });

  it('generates a CRM spec from natural language', () => {
    const { spec, analysis } = generateInitialSpec({ prompt: 'Build a customer CRM for sales follow-up with contacts and deals', name: 'Test CRM' });
    expect(analysis.templateId).toBe('crm');
    expect(spec.name).toBe('Test CRM');
    expect(spec.entities.map((entity) => entity.name)).toContain('Contact');
    expect(validateAppSpec(spec).valid).toBe(true);
  });

  it('rejects CTA links to missing pages or missing anchor blocks and accepts valid ones', () => {
    const danglingAnchor = createTemplateSpec('landing');
    const heroAnchor = danglingAnchor.pages[0].blocks.find((block) => block.type === 'hero')!;
    heroAnchor.primaryCta = { label: '开始挑战', href: '#sudoku-board' };
    const anchorResult = validateAppSpec(danglingAnchor);
    expect(anchorResult.valid).toBe(false);
    expect(anchorResult.errors.some((error) => error.message.includes('#sudoku-board'))).toBe(true);

    const danglingPage = createTemplateSpec('landing');
    const heroPage = danglingPage.pages[0].blocks.find((block) => block.type === 'hero')!;
    heroPage.primaryCta = { label: '去不存在页', pageId: 'page_missing' };
    const pageResult = validateAppSpec(danglingPage);
    expect(pageResult.valid).toBe(false);
    expect(pageResult.errors.some((error) => error.message.includes('page_missing'))).toBe(true);

    const modelAnchorAction = createTemplateSpec('landing');
    const heroAction = modelAnchorAction.pages[0].blocks.find((block) => block.type === 'hero')!;
    heroAction.primaryCta = { label: '锚点', action: { type: 'anchor', target: '#features_landing' } };
    expect(validateAppSpec(modelAnchorAction).valid).toBe(true);

    const validAnchor = createTemplateSpec('landing');
    const heroValid = validAnchor.pages[0].blocks.find((block) => block.type === 'hero')!;
    heroValid.primaryCta = { label: '查看特性', href: '#features_landing' };
    expect(validateAppSpec(validAnchor).valid).toBe(true);
  });
});

describe('demand-driven spec synthesis', () => {
  const prompt2048 = '请使用 React 生成一个可直接运行的 2048 小游戏，支持方向键移动、相同数字合并、分数统计和重新开始，并提供可交互的预览。';

  it('synthesizes a playable 2048 AppSpec from the prompt instead of a preset template', () => {
    expect(detectDemandKind(prompt2048)).toBe('game2048');
    const { spec, analysis } = generateInitialSpec({ prompt: prompt2048 });
    expect(analysis.templateId).toBeNull();
    expect(analysis.demandKind).toBe('game2048');
    expect(spec.name).toBe('2048 小游戏');
    expect(spec.name).not.toBe('Nova 发布页');
    expect(spec.templateId).toBeUndefined();

    const blocks = spec.pages.flatMap((page) => page.blocks);
    expect(blocks.some((block) => block.type === 'game2048')).toBe(true);
    expect(spec.entities.map((entity) => entity.name)).toContain('Score');
    expect(blocks.some((block) => block.type === 'entityTable')).toBe(true);

    const features = blocks.find((block) => block.id === 'features_game')?.items as Array<{ title: string }>;
    expect(features.map((item) => item.title)).toEqual(['方向键移动', '相同数字合并', '分数统计', '重新开始']);
    expect(validateAppSpec(spec).valid).toBe(true);
  });

  it('reflects only the requirements and visual choices present in the prompt', () => {
    const { spec } = generateInitialSpec({
      prompt: '做一个深色橙色主题的 2048 数字合并小游戏，名叫 "数字合并挑战"',
    });
    expect(spec.name).toBe('数字合并挑战');
    expect(spec.theme.mode).toBe('dark');
    expect(spec.theme.primaryColor.toLowerCase()).toBe('#ea580c');
    const features = spec.pages.flatMap((page) => page.blocks).find((block) => block.id === 'features_game')?.items as Array<{ title: string }>;
    expect(features.map((item) => item.title)).toEqual(['相同数字合并']);
    expect(validateAppSpec(spec).valid).toBe(true);
  });

  it('keeps preset template detection intact and ignores unknown template ids', () => {
    const { spec, analysis } = generateInitialSpec({
      prompt: '请生成一个客户跟进 CRM，包含联系人与商机管理。',
      templateId: 'unknown-starter-id',
    });
    expect(analysis.templateId).toBe('crm');
    expect(spec.templateId).toBe('crm');
    expect(spec.entities.map((entity) => entity.name)).toContain('Contact');
  });

  it('still prefers an explicit known template when the caller selects one', () => {
    const { spec, analysis } = generateInitialSpec({ prompt: prompt2048, templateId: 'landing' });
    expect(analysis.templateId).toBe('landing');
    expect(spec.templateId).toBe('landing');
  });
});

describe('deterministic chat edits and version summaries', () => {
  it('applies theme and headline edits immutably', () => {
    const before = createTemplateSpec('crm');
    const beforeJson = JSON.stringify(before);
    const result = applyChatEdit(before, '把主题改成绿色，并把主标题改成 Customer clarity');
    expect(result.changed).toBe(true);
    expect(result.spec.theme.primaryColor.toLowerCase()).toBe('#059669');
    const hero = result.spec.pages.flatMap((page) => page.blocks).find((block) => block.type === 'hero');
    expect(hero?.title).toBe('Customer clarity');
    expect(JSON.stringify(before)).toBe(beforeJson);
  });

  it('records a semantic field addition', () => {
    const before = createTemplateSpec('crm');
    const result = applyChatEdit(before, 'add a text field called referralSource to Contact');
    const contact = result.spec.entities.find((entity) => entity.name === 'Contact');
    expect(contact?.fields.some((field) => field.name === 'referralSource')).toBe(true);
    expect(validateAppSpec(result.spec).valid).toBe(true);
  });

  it('does not fabricate an AppSpec change for an unsupported status question', () => {
    const before = createTemplateSpec('landing');
    const beforeJson = JSON.stringify(before);
    const result = applyChatEdit(before, '当前进度');
    expect(result.changed).toBe(false);
    expect(result.operations).toEqual([]);
    expect(JSON.stringify(result.spec)).toBe(beforeJson);
  });

  it('creates a structured diff and deterministic summary', () => {
    const before = createTemplateSpec('cafe');
    const after = structuredClone(before);
    after.theme.primaryColor = '#7c3aed';
    after.pages[0].blocks.push({ id: 'faq_new', type: 'faq', items: [{ question: 'Q?', answer: 'A.' }] });
    const changeSummary = diffAppSpec(before, after);
    expect(changeSummary.diff.theme?.primaryColorChanged).toBe(true);
    expect(changeSummary.diff.blocksAdded?.join(' ')).toContain('FAQ');
    const summary = summarizeDeterministic({ previousSpec: before, nextSpec: after, source: 'chat', intent: 'Refresh cafe theme' });
    expect(summary.title).toContain('Refresh cafe theme');
    expect(summary.changeSummary.highlights.length).toBeGreaterThan(0);
    expect(summary.changeSummary.filesChanged).toContain('app.spec.json');
  });

  it('builds readable virtual code artifacts', () => {
    const spec = createTemplateSpec('tasks');
    const files = buildVirtualFiles(spec);
    expect(files.map((file) => file.path)).toEqual(expect.arrayContaining(['app.spec.json', 'database-schema.sql', 'api-contract.json', 'generated/content.site.ts', 'theme.css']));
    const specFile = files.find((file) => file.path === 'app.spec.json');
    expect(specFile?.content).toContain('Flow 任务看板');
  });

  it('starts every new project with no preloaded sample records', () => {
    for (const template of TEMPLATES) {
      const spec = createTemplateSpec(template.id);
      const seeds = getSeedRecords(spec);
      expect(Object.keys(seeds).sort()).toEqual(spec.entities.map((entity) => entity.name).sort());
      expect(Object.values(seeds).every((rows) => rows.length === 0)).toBe(true);
    }
  });
});
