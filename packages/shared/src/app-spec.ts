import { z } from 'zod';

export const FIELD_TYPES = [
  'text',
  'textarea',
  'number',
  'email',
  'phone',
  'url',
  'date',
  'select',
  'boolean',
] as const;

export type FieldType = (typeof FIELD_TYPES)[number];

export const BLOCK_TYPES = [
  'navbar',
  'hero',
  'features',
  'stats',
  'entityTable',
  'recordForm',
  'cards',
  'chart',
  'faq',
  'cta',
  'footer',
  'richText',
  'game2048',
] as const;

export type BlockType = (typeof BLOCK_TYPES)[number];

export type FieldDef = {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  options?: string[];
  defaultValue?: string | number | boolean | null;
  helpText?: string;
};

export type EntityDef = {
  name: string;
  label: string;
  labelPlural?: string;
  icon?: string;
  description?: string;
  fields: FieldDef[];
};

export type BlockStyle = {
  radius?: number;
  background?: string;
  color?: string;
  shadow?: 'none' | 'sm' | 'md' | 'lg';
  flow?: 'horizontal' | 'vertical' | 'grid';
  padding?: 'compact' | 'normal' | 'spacious';
  align?: 'left' | 'center';
};

export type FeatureItem = { icon?: string; title: string; description: string };
export type StatItem = { label: string; value: string; hint?: string };
export type CardItem = { title: string; body: string; tag?: string; icon?: string };
export type FaqItem = { question: string; answer: string };

export type Block = {
  id: string;
  type: BlockType;
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  style?: BlockStyle;
  [key: string]: unknown;
};

export type PageDef = {
  id: string;
  title: string;
  slug: string;
  description?: string;
  blocks: Block[];
};

export type NavItem = { label: string; pageId: string; icon?: string };

export type ThemeDef = {
  mode: 'light' | 'dark';
  primaryColor: string;
  accentColor?: string;
  radius: number;
  font?: 'inter' | 'rounded' | 'serif';
  density?: 'compact' | 'comfortable';
};

export type AppSpec = {
  schemaVersion: '1.0';
  id?: string;
  name: string;
  description: string;
  templateId?: string;
  theme: ThemeDef;
  navigation: { brand: string; items: NavItem[] };
  pages: PageDef[];
  entities: EntityDef[];
  settings?: {
    language?: 'zh-CN' | 'en-US';
    publicCreation?: boolean;
    showBranding?: boolean;
    defaultPageId?: string;
    dataMode?: 'server' | 'local' | string;
    showAttribution?: boolean;
  };
  /** Optional runtime AI assist policy. Missing key means the demo defaults (enabled). */
  ai?: {
    enabled?: boolean;
    assistant?: boolean;
  };
  visualOverrides?: Record<string, BlockStyle>;
};

const idSchema = z.string().min(1).max(120);

export const FieldDefSchema = z.object({
  name: z.string().regex(/^[a-z][a-zA-Z0-9_]*$/, 'Field name must be camelCase'),
  label: z.string().min(1).max(120),
  type: z.enum(FIELD_TYPES),
  required: z.boolean().optional(),
  placeholder: z.string().max(300).optional(),
  options: z.array(z.string().min(1).max(120)).optional(),
  defaultValue: z.union([z.string(), z.number(), z.boolean(), z.null()]).optional(),
  helpText: z.string().max(500).optional(),
});

export const EntityDefSchema = z.object({
  name: z.string().regex(/^[A-Za-z][A-Za-z0-9_]*$/, 'Entity name must be a valid identifier'),
  label: z.string().min(1).max(120),
  labelPlural: z.string().max(120).optional(),
  icon: z.string().max(60).optional(),
  description: z.string().max(500).optional(),
  fields: z.array(FieldDefSchema).min(1),
});

export const VisualBlockStyleSchema = z
  .object({
    radius: z.number().min(0).max(64).optional(),
    background: z.string().max(120).optional(),
    color: z.string().max(120).optional(),
    shadow: z.enum(['none', 'sm', 'md', 'lg']).optional(),
    flow: z.enum(['horizontal', 'vertical', 'grid']).optional(),
    padding: z.enum(['compact', 'normal', 'spacious']).optional(),
    align: z.enum(['left', 'center']).optional(),
  })
  .passthrough();

