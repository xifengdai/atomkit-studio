import { z } from 'zod';

export const VERSION_SOURCES = ['initial', 'import', 'chat', 'theme', 'restore', 'remix', 'manual'] as const;
export type VersionSource = (typeof VERSION_SOURCES)[number];

export const SUMMARY_STATUSES = ['pending', 'ready', 'failed', 'skipped'] as const;
export type SummaryStatus = (typeof SUMMARY_STATUSES)[number];

export interface VersionThemeDiff {
  modeChanged?: boolean;
  modeFrom?: string;
  modeTo?: string;
  primaryColorChanged?: boolean;
  primaryColorFrom?: string;
  primaryColorTo?: string;
  radiusChanged?: boolean;
  radiusFrom?: number;
  radiusTo?: number;
  fontChanged?: boolean;
  fontFrom?: string;
  fontTo?: string;
}

export interface VersionChangeSummary {
  intent?: string;
  diff: {
    appNameChanged?: boolean;
    descriptionChanged?: boolean;
    theme?: VersionThemeDiff;
    pagesAdded?: string[];
    pagesRemoved?: string[];
    blocksAdded?: string[];
    blocksRemoved?: string[];
    blocksChanged?: string[];
    entitiesAdded?: string[];
    entitiesRemoved?: string[];
    fieldsAdded?: string[];
    fieldsRemoved?: string[];
    copyPathsChanged?: string[];
  };
  highlights: string[];
  filesChanged: string[];
  stats?: {
    pages: number;
    blocks: number;
    entities: number;
    fields: number;
  };
}

export type VersionSummary = VersionSummaryDTO;

export interface VersionSummaryDTO {
  id: string;
  projectId: string;
  versionNumber: number;
  label: string;
  title: string | null;
  description: string | null;
  summary: string | null;
  aiSummary: string | null;
  summaryStatus: SummaryStatus;
  summaryProvider: string | null;
  summaryModel: string | null;
  summaryGeneratedAt: string | null;
  changeSummary: VersionChangeSummary | null;
  tag: string | null;
  thumbnail: { kind: 'skeleton' | 'url'; value: string } | null;
  creator: {
    kind: 'agent' | 'user' | 'system';
    displayName: string;
    agentRole?: string;
  };
  source: VersionSource;
  parentVersionId: string | null;
  restorable: boolean;
  artifactKind?: 'appspec' | 'code';
  codeBuildStatus?: 'none' | 'built' | 'failed';
  spec?: unknown;
  createdAt: string;
}

export const VersionPatchSchema = z.object({
  title: z.string().min(1).max(180).optional(),
  description: z.string().max(1200).optional(),
  tag: z.string().max(80).optional(),
  label: z.string().max(120).optional(),
});
export type VersionPatchInput = z.infer<typeof VersionPatchSchema>;

export function blockLabel(type: string): string {
  const labels: Record<string, string> = {
    navbar: 'Navigation',
    hero: 'Hero',
    features: 'Features',
    stats: 'Stats',
    entityTable: 'Data table',
    recordForm: 'Record form',
    cards: 'Cards',
    chart: 'Chart',
    faq: 'FAQ',
    cta: 'Call to action',
    footer: 'Footer',
    richText: 'Rich text',
    game2048: '2048 game',
  };
  return labels[type] ?? type;
}

const COLOR_NAMES: Record<string, string> = {
  '#2563eb': 'blue',
  '#059669': 'green',
  '#0891b2': 'cyan',
  '#7c3aed': 'violet',
  '#ea580c': 'orange',
  '#db2777': 'pink',
  '#dc2626': 'red',
  '#92400e': 'brown',
  '#111827': 'near-black',
  '#0f766e': 'teal',
  '#b45309': 'amber',
};

function describeColor(value: unknown): string {
  if (typeof value !== 'string' || !value) return 'unset color';
  const normalized = value.toLowerCase();
  const name = COLOR_NAMES[normalized];
  return name ? `${name} (${normalized})` : normalized;
}

function blockSignature(block: Record<string, unknown>): string {
  const { id: _id, ...rest } = block;
  return JSON.stringify(rest);
}

function collectCopyPaths(value: unknown, basePath: string, output: string[], depth = 0): void {
  if (depth > 5 || output.length >= 24) return;
  if (typeof value === 'string') {
    if (value.trim() && /title|subtitle|label|content|question|answer|body|text|eyebrow|message/i.test(basePath)) {
      output.push(basePath);
    }
    return;
  }
  if (Array.isArray(value)) {
    value.slice(0, 12).forEach((item, index) => collectCopyPaths(item, `${basePath}[${index}]`, output, depth + 1));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      collectCopyPaths(child, basePath ? `${basePath}.${key}` : key, output, depth + 1);
    }
  }
}

