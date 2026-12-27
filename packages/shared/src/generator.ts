import type { AppSpec, Block, FieldDef } from './app-spec.js';
import { createTemplateSpec, getTemplateMeta, type TemplateId } from './templates.js';
import {
  defaultDemandAppName,
  detectDemandKind,
  synthesizeDemandSpec,
  type DemandKind,
} from './demand-synthesis.js';

export interface PromptAnalysis {
  /** Preset template used as the base, or null when the spec was synthesized from demand. */
  templateId: TemplateId | null;
  appName: string;
  primaryColor?: string;
  mode?: 'light' | 'dark';
  radius?: number;
  intent: string;
  detectedKeywords: string[];
  /** Demand-synthesis kind when the prompt drove spec generation instead of a preset template. */
  demandKind?: DemandKind;
}

export interface SelectionContext {
  pageId?: string;
  blockId?: string;
  fieldPath?: string;
  entityName?: string;
  patch?: Record<string, unknown>;
}

export interface EditOperation {
  type: 'theme' | 'copy' | 'block-add' | 'block-update' | 'field-add' | 'selection-patch' | 'fallback-note';
  target?: string;
  detail: string;
}

export interface EditResult {
  spec: AppSpec;
  changed: boolean;
  intent: string;
  reply: string;
  operations: EditOperation[];
}

const COLOR_WORDS: Array<{ words: string[]; color: string }> = [
  { words: ['蓝色', '深蓝', 'blue', 'navy'], color: '#2563eb' },
  { words: ['绿色', '翠绿', '墨绿', 'green', 'emerald'], color: '#059669' },
  { words: ['青绿', '青色', 'teal', 'cyan'], color: '#0891b2' },
  { words: ['紫色', 'violet', 'purple'], color: '#7c3aed' },
  { words: ['橙色', '橘色', 'orange', 'amber'], color: '#ea580c' },
  { words: ['粉色', '玫红', 'pink', 'magenta'], color: '#db2777' },
  { words: ['红色', 'red', 'crimson'], color: '#dc2626' },
  { words: ['棕色', '咖啡', 'brown', 'coffee'], color: '#92400e' },
  { words: ['黑色', '黑白', 'black', 'mono'], color: '#111827' },
];

function includesAny(text: string, words: string[]): string | undefined {
  return words.find((word) => text.includes(word.toLowerCase()));
}

function extractQuotedName(prompt: string): string | undefined {
  const patterns = [
    /(?:called|named|name\s+is|app\s+name\s+is|叫(?:做)?|名为?|名称是)\s*[“"'‘’]([^”"'‘’]{2,60})[”"'‘’]/i,
    /[“"'‘’]([^”"'‘’]{2,60})[”"'‘’]\s*(?:app|application|应用|系统|平台|官网)?/i,
  ];
  for (const pattern of patterns) {
    const match = prompt.match(pattern);
    const value = match?.[1]?.trim();
    if (value && !/^(crm|cafe|website|app|application|系统|应用)$/i.test(value)) return value;
  }
  return undefined;
}