export const BlockSchema = z
  .object({
    id: idSchema,
    type: z.enum(BLOCK_TYPES),
    visual: VisualBlockStyleSchema.optional(),
  })
  .passthrough();

export const PageDefSchema = z.object({
  id: idSchema,
  title: z.string().min(1).max(120),
  slug: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Page slug must be kebab-case'),
  description: z.string().max(500).optional(),
  blocks: z.array(BlockSchema).min(1),
});

export const AppSpecSchema = z.object({
  schemaVersion: z.literal('1.0'),
  id: z.string().max(120).optional(),
  name: z.string().min(1).max(160),
  description: z.string().max(1000).default(''),
  templateId: z.string().max(80).optional(),
  theme: z.object({
    mode: z.enum(['light', 'dark']),
    primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Primary color must be #rrggbb'),
    accentColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .optional(),
    radius: z.number().int().min(0).max(32),
    font: z.enum(['inter', 'rounded', 'serif']).optional(),
    density: z.enum(['compact', 'comfortable']).optional(),
  }),
  navigation: z.object({
    brand: z.string().min(1).max(160),
    items: z.array(z.object({ label: z.string().min(1).max(80), pageId: idSchema, icon: z.string().optional() })),
  }),
  pages: z.array(PageDefSchema).min(1),
  entities: z.array(EntityDefSchema),
  settings: z
    .object({
      language: z.enum(['zh-CN', 'en-US']).optional(),
      publicCreation: z.boolean().optional(),
      showBranding: z.boolean().optional(),
      defaultPageId: idSchema.optional(),
      dataMode: z.string().max(40).optional(),
      showAttribution: z.boolean().optional(),
    })
    .passthrough()
    .optional(),
  ai: z
    .object({
      enabled: z.boolean().optional(),
      assistant: z.boolean().optional(),
    })
    .optional(),
  visualOverrides: z.record(z.string(), VisualBlockStyleSchema).optional(),
});

export type SpecValidationIssue = {
  path: string;
  message: string;
  severity: 'error' | 'warning';
};

