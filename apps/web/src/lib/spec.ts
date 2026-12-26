import type {
  AnswerValue,
  AppBlock,
  AppSpec,
  EntitySpec,
  Interaction,
  Question,
  RecordItem,
  SelectionContext,
  VisualBlockStyle,
} from './types';

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function getString(value: unknown, key: string, fallback = ''): string {
  const record = asRecord(value);
  const candidate = record[key];
  return typeof candidate === 'string' ? candidate : fallback;
}

export function getNumber(value: unknown, key: string, fallback: number): number {
  const candidate = asRecord(value)[key];
  const number = typeof candidate === 'number' ? candidate : Number(candidate);
  return Number.isFinite(number) ? number : fallback;
}

export function getBoolean(value: unknown, key: string, fallback = false): boolean {
  const candidate = asRecord(value)[key];
  if (typeof candidate === 'boolean') return candidate;
  if (candidate === 'true') return true;
  if (candidate === 'false') return false;
  return fallback;
}

export function normalizeSpec(input: unknown): AppSpec | null {
  if (!input || typeof input !== 'object') return null;
  const root = input as Partial<AppSpec> & Record<string, unknown>;
  if (!Array.isArray(root.pages) || root.pages.length === 0) return null;

  const appInput = asRecord(root.app);
  const themeInput = asRecord(root.theme);
  const themeColors = asRecord(themeInput.colors);
  const navigationInput = asRecord(root.navigation);
  const settingsInput = asRecord(root.settings);
  const appName = getString(appInput, 'name') || getString(root, 'name', '未命名应用');
  const brandName = getString(themeInput, 'brandName')
    || getString(navigationInput, 'brand')
    || appName;
  const canonicalPrimary = getString(themeInput, 'primaryColor');
  const primaryColor = getString(themeColors, 'primary', canonicalPrimary || '#4f46e5');
  const accentColor = getString(themeColors, 'accent') || getString(themeInput, 'accentColor') || '#06b6d4';
  const rawRadius = themeInput.radius;

  const pages = root.pages
    .map((page) => {
      const pageRecord = asRecord(page);
      const slug = getString(pageRecord, 'slug');
      const blocks = asArray<AppBlock>(pageRecord.blocks).map((block) => {
        const blockRecord = asRecord(block);
        const nestedProps = asRecord(blockRecord.props);
        const props: Record<string, unknown> = { ...blockRecord, ...nestedProps };

        if (!props.entity && (props.entityName || blockRecord.entityName)) {
          props.entity = props.entityName ?? blockRecord.entityName;
        }

        const primaryCta = asRecord(props.primaryCta);
        if (Object.keys(primaryCta).length === 0) {
          const label = getString(props, 'primaryCtaLabel');
          const pageId = getString(props, 'primaryCtaPageId');
          const href = getString(props, 'primaryCtaHref');
          if (label && (pageId || href)) props.primaryCta = { label, pageId: pageId || undefined, href: href || undefined };
        }

        const secondaryCta = asRecord(props.secondaryCta);
        if (Object.keys(secondaryCta).length === 0) {
          const label = getString(props, 'secondaryCtaLabel');
          const pageId = getString(props, 'secondaryCtaPageId');
          const href = getString(props, 'secondaryCtaHref');
          if (label && (pageId || href)) props.secondaryCta = { label, pageId: pageId || undefined, href: href || undefined };
        }

        return {
          ...blockRecord,
          id: getString(blockRecord, 'id', `block-${Math.random().toString(36).slice(2, 8)}`),
          type: getString(blockRecord, 'type', 'richText'),
          props,
        } as AppBlock;
      });

      const name = getString(pageRecord, 'name') || getString(pageRecord, 'title') || '页面';
      const path = getString(pageRecord, 'path') || (slug ? `/${slug === 'home' ? '' : slug}` : '/');
      return {
        ...pageRecord,
        id: getString(pageRecord, 'id', `page-${Math.random().toString(36).slice(2, 8)}`),
        name,
        path,
        layout: getString(pageRecord, 'layout', 'default'),
        blocks,
      };
    })
    .filter((page) => page.blocks.length > 0);

  if (pages.length === 0) return null;

  const requestedDefaultPageId = getString(settingsInput, 'defaultPageId', pages[0].id);
  const defaultPageId = pages.some((page) => page.id === requestedDefaultPageId)
    ? requestedDefaultPageId
    : pages[0].id;
  const navigationItems = asArray<Record<string, unknown>>(navigationInput.items)
    .map((item) => ({
      label: getString(item, 'label') || getString(item, 'title'),
      pageId: getString(item, 'pageId'),
    }))
    .filter((item) => item.label && item.pageId && pages.some((page) => page.id === item.pageId));

  return {
    ...(root as AppSpec),
    schemaVersion: root.schemaVersion ?? '1.0',
    app: {
      ...appInput,
      name: appName,
      tagline: getString(appInput, 'tagline') || getString(root, 'tagline') || undefined,
      description: getString(appInput, 'description') || getString(root, 'description') || undefined,
      language: getString(appInput, 'language', 'zh-CN'),
      kind: getString(appInput, 'kind', 'mixed'),
      templateId: getString(appInput, 'templateId') || getString(root, 'templateId') || undefined,
    },
    theme: {
      ...themeInput,
      mode: getString(themeInput, 'mode', 'light'),
      brandName,
      primaryColor: canonicalPrimary || primaryColor,
      accentColor: getString(themeInput, 'accentColor') || accentColor,
      colors: {
        primary: primaryColor,
        accent: accentColor,
        background: getString(themeColors, 'background', '#f8fafc'),
        surface: getString(themeColors, 'surface', '#ffffff'),
        text: getString(themeColors, 'text', '#0f172a'),
      },
      fontPreset: getString(themeInput, 'fontPreset') || getString(themeInput, 'font', 'inter'),
      font: getString(themeInput, 'font') || getString(themeInput, 'fontPreset', 'inter'),
      radius: typeof rawRadius === 'number' ? rawRadius : getString(themeInput, 'radius', 'lg'),
      density: getString(themeInput, 'density', 'comfortable'),
    },
    navigation: {
      ...navigationInput,
      brand: getString(navigationInput, 'brand', brandName),
      items: navigationItems.length > 0
        ? navigationItems
        : pages.map((page) => ({ label: page.name, pageId: page.id })),
    },
    entities: asArray<EntitySpec>(root.entities),
    pages,
    settings: {
      ...settingsInput,
      defaultPageId,
      dataMode: getString(settingsInput, 'dataMode', 'server'),
      showAttribution: getBoolean(settingsInput, 'showAttribution', true),
    },
    visualOverrides: root.visualOverrides,
  };
}