export function detectTemplate(prompt: string): TemplateId {
  const text = prompt.toLowerCase();
  const scores: Array<{ id: TemplateId; score: number }> = [
    { id: 'crm', score: 0 },
    { id: 'cafe', score: 0 },
    { id: 'tasks', score: 0 },
    { id: 'feedback', score: 0 },
    { id: 'landing', score: 0 },
  ];
  const score = (id: TemplateId, points: number): void => {
    const item = scores.find((entry) => entry.id === id);
    if (item) item.score += points;
  };

  if (includesAny(text, ['crm', 'customer relationship', 'customer', 'contact', 'sales pipeline', 'lead', '客户', '销售', '线索', '联系人'])) score('crm', 3);
  if (includesAny(text, ['deal', 'pipeline', 'follow-up', '跟进', '商机'])) score('crm', 2);
  if (includesAny(text, ['cafe', 'coffee', 'restaurant', 'bakery', 'booking', 'reservation', 'table', '咖啡', '餐厅', '饭馆', '订座', '预约', '门店'])) score('cafe', 3);
  if (includesAny(text, ['menu', 'brunch', '菜单', '点餐'])) score('cafe', 2);
  if (includesAny(text, ['task', 'todo', 'to-do', 'kanban', 'project management', '任务', '待办', '看板', '项目管理'])) score('tasks', 3);
  if (includesAny(text, ['feedback', 'survey', 'review', 'rating', 'nps', '反馈', '调研', '评价', '评分'])) score('feedback', 3);
  if (includesAny(text, ['landing page', 'waitlist', 'saas', 'product website', '官网', '落地页', '产品网站', '宣传页'])) score('landing', 3);
  if (includesAny(text, ['website', 'web app', 'application', '应用', '网站', '系统', '平台'])) score('landing', 1);

  const winner = scores.sort((a, b) => b.score - a.score)[0];
  return winner && winner.score > 0 ? winner.id : 'landing';
}

export function analyzePrompt(prompt: string, requestedTemplate?: string, requestedName?: string): PromptAnalysis {
  const text = prompt.toLowerCase();
  // Only a known preset template id overrides prompt detection; unknown ids
  // (for example a starter card id) fall back to analyzing the prompt itself.
  const explicitTemplate = requestedTemplate && getTemplateMeta(requestedTemplate)
    ? (requestedTemplate as TemplateId)
    : undefined;
  const demandKind = explicitTemplate ? undefined : detectDemandKind(prompt) ?? undefined;
  const templateId = explicitTemplate ?? (demandKind ? null : detectTemplate(prompt));
  const fallbackNames: Record<TemplateId, string> = {
    crm: 'Acme 客户 CRM',
    cafe: '海港咖啡馆',
    tasks: 'Flow 任务看板',
    feedback: 'Loop 反馈板',
    landing: 'Nova 发布页',
  };
  const defaultName = templateId ? fallbackNames[templateId] : defaultDemandAppName(demandKind ?? 'game2048');
  const base: PromptAnalysis = {
    templateId,
    appName: requestedName?.trim() || extractQuotedName(prompt) || defaultName,
    intent: prompt.trim().slice(0, 240),
    detectedKeywords: [],
    ...(demandKind ? { demandKind } : {}),
  };

  for (const { words, color } of COLOR_WORDS) {
    const hit = includesAny(text, words);
    if (!hit) continue;
    const mode = text.includes('dark') || text.includes('深色') || text.includes('暗色') || color === '#111827' ? 'dark' : undefined;
    const radius = text.includes('rounded') || text.includes('圆润') ? 24 : text.includes('sharp') || text.includes('紧凑圆角') ? 8 : undefined;
    return {
      ...base,
      primaryColor: color,
      ...(mode ? { mode } : {}),
      ...(radius !== undefined ? { radius } : {}),
      detectedKeywords: [hit],
    };
  }
  return base;
}

export interface GenerateInitialSpecInput {
  prompt: string;
  name?: string;
  templateId?: string;
}

export function generateInitialSpec(input: GenerateInitialSpecInput): { spec: AppSpec; analysis: PromptAnalysis } {
  const analysis = analyzePrompt(input.prompt, input.templateId, input.name);
  let spec: AppSpec;
  if (analysis.templateId) {
    spec = createTemplateSpec(analysis.templateId, analysis.appName);
    spec.id = `spec_${analysis.templateId}_${Date.now().toString(36)}`;
  } else {
    const kind = analysis.demandKind ?? 'game2048';
    spec = synthesizeDemandSpec(kind, {
      prompt: input.prompt,
      appName: analysis.appName,
      ...(analysis.primaryColor ? { primaryColor: analysis.primaryColor } : {}),
      ...(analysis.mode ? { mode: analysis.mode } : {}),
      ...(analysis.radius !== undefined ? { radius: analysis.radius } : {}),
    });
    spec.id = `spec_${kind}_${Date.now().toString(36)}`;
  }
  spec.description = input.prompt.trim().slice(0, 220) || spec.description;
  if (analysis.primaryColor) spec.theme.primaryColor = analysis.primaryColor;
  if (analysis.mode) spec.theme.mode = analysis.mode;
  if (analysis.radius !== undefined) spec.theme.radius = analysis.radius;
  return { spec, analysis };
}