export type SpecValidationResult = {
  valid: boolean;
  errors: SpecValidationIssue[];
  warnings: SpecValidationIssue[];
};

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function validateAppSpec(input: unknown): SpecValidationResult {
  const parsed = AppSpecSchema.safeParse(input);
  const errors: SpecValidationIssue[] = [];
  const warnings: SpecValidationIssue[] = [];

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push({ path: issue.path.join('.') || 'spec', message: issue.message, severity: 'error' });
    }
    return { valid: false, errors, warnings };
  }

  const spec = parsed.data as unknown as AppSpec;
  const pageIds = new Set<string>();
  const slugs = new Set<string>();
  const entityNames = new Set<string>();
  const blockIds = new Set<string>();
  const pendingLinkChecks: Array<{ path: string; pageId?: string; anchorId?: string }> = [];

  const inspectLink = (value: unknown, linkPath: string): void => {
    const record = asRecord(value);
    if (!record) return;
    const pageId = typeof record.pageId === 'string' ? record.pageId : '';
    if (pageId) pendingLinkChecks.push({ path: `${linkPath}.pageId`, pageId });
    let href = typeof record.href === 'string' ? record.href : '';
    const action = asRecord(record.action);
    if (!href && action) {
      const actionType = typeof action.type === 'string' ? action.type : '';
      const target = typeof action.target === 'string' ? action.target : '';
      if ((actionType === 'anchor' || actionType === 'scroll' || actionType === 'scrollTo') && target) {
        href = target.startsWith('#') ? target : `#${target}`;
      }
    }
    if (href.startsWith('#') && href.length > 1) {
      pendingLinkChecks.push({ path: `${linkPath}.href`, anchorId: href.slice(1) });
    }
  };

  for (const [pageIndex, page] of spec.pages.entries()) {
    if (pageIds.has(page.id)) errors.push({ path: `pages.${pageIndex}.id`, message: `Duplicate page id: ${page.id}`, severity: 'error' });
    pageIds.add(page.id);
    if (slugs.has(page.slug)) errors.push({ path: `pages.${pageIndex}.slug`, message: `Duplicate page slug: ${page.slug}`, severity: 'error' });
    slugs.add(page.slug);

    for (const [blockIndex, block] of page.blocks.entries()) {
      const blockPath = `pages.${pageIndex}.blocks.${blockIndex}`;
      if (blockIds.has(block.id)) errors.push({ path: `${blockPath}.id`, message: `Duplicate block id: ${block.id}`, severity: 'error' });
      blockIds.add(block.id);

      const record = block as unknown as Record<string, unknown>;
      if (block.type === 'entityTable' || block.type === 'recordForm' || block.type === 'chart') {
        const entityName = String(record.entityName ?? '');
        if (!entityName) {
          errors.push({ path: `${blockPath}.entityName`, message: `${block.type} requires entityName`, severity: 'error' });
        } else if (!spec.entities.some((entity) => entity.name === entityName)) {
          errors.push({ path: `${blockPath}.entityName`, message: `Unknown entity: ${entityName}`, severity: 'error' });
        }
      }

      if (block.type === 'hero') {
        inspectLink(record.primaryCta, `${blockPath}.primaryCta`);
        inspectLink(record.secondaryCta, `${blockPath}.secondaryCta`);
      }
      if (block.type === 'cta') inspectLink(record.button, `${blockPath}.button`);
      if (block.type === 'footer' || block.type === 'navbar') {
        if (Array.isArray(record.links)) {
          record.links.forEach((link, linkIndex) => inspectLink(link, `${blockPath}.links.${linkIndex}`));
        }
      }
      const legacyPageFields: Array<[string, string]> = [
        ['primaryCtaPageId', 'primaryCta'],
        ['secondaryCtaPageId', 'secondaryCta'],
        ['targetPageId', 'button'],
        ['ctaPageId', 'cta'],
      ];
      for (const [field] of legacyPageFields) {
        const value = record[field];
        if (typeof value === 'string' && value) pendingLinkChecks.push({ path: `${blockPath}.${field}`, pageId: value });
      }

      if (block.type === 'features') {
        const items = asRecord(record)?.items;
        if (!Array.isArray(items) || items.length === 0) warnings.push({ path: blockPath, message: 'Features block has no items', severity: 'warning' });
      }
      if (block.type === 'faq') {
        const items = asRecord(record)?.items;
        if (!Array.isArray(items) || items.length === 0) warnings.push({ path: blockPath, message: 'FAQ block has no items', severity: 'warning' });
      }
    }
  }

  for (const link of pendingLinkChecks) {
    if (link.pageId && !pageIds.has(link.pageId)) {
      errors.push({ path: link.path, message: `Link points to missing page: ${link.pageId}`, severity: 'error' });
    }
    if (link.anchorId && !blockIds.has(link.anchorId)) {
      errors.push({ path: link.path, message: `Link anchor #${link.anchorId} does not match any block id`, severity: 'error' });
    }
  }

  for (const [navIndex, item] of spec.navigation.items.entries()) {
    if (!pageIds.has(item.pageId)) {
      errors.push({ path: `navigation.items.${navIndex}.pageId`, message: `Navigation points to missing page: ${item.pageId}`, severity: 'error' });
    }
  }

  for (const [entityIndex, entity] of spec.entities.entries()) {
    if (entityNames.has(entity.name)) errors.push({ path: `entities.${entityIndex}.name`, message: `Duplicate entity: ${entity.name}`, severity: 'error' });
    entityNames.add(entity.name);
    const fieldNames = new Set<string>();
    for (const [fieldIndex, field] of entity.fields.entries()) {
      if (fieldNames.has(field.name)) errors.push({ path: `entities.${entityIndex}.fields.${fieldIndex}.name`, message: `Duplicate field: ${field.name}`, severity: 'error' });
      fieldNames.add(field.name);
      if (field.type === 'select' && (!field.options || field.options.length === 0)) {
        errors.push({ path: `entities.${entityIndex}.fields.${fieldIndex}.options`, message: `Select field ${field.name} requires options`, severity: 'error' });
      }
    }
  }

  if (spec.navigation.brand.trim() !== spec.name.trim()) {
    warnings.push({ path: 'navigation.brand', message: 'Navigation brand differs from application name', severity: 'warning' });
  }

  return { valid: errors.length === 0, errors, warnings };
}

export function parseAppSpec(input: unknown): AppSpec {
  const result = validateAppSpec(input);
  if (!result.valid) {
    throw new Error(`Invalid AppSpec: ${result.errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`);
  }
  return input as AppSpec;
}