export function specFromResponse(response: unknown): AppSpec | null {
  if (!response) return null;
  if (response instanceof Blob) return null;
  const record = asRecord(response);
  return normalizeSpec(record.spec ?? record.workingSpec ?? response);
}

export function getEntity(spec: AppSpec, entityName?: string): EntitySpec | undefined {
  if (!entityName) return undefined;
  return spec.entities?.find((entity) => entity.name === entityName);
}

export function getPage(spec: AppSpec, pageId?: string | null) {
  return spec.pages.find((page) => page.id === pageId) ?? spec.pages.find((page) => page.id === spec.settings?.defaultPageId) ?? spec.pages[0];
}

export function findBlock(spec: AppSpec, blockId?: string): { block: AppBlock; pageId: string } | null {
  if (!blockId) return null;
  for (const page of spec.pages) {
    const block = page.blocks.find((item) => item.id === blockId);
    if (block) return { block, pageId: page.id };
  }
  return null;
}

export function updateBlockProps(spec: AppSpec, blockId: string, patch: Record<string, unknown>): AppSpec {
  return {
    ...spec,
    pages: spec.pages.map((page) => ({
      ...page,
      blocks: page.blocks.map((block) => (block.id === blockId ? { ...block, props: { ...block.props, ...patch } } : block)),
    })),
  };
}

export function updateTheme(spec: AppSpec, patch: Partial<AppSpec['theme']>): AppSpec {
  return { ...spec, theme: { ...spec.theme, ...patch, colors: { ...spec.theme.colors, ...(patch.colors ?? {}) } } };
}