export function diffAppSpec(previous: unknown, next: unknown): VersionChangeSummary {
  const prev = (previous ?? {}) as Record<string, any>;
  const curr = (next ?? {}) as Record<string, any>;
  const diff: VersionChangeSummary['diff'] = {};
  const highlights: string[] = [];

  if (prev.name !== curr.name) {
    diff.appNameChanged = true;
    highlights.push(`Application renamed to “${curr.name ?? 'Untitled'}”.`);
  }
  if (prev.description !== curr.description) diff.descriptionChanged = true;

  if (JSON.stringify(prev.theme ?? {}) !== JSON.stringify(curr.theme ?? {})) {
    const themeDiff: VersionThemeDiff = {
      modeChanged: prev.theme?.mode !== curr.theme?.mode,
      modeFrom: prev.theme?.mode,
      modeTo: curr.theme?.mode,
      primaryColorChanged: prev.theme?.primaryColor !== curr.theme?.primaryColor,
      primaryColorFrom: prev.theme?.primaryColor,
      primaryColorTo: curr.theme?.primaryColor,
      radiusChanged: prev.theme?.radius !== curr.theme?.radius,
      radiusFrom: prev.theme?.radius,
      radiusTo: curr.theme?.radius,
      fontChanged: prev.theme?.font !== curr.theme?.font,
      fontFrom: prev.theme?.font,
      fontTo: curr.theme?.font,
    };
    diff.theme = themeDiff;

    if (themeDiff.modeChanged) {
      highlights.push(`Color mode changed from ${themeDiff.modeFrom ?? 'default'} to ${themeDiff.modeTo ?? 'default'}.`);
    }
    if (themeDiff.primaryColorChanged) {
      highlights.push(`Primary color changed from ${describeColor(themeDiff.primaryColorFrom)} to ${describeColor(themeDiff.primaryColorTo)}.`);
    }
    if (themeDiff.radiusChanged) {
      highlights.push(`Corner radius changed from ${themeDiff.radiusFrom ?? 'default'} to ${themeDiff.radiusTo ?? 'default'}px.`);
    }
    if (themeDiff.fontChanged) {
      highlights.push(`Font family changed from ${themeDiff.fontFrom ?? 'default'} to ${themeDiff.fontTo ?? 'default'}.`);
    }
    if (highlights.length === 0) highlights.push('Visual theme tokens were updated.');
  }

  const prevPages = new Map<string, any>((prev.pages ?? []).map((page: any) => [page.id, page]));
  const nextPages = new Map<string, any>((curr.pages ?? []).map((page: any) => [page.id, page]));
  const pagesAdded: string[] = [];
  const pagesRemoved: string[] = [];
  const blocksAdded: string[] = [];
  const blocksRemoved: string[] = [];
  const blocksChanged: string[] = [];
  const copyPathsChanged: string[] = [];

  for (const page of curr.pages ?? []) {
    if (!prevPages.has(page.id)) {
      pagesAdded.push(page.title);
      highlights.push(`Added page “${page.title}”.`);
    }
    const oldPage = prevPages.get(page.id);
    const oldBlocks = new Map<string, any>((oldPage?.blocks ?? []).map((block: any) => [block.id, block]));
    for (const block of page.blocks ?? []) {
      const oldBlock = oldBlocks.get(block.id);
      if (!oldBlock) {
        blocksAdded.push(`${page.title} · ${blockLabel(block.type)}`);
        highlights.push(`Added ${blockLabel(block.type)} to “${page.title}”.`);
      } else if (blockSignature(oldBlock) !== blockSignature(block)) {
        blocksChanged.push(`${page.title} · ${blockLabel(block.type)}`);
        const changedCopyPaths: string[] = [];
        collectCopyPaths(block, `${page.slug}.${block.id}`, changedCopyPaths, 0);
        if (changedCopyPaths.length > 0) copyPathsChanged.push(...changedCopyPaths.slice(0, 4));
      }
    }
  }

  for (const page of prev.pages ?? []) {
    if (!nextPages.has(page.id)) pagesRemoved.push(page.title);
    const newPage = nextPages.get(page.id);
    const newBlockIds = new Set((newPage?.blocks ?? []).map((block: any) => block.id));
    for (const block of page.blocks ?? []) {
      if (!newBlockIds.has(block.id)) blocksRemoved.push(`${page.title} · ${blockLabel(block.type)}`);
    }
  }

  const prevEntities = new Map<string, any>((prev.entities ?? []).map((entity: any) => [entity.name, entity]));
  const nextEntities = new Map<string, any>((curr.entities ?? []).map((entity: any) => [entity.name, entity]));
  const entitiesAdded: string[] = [];
  const entitiesRemoved: string[] = [];
  const fieldsAdded: string[] = [];
  const fieldsRemoved: string[] = [];

  for (const entity of curr.entities ?? []) {
    if (!prevEntities.has(entity.name)) {
      entitiesAdded.push(entity.label ?? entity.name);
      highlights.push(`Added ${entity.label ?? entity.name} data model.`);
    }
    const oldEntity = prevEntities.get(entity.name);
    const oldFields = new Set((oldEntity?.fields ?? []).map((field: any) => field.name));
    const newFields = new Set((entity.fields ?? []).map((field: any) => field.name));
    for (const field of entity.fields ?? []) {
      if (!oldFields.has(field.name)) fieldsAdded.push(`${entity.label ?? entity.name}.${field.label ?? field.name}`);
    }
    for (const field of oldEntity?.fields ?? []) {
      if (!newFields.has(field.name)) fieldsRemoved.push(`${entity.label ?? entity.name}.${field.label ?? field.name}`);
    }
  }
  for (const entity of prev.entities ?? []) {
    if (!nextEntities.has(entity.name)) entitiesRemoved.push(entity.label ?? entity.name);
  }

  if (pagesAdded.length) diff.pagesAdded = pagesAdded;
  if (pagesRemoved.length) diff.pagesRemoved = pagesRemoved;
  if (blocksAdded.length) diff.blocksAdded = blocksAdded;
  if (blocksRemoved.length) diff.blocksRemoved = blocksRemoved;
  if (blocksChanged.length) diff.blocksChanged = [...new Set(blocksChanged)];
  if (entitiesAdded.length) diff.entitiesAdded = entitiesAdded;
  if (entitiesRemoved.length) diff.entitiesRemoved = entitiesRemoved;
  if (fieldsAdded.length) diff.fieldsAdded = fieldsAdded;
  if (fieldsRemoved.length) diff.fieldsRemoved = fieldsRemoved;
  if (copyPathsChanged.length) diff.copyPathsChanged = [...new Set(copyPathsChanged)].slice(0, 12);

  if (highlights.length === 0) highlights.push('Refined AppSpec configuration without structural changes.');

  const filesChanged = ['app.spec.json', 'manifest.json'];
  if (blocksAdded.length || blocksChanged.length) filesChanged.push('generated/content.site.ts', 'theme.css');
  if (entitiesAdded.length || fieldsAdded.length) filesChanged.push('database-schema.sql', 'api-contract.json');

  return {
    intent: undefined,
    diff,
    highlights: highlights.slice(0, 8),
    filesChanged: [...new Set(filesChanged)],
    stats: {
      pages: curr.pages?.length ?? 0,
      blocks: (curr.pages ?? []).reduce((total: number, page: any) => total + (page.blocks?.length ?? 0), 0),
      entities: curr.entities?.length ?? 0,
      fields: (curr.entities ?? []).reduce((total: number, entity: any) => total + (entity.fields?.length ?? 0), 0),
    },
  };
}

