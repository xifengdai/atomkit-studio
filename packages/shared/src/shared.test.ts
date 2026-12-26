import { describe, expect, it } from 'vitest';
import {
  TEMPLATES,
  applyChatEdit,
  buildVirtualFiles,
  createTemplateSpec,
  diffAppSpec,
  generateInitialSpec,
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
});