export function updateBlockVisual(spec: AppSpec, blockId: string, patch: Partial<VisualBlockStyle>): AppSpec {
  const current = findBlock(spec, blockId)?.block.visual ?? spec.visualOverrides?.[blockId] ?? {};
  const visual = { ...current, ...patch };
  return {
    ...spec,
    visualOverrides: { ...(spec.visualOverrides ?? {}), [blockId]: visual },
    pages: spec.pages.map((page) => ({
      ...page,
      blocks: page.blocks.map((block) => (block.id === blockId ? { ...block, visual: { ...block.visual, ...patch } } : block)),
    })),
  };
}

export interface SelectorPatch {
  theme?: Partial<AppSpec['theme']>;
  props?: Record<string, unknown>;
  visual?: Partial<VisualBlockStyle>;
}

export function updateSpecBySelector(spec: AppSpec, selection: SelectionContext, patch: SelectorPatch): AppSpec {
  let next = spec;
  if (patch.theme) next = updateTheme(next, patch.theme);
  if (selection.blockId && patch.props) next = updateBlockProps(next, selection.blockId, patch.props);
  if (selection.blockId && patch.visual) next = updateBlockVisual(next, selection.blockId, patch.visual);
  return next;
}

export function extractQuestions(interaction: Interaction): Question[] {
  if (Array.isArray(interaction.questions) && interaction.questions.length > 0) return interaction.questions;
  const schema = typeof interaction.schemaJson === 'string' ? safeParse(interaction.schemaJson) : interaction.schemaJson ?? interaction.schema;
  const questions = asArray<Question>(asRecord(schema).questions);
  if (questions.length > 0) return questions;
  if (interaction.prompt || interaction.title) {
    return [{ id: 'answer', title: interaction.title ?? '问题', prompt: interaction.prompt ?? interaction.title ?? '', type: 'text', required: true }];
  }
  return [];
}

export function extractAnswers(interaction: Interaction): AnswerValue[] {
  if (Array.isArray(interaction.answers)) return interaction.answers;
  const response = typeof interaction.responseJson === 'string' ? safeParse(interaction.responseJson) : interaction.responseJson ?? interaction.response;
  const record = asRecord(response);
  if (Array.isArray(record.answers)) return record.answers as AnswerValue[];
  if (record.values && typeof record.values === 'object') {
    return Object.entries(record.values as Record<string, unknown>).map(([questionId, value]) => ({
      questionId,
      value: value as AnswerValue['value'],
    }));
  }
  return [];
}

export function safeParse(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

export function normalizeRecords(response: unknown): RecordItem[] {
  if (Array.isArray(response)) return response as RecordItem[];
  const record = asRecord(response);
  return asArray<RecordItem>(record.items ?? record.data ?? record.records);
}

export function parseCountExpression(expression: string): { entity: string; field?: string; value?: string } | null {
  const match = expression.match(/^\{\{\s*([a-z0-9_-]+)\.count(?:\s*:\s*([^=}]+)=([^}]+))?\s*\}\}$/i);
  if (!match) return null;
  return { entity: match[1], field: match[2]?.trim(), value: match[3]?.trim() };
}

export function applyCountExpression(expression: unknown, records: RecordItem[]): string | null {
  if (typeof expression !== 'string') return null;
  const parsed = parseCountExpression(expression);
  if (!parsed) return null;
  const count = parsed.field && parsed.value
    ? records.filter((record) => String(record[parsed.field!] ?? '') === parsed.value).length
    : records.length;
  return String(count);
}

export function selectorLabelFromElement(element: HTMLElement): SelectionContext {
  const blockElement = element.closest<HTMLElement>('[data-block-id]');
  const fieldElement = element.closest<HTMLElement>('[data-field-path]');
  const blockId = blockElement?.dataset.blockId;
  const fieldPath = fieldElement?.dataset.fieldPath;
  const label = fieldPath ?? blockElement?.dataset.blockType ?? blockId;
  const rect = (fieldElement ?? blockElement ?? element).getBoundingClientRect();
  return {
    blockId,
    fieldPath,
    selectorLabel: label ? String(label) : undefined,
    rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
  };
}