function findFirstHero(spec: AppSpec): Block | undefined {
  for (const page of spec.pages) {
    const hero = page.blocks.find((block) => block.type === 'hero');
    if (hero) return hero;
  }
  return undefined;
}

function findBlock(spec: AppSpec, blockId?: string): { pageIndex: number; blockIndex: number; block: Block } | undefined {
  if (!blockId) return undefined;
  for (let pageIndex = 0; pageIndex < spec.pages.length; pageIndex += 1) {
    const page = spec.pages[pageIndex];
    for (let blockIndex = 0; blockIndex < page.blocks.length; blockIndex += 1) {
      if (page.blocks[blockIndex].id === blockId) return { pageIndex, blockIndex, block: page.blocks[blockIndex] };
    }
  }
  return undefined;
}

function extractAfterKeywords(text: string, keywords: string[]): string | undefined {
  for (const keyword of keywords) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`${escaped}\\s*(?:改为|改成|更新为|设置为|变成|是|为|:|：)?\\s*[“"'‘’]?([^“”"'‘’\\n。；;，,]{2,120})[”"'‘’]?`, 'i');
    const match = text.match(pattern);
    const value = match?.[1]?.trim();
    if (value && !/^(?:蓝色|绿色|紫色|橙色|粉色|红色|深色|浅色|dark|light|blue|green|purple|orange|pink|red)$/i.test(value)) return value;
  }
  return undefined;
}

function parseFieldInstruction(text: string, spec: AppSpec): { entityName: string; field: FieldDef } | undefined {
  const english = text.match(/add\s+(?:a\s+)?([a-z][a-zA-Z0-9_]*)\s+field\s+(?:called\s+)?([a-z][a-zA-Z0-9_]*)\s+to\s+([A-Za-z][A-Za-z0-9_]*)/i);
  if (english) {
    const [, type, fieldName, entityName] = english;
    const entity = spec.entities.find((item) => item.name.toLowerCase() === entityName.toLowerCase());
    if (entity) {
      return { entityName: entity.name, field: { name: fieldName, label: fieldName, type: (type.toLowerCase() as FieldDef['type']) ?? 'text' } };
    }
  }
  const chinese = text.match(/(?:给|为)\s*([一-龥A-Za-z]+?)\s*(?:实体|模型|表)?\s*(?:增加|新增|添加)\s*(?:一个)?\s*([A-Za-z][A-Za-z0-9_]*)\s*字段/);
  if (chinese) {
    const [, entityLabel, fieldName] = chinese;
    const entity = spec.entities.find((item) => item.label.includes(entityLabel) || item.name.toLowerCase() === entityLabel.toLowerCase());
    if (entity) return { entityName: entity.name, field: { name: fieldName, label: fieldName, type: 'text' } };
  }
  return undefined;
}

function applySelectionPatch(spec: AppSpec, selection: SelectionContext | undefined, operations: EditOperation[]): boolean {
  if (!selection?.blockId || !selection.patch) return false;
  const found = findBlock(spec, selection.blockId);
  if (!found) return false;
  const patch = selection.patch;
  if (patch.style && typeof patch.style === 'object') {
    found.block.style = { ...(found.block.style ?? {}), ...(patch.style as Record<string, unknown>) };
  }
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'style' || key === 'id' || key === 'type') continue;
    (found.block as Record<string, unknown>)[key] = value;
  }
  operations.push({ type: 'selection-patch', target: selection.blockId, detail: 'Applied visual editor semantic patch.' });
  return true;
}

