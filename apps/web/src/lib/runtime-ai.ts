import type { AppSpec, EntityField, EntitySpec } from './types';
import type { DataScope } from './queries';
import { api } from './api';

/**
 * Web-side mirror of the shared runtime-ai derivation. The web app consumes the
 * normalized view-model AppSpec (which preserves raw `entities`), and does not
 * depend on @atomkit/shared, so the small pure derivation lives here. Keep the
 * rules in sync with packages/shared/src/runtime-ai.ts.
 */

export type AiActionKind = 'summarize' | 'classify';

export interface AiAction {
  id: string;
  kind: AiActionKind;
  entity: string;
  sourceField: string;
  targetField?: string;
  label: string;
}

export interface AiConfig {
  enabled: boolean;
  assistant: boolean;
  actions: AiAction[];
}

export interface AiResult {
  engine: 'model' | 'local';
  text: string;
  value?: string;
  lowConfidence?: boolean;
  model?: string | null;
  quota?: { remainingRequests?: number; remainingTokens?: number };
}

export interface AiActionBody {
  action: 'summarize' | 'classify' | 'assistant';
  entity?: string;
  sourceField?: string;
  targetField?: string;
  text?: string;
  question?: string;
  records?: Array<Record<string, unknown>>;
}

const LONG_TEXT_HINT = /(备注|描述|内容|简介|摘要|详情|说明|意见|反馈|notes?|description|content|summary|details?|message|bio|body)/i;

function isLongTextField(field: EntityField): boolean {
  if (field.type === 'textarea') return true;
  if (field.type !== 'text') return false;
  return LONG_TEXT_HINT.test(`${field.name} ${field.label}`);
}

function scoreSourceField(field: EntityField): number | null {
  if (field.type === 'textarea') return 0;
  if (field.type === 'text' && LONG_TEXT_HINT.test(`${field.name} ${field.label}`)) return 1;
  if (field.type === 'text') return 2;
  return null;
}

function pickSourceField(entity: EntitySpec, exclude?: string): EntityField | undefined {
  let best: EntityField | undefined;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const field of entity.fields ?? []) {
    if (exclude && field.name === exclude) continue;
    const score = scoreSourceField(field);
    if (score === null || score >= bestScore) continue;
    best = field;
    bestScore = score;
  }
  return best;
}

function readAiPolicy(spec: AppSpec): { enabled?: boolean; assistant?: boolean } {
  const policy = (spec as unknown as { ai?: unknown }).ai;
  if (!policy || typeof policy !== 'object') return {};
  return policy as { enabled?: boolean; assistant?: boolean };
}

export function deriveAiConfig(spec: AppSpec): AiConfig {
  const policy = readAiPolicy(spec);
  const enabled = policy.enabled !== false;
  const assistant = policy.assistant !== false;
  if (!enabled) return { enabled: false, assistant, actions: [] };

  const actions: AiAction[] = [];
  const seen = new Set<string>();
  const push = (action: AiAction): void => {
    if (seen.has(action.id)) return;
    seen.add(action.id);
    actions.push(action);
  };

  for (const entity of spec.entities ?? []) {
    const longSource = (entity.fields ?? []).find((field) => isLongTextField(field));
    if (longSource) {
      const otherTextarea = (entity.fields ?? []).find(
        (field) => field.type === 'textarea' && field.name !== longSource.name,
      );
      push({
        id: `${entity.name}.summarize.${longSource.name}`,
        kind: 'summarize',
        entity: entity.name,
        sourceField: longSource.name,
        ...(otherTextarea ? { targetField: otherTextarea.name } : {}),
        label: 'AI 摘要',
      });
    }

    for (const field of entity.fields ?? []) {
      if (field.type !== 'select') continue;
      const options = field.options ?? [];
      if (options.length < 2 || options.length > 8) continue;
      const source = pickSourceField(entity, field.name);
      if (!source) continue;
      push({
        id: `${entity.name}.classify.${source.name}.${field.name}`,
        kind: 'classify',
        entity: entity.name,
        sourceField: source.name,
        targetField: field.name,
        label: 'AI 智能分类',
      });
    }
  }

  return { enabled, assistant, actions };
}

/** Find the field-level action rendered next to a form field. */
export function findFieldAiAction(config: AiConfig, entityName: string, field: EntityField): AiAction | undefined {
  if (field.type === 'select') {
    return config.actions.find(
      (action) => action.kind === 'classify' && action.entity === entityName && action.targetField === field.name,
    );
  }
  if (field.type === 'textarea' || field.type === 'text') {
    return config.actions.find(
      (action) => action.kind === 'summarize' && action.entity === entityName && action.sourceField === field.name,
    );
  }
  return undefined;
}

export function aiEndpointSupported(scope: DataScope | null): scope is Extract<DataScope, { kind: 'project' | 'public' }> {
  return Boolean(scope && (scope.kind === 'project' || scope.kind === 'public'));
}

/** Dispatch an AI action through the scope-appropriate server proxy. */
export async function runScopeAiAction(scope: DataScope, body: AiActionBody): Promise<AiResult> {
  if (scope.kind === 'project') return api.runProjectAiAction(scope.projectId, body);
  if (scope.kind === 'public') return api.runPublicAiAction(scope.slug, body);
  throw new Error('AI actions are not available in template preview.');
}
