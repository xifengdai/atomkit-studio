import type { AppSpec, EntityDef, FieldDef } from './app-spec.js';

/**
 * Runtime AI Assist shared contract.
 *
 * The server derives the *allowed* AI actions deterministically from an
 * AppSpec; both the server routes and the web runtime rely on these types so a
 * client can never request an action the published spec did not expose.
 */

export type RuntimeAiActionKind = 'summarize' | 'classify';

export type RuntimeAiEngine = 'model' | 'local';

export interface RuntimeAiAction {
  /** Stable id: `${entity}.${kind}.${sourceField}` (+ target for classify). */
  id: string;
  kind: RuntimeAiActionKind;
  entity: string;
  sourceField: string;
  targetField?: string;
  /** Default zh-CN display label; the web runtime still routes it through i18n. */
  label: string;
}

export interface RuntimeAiConfig {
  enabled: boolean;
  assistant: boolean;
  actions: RuntimeAiAction[];
}

export interface RuntimeAiUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface RuntimeAiResultDTO {
  engine: RuntimeAiEngine;
  text: string;
  /** Structured suggestion for classify actions (must be one of the select options). */
  value?: string;
  lowConfidence?: boolean;
  model?: string | null;
  usage?: RuntimeAiUsage;
}

export interface RuntimeAiActionRequest {
  action: 'summarize' | 'classify' | 'assistant';
  entity?: string;
  sourceField?: string;
  targetField?: string;
  /** Source text for summarize/classify when the client already holds the field value. */
  text?: string;
  question?: string;
  /** Optional bounded record context for the assistant. */
  records?: Array<Record<string, unknown>>;
}

const LONG_TEXT_HINT = /(备注|描述|内容|简介|摘要|详情|说明|意见|反馈|notes?|description|content|summary|details?|message|bio|body)/i;

function isLongTextField(field: FieldDef): boolean {
  if (field.type === 'textarea') return true;
  if (field.type !== 'text') return false;
  return LONG_TEXT_HINT.test(`${field.name} ${field.label}`);
}

/**
 * Rank candidate source fields for an entity. Textareas win, then text-like
 * fields whose name/label signals long prose, then any plain text field.
 * Lower score wins.
 */
function scoreSourceField(field: FieldDef): number | null {
  if (field.type === 'textarea') return 0;
  if (field.type === 'text' && LONG_TEXT_HINT.test(`${field.name} ${field.label}`)) return 1;
  if (field.type === 'text') return 2;
  return null;
}

function pickSourceField(entity: EntityDef, exclude?: string): FieldDef | undefined {
  let best: FieldDef | undefined;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const field of entity.fields) {
    if (exclude && field.name === exclude) continue;
    const score = scoreSourceField(field);
    if (score === null) continue;
    if (score < bestScore) {
      best = field;
      bestScore = score;
    }
  }
  return best;
}

function findField(entity: EntityDef | undefined, name: string | undefined): FieldDef | undefined {
  if (!entity || !name) return undefined;
  return entity.fields.find((field) => field.name === name);
}

/**
 * Derive the AI actions an AppSpec safely exposes.
 *
 * - summarize: at most one per entity, sourced from a long-text field; when a
 *   *different* textarea exists it becomes the adopt target.
 * - classify: one per bounded select (2-8 options) with an available text source.
 *
 * The function is pure and never throws for a schema-valid spec.
 */
export function resolveRuntimeAiConfig(spec: AppSpec): RuntimeAiConfig {
  const enabled = spec.ai?.enabled !== false;
  const assistant = spec.ai?.assistant !== false;
  if (!enabled) return { enabled: false, assistant, actions: [] };

  const actions: RuntimeAiAction[] = [];
  const seen = new Set<string>();

  const push = (action: RuntimeAiAction): void => {
    if (seen.has(action.id)) return;
    seen.add(action.id);
    actions.push(action);
  };

  for (const entity of spec.entities ?? []) {
    const longSource = entity.fields.find((field) => isLongTextField(field));

    if (longSource) {
      const otherTextarea = entity.fields.find(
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

    for (const field of entity.fields) {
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

/** Find the derived action matching an incoming request's entity/field coordinates. */
export function matchRuntimeAiAction(
  config: RuntimeAiConfig,
  request: Pick<RuntimeAiActionRequest, 'action' | 'entity' | 'sourceField' | 'targetField'>,
): RuntimeAiAction | undefined {
  if (request.action === 'assistant') return undefined;
  return config.actions.find((candidate) => {
    if (candidate.kind !== request.action) return false;
    if (request.entity && candidate.entity !== request.entity) return false;
    if (request.sourceField && candidate.sourceField !== request.sourceField) return false;
    if (request.targetField !== undefined && candidate.targetField !== request.targetField) return false;
    return true;
  });
}

/** Resolve a select field's allowed options from a spec. */
export function findSelectOptions(spec: AppSpec, entityName: string, fieldName: string): string[] | undefined {
  const entity = spec.entities?.find((item) => item.name === entityName);
  return findField(entity, fieldName)?.options;
}