export function summarizeDeterministic(input: {
  previousSpec?: unknown;
  nextSpec: unknown;
  source: VersionSource;
  intent?: string;
}): { title: string; description: string; changeSummary: VersionChangeSummary; summary: string } {
  const changeSummary = diffAppSpec(input.previousSpec ?? {}, input.nextSpec);
  if (input.intent) changeSummary.intent = input.intent;
  const spec = input.nextSpec as { name?: string; description?: string };
  const primary = changeSummary.highlights[0] ?? 'Updated application';
  const sourceLabel: Record<VersionSource, string> = {
    initial: 'Initial generated version',
    import: 'Imported AppSpec',
    chat: 'Chat refinement',
    theme: 'Theme update',
    restore: 'Restored version',
    remix: 'Remixed application',
    manual: 'Manual update',
  };
  const title = input.intent?.trim().slice(0, 72) || primary.replace(/[“"]/g, '').replace(/\.$/, '');
  const description = `${sourceLabel[input.source]} for ${spec.name ?? 'application'}. ${primary}`;
  const summary = [
    input.intent ? `Requested change: ${input.intent}` : sourceLabel[input.source],
    ...changeSummary.highlights.map((item) => `- ${item}`),
    `Artifacts: ${changeSummary.filesChanged.join(', ')}.`,
  ].join('\n');
  return { title, description, changeSummary, summary };
}