export function applyChatEdit(previous: AppSpec, rawInstruction: string, selection?: SelectionContext): EditResult {
  const spec = structuredClone(previous);
  const instruction = rawInstruction.trim();
  const text = instruction.toLowerCase();
  const operations: EditOperation[] = [];
  let changed = applySelectionPatch(spec, selection, operations);

  for (const { words, color } of COLOR_WORDS) {
    if (words.some((word) => text.includes(word))) {
      spec.theme.primaryColor = color;
      changed = true;
      operations.push({ type: 'theme', target: 'theme.primaryColor', detail: `Set primary color to ${color}.` });
      break;
    }
  }

  if (text.includes('dark mode') || text.includes('深色模式') || text.includes('暗色模式')) {
    spec.theme.mode = 'dark';
    changed = true;
    operations.push({ type: 'theme', target: 'theme.mode', detail: 'Enabled dark mode.' });
  }
  if (text.includes('light mode') || text.includes('浅色模式')) {
    spec.theme.mode = 'light';
    changed = true;
    operations.push({ type: 'theme', target: 'theme.mode', detail: 'Enabled light mode.' });
  }
  if (text.includes('rounded') || text.includes('圆润') || text.includes('大圆角')) {
    spec.theme.radius = 24;
    changed = true;
    operations.push({ type: 'theme', target: 'theme.radius', detail: 'Increased corner radius.' });
  }
  if (text.includes('sharp') || text.includes('小圆角') || text.includes('紧凑圆角')) {
    spec.theme.radius = 8;
    changed = true;
    operations.push({ type: 'theme', target: 'theme.radius', detail: 'Reduced corner radius.' });
  }

  const appName = extractAfterKeywords(instruction, ['应用名称', '网站名称', '品牌名称', 'app name', 'application name', 'brand name']);
  if (appName) {
    spec.name = appName;
    spec.navigation.brand = appName;
    changed = true;
    operations.push({ type: 'copy', target: 'name', detail: `Renamed application to ${appName}.` });
  }

  const heroTitle = extractAfterKeywords(instruction, ['主标题', '首页标题', 'hero title', 'headline', '标题']);
  if (heroTitle) {
    const hero = findFirstHero(spec);
    if (hero) {
      hero.title = heroTitle;
      changed = true;
      operations.push({ type: 'copy', target: 'hero.title', detail: 'Updated hero title.' });
    }
  }

  const subtitle = extractAfterKeywords(instruction, ['副标题', 'subtitle', 'description']);
  if (subtitle) {
    const hero = findFirstHero(spec);
    if (hero) {
      hero.subtitle = subtitle;
      spec.description = subtitle;
      changed = true;
      operations.push({ type: 'copy', target: 'hero.subtitle', detail: 'Updated subtitle.' });
    }
  }

  const fieldInstruction = parseFieldInstruction(instruction, spec);
  if (fieldInstruction) {
    const entity = spec.entities.find((item) => item.name === fieldInstruction.entityName);
    if (entity && !entity.fields.some((field) => field.name === fieldInstruction.field.name)) {
      entity.fields.push(fieldInstruction.field);
      changed = true;
      operations.push({ type: 'field-add', target: entity.name, detail: `Added ${fieldInstruction.field.name} field.` });
    }
  }

  if (/(add|create|增加|新增|添加).{0,20}\bfaq\b|常见问题/i.test(instruction)) {
    const firstPage = spec.pages[0];
    if (firstPage && !firstPage.blocks.some((block) => block.type === 'faq')) {
      firstPage.blocks.push({
        id: `faq_${Date.now().toString(36)}`,
        type: 'faq',
        title: 'Frequently asked questions',
        items: [{ question: 'What changed in this version?', answer: instruction.slice(0, 240) }],
      });
      changed = true;
      operations.push({ type: 'block-add', target: 'faq', detail: 'Added an FAQ block.' });
    }
  }

  const reply = operations.length
    ? `Applied ${operations.length} semantic change${operations.length === 1 ? '' : 's'} and created a new immutable version.`
    : 'No compatible AppSpec change was detected; the current version remains unchanged.';

  return { spec, changed, intent: instruction.slice(0, 240), reply, operations };
}
