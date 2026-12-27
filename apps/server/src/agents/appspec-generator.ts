import {
  AppSpecSchema,
  applyChatEdit,
  validateAppSpec,
  type AppSpec,
  type ChatRequestDTO,
  type ChatResponseDTO,
  type ChatUsageDTO,
  type EditOperation,
  type SelectionContext,
} from '@atomkit/shared';
import { callChatCompletion, configuredMultiAgentMode, type ResolvedProvider } from '../services/provider-service.js';
import { redactProviderError } from '../services/error-redaction.js';
import { modelBrainAvailable } from './model-brain.js';
import { buildAgentSkillsPrompt } from './agent-skills.js';

/**
 * Requirement → AppSpec generation and editing with a model.
 *
 * The model proposes a complete AppSpec (initial build) or an updated complete
 * AppSpec (edit) constrained by the same Zod + semantic validator used by the
 * deterministic generator. Any provider failure, invalid JSON, schema error or
 * semantic error falls back to the deterministic generator so a run never
 * fails because the model output was unusable.
 */

export type AppSpecGenerationSource = 'model' | 'deterministic';

export type AppSpecModelCall = (
  provider: ResolvedProvider,
  request: ChatRequestDTO,
) => Promise<Pick<ChatResponseDTO, 'content'> & Partial<Omit<ChatResponseDTO, 'content'>>>;

export interface AppSpecGenerationOutcome {
  spec: AppSpec;
  changed: boolean;
  source: AppSpecGenerationSource;
  model: string | null;
  usage?: ChatUsageDTO;
  operations: unknown[];
  reply: string;
  /** Redacted, bounded reason present only when a model attempt fell back. */
  fallbackReason?: string;
}

export interface InitialAppSpecInput {
  prompt: string;
  /** Deterministic baseline produced by generateInitialSpec(). */
  baseSpec: AppSpec;
  provider: ResolvedProvider;
  resumedAnswer?: string;
  /** Test seam / orchestrator override; defaults to configured remote readiness. */
  remoteReady?: boolean;
  callModel?: AppSpecModelCall;
}

export interface EditAppSpecInput {
  currentSpec: AppSpec;
  instruction: string;
  selection?: SelectionContext;
  provider: ResolvedProvider;
  remoteReady?: boolean;
  callModel?: AppSpecModelCall;
}

const MAX_SPEC_RESPONSE_CHARS = 80_000;
const MAX_SPEC_STRING_CHARS = 4000;
const MAX_PAGES = 8;
const MAX_BLOCKS_PER_PAGE = 24;
const MAX_TOTAL_BLOCKS = 80;
const MAX_ENTITIES = 12;
const MAX_FIELDS_PER_ENTITY = 24;
const MAX_BLOCK_ITEMS = 30;
const MAX_SELECT_OPTIONS = 30;
const MAX_REPLY_CHARS = 1200;
const MAX_OPERATIONS = 24;
const MAX_CORRECTION_HINT_CHARS = 400;

export const APP_SPEC_MODEL_MAX_TOKENS = 4200;
export const APP_SPEC_MODEL_RETRY_TOKENS = 6000;
export const APP_SPEC_MODEL_TIMEOUT_MS = 60_000;

const APP_SPEC_GUIDE = [
  'APP_SPEC_JSON_CONTRACT (schemaVersion "1.0"):',
  'Top-level keys: schemaVersion:"1.0", name (1-160 chars), description, theme { mode:"light"|"dark", primaryColor:"#rrggbb", accentColor?:"#rrggbb", radius: integer 0-32, font?:"inter"|"rounded"|"serif", density?:"compact"|"comfortable" }, navigation { brand, items:[{label,pageId,icon?}] }, pages:[{ id, title, slug (kebab-case), description?, blocks:[...] }], entities:[{ name (valid identifier), label, labelPlural?, icon?, description?, fields:[{ name (camelCase), label, type:"text"|"textarea"|"number"|"email"|"phone"|"url"|"date"|"select"|"boolean", required?, placeholder?, options? (required for select), defaultValue?, helpText? }] }], settings?:{ defaultPageId?, publicCreation?, showBranding?, showAttribution?, dataMode? }, ai?:{ enabled?, assistant? }.',
  'HARD RULES: page ids, page slugs, block ids, entity names and field names must be unique; navigation.items[].pageId, hero/cta button pageIds, redirectPageId and targetPageId must reference declared page ids; entityTable/recordForm/chart blocks MUST carry entityName referencing a declared entity; select fields MUST declare options; every page needs at least one block; use at most 8 pages, 24 blocks per page (80 total), 12 entities and 24 fields per entity; only declare entities/pages the requirement needs; do not create features unrelated to the requirement.',
  'BLOCK CATALOG (use type exactly):',
  '- hero: { id, type:"hero", eyebrow?, title, subtitle?, bullets?:string[], primaryCta?:{label,pageId|href}, secondaryCta?:{label,pageId|href} } (primaryCtaLabel + primaryCtaPageId also accepted).',
  '- features: { id, type:"features", title?, subtitle?, items:[{icon?,title,description}] }; icons: sparkles|shield|zap|users|calendar|chart|file|star|box|message.',
  '- stats: { id, type:"stats", items:[{label,value,hint?}] }; value can be text or "{{Entity.count}}".',
  '- cards: { id, type:"cards", title?, subtitle?, items:[{title,description?,badge?,meta?}] }.',
  '- entityTable: { id, type:"entityTable", entityName, title?, description?, pageSize?, searchable?, showCreate?, showRowActions? }.',
  '- recordForm: { id, type:"recordForm", entityName, title?, description?, fields?:string[], submitLabel?, successMessage?, redirectPageId? }.',
  '- chart: { id, type:"chart", entityName, title?, xField?, yField?, aggregation?:"count"|"sum"|"avg" }.',
  '- faq: { id, type:"faq", title?, items:[{question,answer}] }.',
  '- cta: { id, type:"cta", title, subtitle?, button:{label,pageId|href} }.',
  '- footer: { id, type:"footer", text?, links?:[{label,pageId|href}] }.',
  '- richText: { id, type:"richText", title?, body }.',
  '- game2048: { id, type:"game2048", title?, subtitle? } (real playable 2048 number-merge game; only use if the requirement asks for a 2048-style game).',
  'The runtime renders global navigation from navigation.items; do not add a navbar block unless truly needed.',
  'Match the user requirement language for visible UI copy. Honor explicit names, colors, features, pages, fields and domain vocabulary from the requirement. Never output HTML, CSS, JavaScript or scripts: the output is JSON data for the generic runtime.',
].join('\n');

const INITIAL_SYSTEM_PROMPT = [
  'You are AtomKit Studio\'s AppSpec architect. Convert the user requirement into one complete, valid AppSpec JSON object that fully satisfies the requirement.',
  APP_SPEC_GUIDE,
  'Return ONLY the JSON object. No Markdown fences, no commentary, no trailing text.',
].join('\n\n');

const EDIT_SYSTEM_PROMPT = [
  'You are AtomKit Studio\'s AppSpec patch architect. Apply the user instruction to the current AppSpec and return the complete updated AppSpec, preserving everything the instruction does not ask to change.',
  APP_SPEC_GUIDE,
  'Return ONLY one JSON object with this shape: { "changed": boolean, "reply": string, "operations": string[], "spec"?: <complete updated AppSpec> }. If no AppSpec change is needed, set changed=false, omit spec, and explain briefly in reply. When changed=true, spec must be the complete updated AppSpec. No Markdown fences or commentary.',
].join('\n\n');

export function isAppSpecModelReady(provider: ResolvedProvider, remoteReady?: boolean): boolean {
  if (remoteReady !== undefined) return remoteReady;
  return modelBrainAvailable(provider, configuredMultiAgentMode());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function clipText(value: unknown, max: number): string {
  if (value === undefined || value === null) return '';
  const text = typeof value === 'string' ? value : String(value);
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function clipDeepStrings(value: unknown, max: number, depth = 0): unknown {
  if (depth > 16) return null;
  if (typeof value === 'string') return value.length > max ? value.slice(0, max) : value;
  if (Array.isArray(value)) return value.map((item) => clipDeepStrings(item, max, depth + 1));
  if (isRecord(value)) {
    const output: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value)) output[key] = clipDeepStrings(child, max, depth + 1);
    return output;
  }
  return value;
}

function unwrapSpecCandidate(raw: unknown): Record<string, unknown> {
  if (!isRecord(raw)) throw new Error('Model AppSpec output was not a JSON object.');
  if (Array.isArray(raw.pages)) return raw;
  if (isRecord(raw.spec) && Array.isArray(raw.spec.pages)) return raw.spec;
  return raw;
}

function normalizeIds(candidate: Record<string, unknown>): void {
  if (!Array.isArray(candidate.pages)) return;
  candidate.pages.forEach((page, pageIndex) => {
    if (!isRecord(page)) return;
    if (typeof page.id !== 'string' || !page.id.trim()) page.id = `page_${pageIndex + 1}`;
    if (typeof page.title !== 'string' || !page.title.trim()) page.title = String(page.id);
    if (typeof page.slug !== 'string' || !page.slug.trim()) page.slug = pageIndex === 0 ? 'home' : `page-${pageIndex + 1}`;
    if (!Array.isArray(page.blocks)) return;
    page.blocks.forEach((block, blockIndex) => {
      if (!isRecord(block)) return;
      if (typeof block.id !== 'string' || !block.id.trim()) block.id = `block_${pageIndex + 1}_${blockIndex + 1}`;
      if (typeof block.entityName !== 'string' && typeof block.entity === 'string' && block.entity.trim()) {
        block.entityName = block.entity;
      }
      if (Array.isArray(block.items) && block.items.length > MAX_BLOCK_ITEMS) {
        block.items = block.items.slice(0, MAX_BLOCK_ITEMS);
      }
    });
  });
}

function normalizeCandidateDefaults(candidate: Record<string, unknown>, fallback: AppSpec, prompt: string): void {
  if (candidate.schemaVersion === undefined) candidate.schemaVersion = '1.0';
  if (typeof candidate.description !== 'string' || !candidate.description.trim()) {
    candidate.description = prompt.trim().slice(0, 220) || fallback.description;
  }
  if (isRecord(candidate.theme)) {
    if (candidate.theme.mode === undefined) candidate.theme.mode = fallback.theme.mode;
    if (candidate.theme.radius === undefined) candidate.theme.radius = fallback.theme.radius;
    if (candidate.theme.primaryColor === undefined) candidate.theme.primaryColor = fallback.theme.primaryColor;
  }
  if (isRecord(candidate.navigation) && typeof candidate.navigation.brand !== 'string') {
    if (typeof candidate.name === 'string' && candidate.name.trim()) candidate.navigation.brand = candidate.name;
  }
}

/** Stable structural key used to detect no-op model edits regardless of key order. */
function stableSpecKey(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((item) => stableSpecKey(item)).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableSpecKey(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

function assertSpecBounds(spec: Record<string, unknown>): void {
  const pages = spec.pages;
  if (!Array.isArray(pages)) throw new Error('Model AppSpec is missing pages.');
  if (pages.length > MAX_PAGES) throw new Error(`Model AppSpec exceeds ${MAX_PAGES} pages.`);
  let totalBlocks = 0;
  for (const page of pages) {
    if (!isRecord(page) || !Array.isArray(page.blocks)) continue;
    if (page.blocks.length > MAX_BLOCKS_PER_PAGE) throw new Error(`Model AppSpec exceeds ${MAX_BLOCKS_PER_PAGE} blocks on one page.`);
    totalBlocks += page.blocks.length;
  }
  if (totalBlocks > MAX_TOTAL_BLOCKS) throw new Error(`Model AppSpec exceeds ${MAX_TOTAL_BLOCKS} blocks.`);
  const entities = spec.entities;
  if (Array.isArray(entities)) {
    if (entities.length > MAX_ENTITIES) throw new Error(`Model AppSpec exceeds ${MAX_ENTITIES} entities.`);
    for (const entity of entities) {
      if (!isRecord(entity) || !Array.isArray(entity.fields)) continue;
      if (entity.fields.length > MAX_FIELDS_PER_ENTITY) throw new Error(`Model AppSpec exceeds ${MAX_FIELDS_PER_ENTITY} fields on one entity.`);
      for (const field of entity.fields) {
        if (isRecord(field) && Array.isArray(field.options) && field.options.length > MAX_SELECT_OPTIONS) {
          throw new Error(`Model AppSpec exceeds ${MAX_SELECT_OPTIONS} select options.`);
        }
      }
    }
  }
}

/** Parse model text as JSON; tolerate code fences and leading prose. */
export function extractModelJson(content: string): unknown {
  const trimmed = content.trim();
  if (!trimmed) throw new Error('Model returned empty content.');
  if (trimmed.length > MAX_SPEC_RESPONSE_CHARS) throw new Error('Model response exceeded the size limit.');
  const unfenced = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    return JSON.parse(unfenced) as unknown;
  } catch {
    const first = unfenced.indexOf('{');
    const last = unfenced.lastIndexOf('}');
    if (first >= 0 && last > first) {
      return JSON.parse(unfenced.slice(first, last + 1)) as unknown;
    }
    throw new Error('Model response was not valid JSON.');
  }
}

/** Normalize, bound and validate a model-proposed AppSpec; throws on any violation. */
export function validateGeneratedAppSpec(raw: unknown, fallback: AppSpec, prompt: string): AppSpec {
  const candidate = structuredClone(unwrapSpecCandidate(raw));
  normalizeCandidateDefaults(candidate, fallback, prompt);
  normalizeIds(candidate);
  assertSpecBounds(candidate);
  const bounded = clipDeepStrings(candidate, MAX_SPEC_STRING_CHARS);
  const parsed = AppSpecSchema.safeParse(bounded);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const path = first?.path.join('.') ?? 'spec';
    throw new Error(`Model AppSpec failed schema validation at ${path}: ${first?.message ?? 'invalid value'}`);
  }
  const semantic = validateAppSpec(parsed.data);
  if (!semantic.valid) {
    const first = semantic.errors[0];
    throw new Error(`Model AppSpec failed semantic validation at ${first?.path ?? 'spec'}: ${first?.message ?? 'invalid reference'}`);
  }
  return parsed.data as unknown as AppSpec;
}

function buildInitialMessages(input: InitialAppSpecInput): ChatRequestDTO['messages'] {
  const requirement = input.resumedAnswer
    ? `${input.prompt}\n\nReviewer guidance: ${input.resumedAnswer}`
    : input.prompt;
  const system = [INITIAL_SYSTEM_PROMPT, buildAgentSkillsPrompt('alex')].filter(Boolean).join('\n\n');
  return [
    { role: 'system', content: system },
    {
      role: 'user',
      content: JSON.stringify({
        requirement,
        deterministicFallbackReference: input.baseSpec,
      }),
    },
  ];
}

function buildEditMessages(input: EditAppSpecInput): ChatRequestDTO['messages'] {
  const system = [EDIT_SYSTEM_PROMPT, buildAgentSkillsPrompt('alex')].filter(Boolean).join('\n\n');
  return [
    { role: 'system', content: system },
    {
      role: 'user',
      content: JSON.stringify({
        instruction: input.instruction,
        selection: input.selection ?? null,
        currentSpec: input.currentSpec,
      }),
    },
  ];
}

interface ModelAttempt<T> {
  value: T;
  model: string | null;
  usage?: ChatUsageDTO;
}

async function requestModelWithCorrection<T>(input: {
  provider: ResolvedProvider;
  callModel: AppSpecModelCall;
  messages: ChatRequestDTO['messages'];
  parse: (content: string) => T;
}): Promise<ModelAttempt<T>> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const messages = attempt === 0
      ? input.messages
      : [
          ...input.messages,
          {
            role: 'user' as const,
            content: `Your previous output was rejected: ${clipText(lastError instanceof Error ? lastError.message : lastError, MAX_CORRECTION_HINT_CHARS)}. Return the corrected JSON only.`,
          },
        ];
    const response = await input.callModel(input.provider, {
      messages,
      temperature: 0.15,
      maxTokens: attempt === 0 ? APP_SPEC_MODEL_MAX_TOKENS : APP_SPEC_MODEL_RETRY_TOKENS,
      timeoutMs: APP_SPEC_MODEL_TIMEOUT_MS,
      disableReasoning: true,
    });
    try {
      const value = input.parse(response.content);
      return { value, model: response.model ?? null, usage: response.usage };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Model AppSpec generation failed.');
}

function redactedReason(error: unknown, provider: ResolvedProvider): string {
  return redactProviderError(error, [provider.apiKey]);
}

/**
 * Generate an initial AppSpec from the requirement. Returns the deterministic
 * baseline unchanged when the model is unavailable, or when the model output
 * fails JSON/schema/semantic validation.
 */
export async function generateInitialAppSpec(input: InitialAppSpecInput): Promise<AppSpecGenerationOutcome> {
  const ready = isAppSpecModelReady(input.provider, input.remoteReady);
  if (!ready) {
    return {
      spec: input.baseSpec,
      changed: false,
      source: 'deterministic',
      model: null,
      operations: [],
      reply: 'Using the deterministic AppSpec baseline.',
    };
  }

  const callModel = input.callModel ?? callChatCompletion;
  try {
    const attempt = await requestModelWithCorrection({
      provider: input.provider,
      callModel,
      messages: buildInitialMessages(input),
      parse: (content) => validateGeneratedAppSpec(extractModelJson(content), input.baseSpec, input.prompt),
    });
    const spec = attempt.value;
    const operations: EditOperation[] = [{
      type: 'fallback-note',
      detail: `Model generated a validated AppSpec with ${spec.pages.length} page(s), ${spec.entities.length} entity/entities.`,
    }];
    return {
      spec,
      changed: true,
      source: 'model',
      model: attempt.model,
      ...(attempt.usage ? { usage: attempt.usage } : {}),
      operations,
      reply: 'Model generated a validated AppSpec from the requirement.',
    };
  } catch (error) {
    return {
      spec: input.baseSpec,
      changed: false,
      source: 'deterministic',
      model: null,
      operations: [],
      reply: 'Model AppSpec generation was unavailable or invalid; the deterministic AppSpec fallback is used.',
      fallbackReason: redactedReason(error, input.provider),
    };
  }
}

/**
 * Apply a requirement edit to the current AppSpec. The model returns a complete
 * validated AppSpec; the deterministic applyChatEdit handles theme/copy/field
 * edits when the model is unavailable or its output is invalid.
 */
export async function generateEditedAppSpec(input: EditAppSpecInput): Promise<AppSpecGenerationOutcome> {
  const deterministic = applyChatEdit(input.currentSpec, input.instruction, input.selection);
  const deterministicOutcome = (fallbackReason?: string): AppSpecGenerationOutcome => ({
    spec: deterministic.spec,
    changed: deterministic.changed,
    source: 'deterministic',
    model: null,
    operations: deterministic.operations,
    reply: deterministic.reply,
    ...(fallbackReason ? { fallbackReason } : {}),
  });

  const ready = isAppSpecModelReady(input.provider, input.remoteReady);
  if (!ready) return deterministicOutcome();

  const callModel = input.callModel ?? callChatCompletion;
  try {
    const attempt = await requestModelWithCorrection({
      provider: input.provider,
      callModel,
      messages: buildEditMessages(input),
      parse: (content) => {
        const raw = extractModelJson(content);
        if (!isRecord(raw)) throw new Error('Model edit output was not a JSON object.');
        if (raw.changed === false) {
          return {
            changed: false as const,
            reply: typeof raw.reply === 'string' ? clipText(raw.reply, MAX_REPLY_CHARS) : '',
            operations: [] as string[],
            spec: input.currentSpec,
          };
        }
        if (raw.changed !== true) throw new Error('Model edit output must include a boolean changed field.');
        if (!raw.spec) throw new Error('Model edit output with changed=true omitted spec.');
        const spec = validateGeneratedAppSpec(raw.spec, input.currentSpec, input.instruction);
        const operations = Array.isArray(raw.operations)
          ? raw.operations.filter((item): item is string => typeof item === 'string').slice(0, MAX_OPERATIONS)
          : [];
        const reply = typeof raw.reply === 'string' && raw.reply.trim()
          ? clipText(raw.reply, MAX_REPLY_CHARS)
          : 'Model applied a validated AppSpec update.';
        return { changed: true as const, reply, operations, spec };
      },
    });

    const parsed = attempt.value;
    if (!parsed.changed) {
      // A concrete deterministic edit wins over a model "no change" answer;
      // purely conversational prompts keep the model's reply without a version.
      if (deterministic.changed) return deterministicOutcome();
      return {
        spec: input.currentSpec,
        changed: false,
        source: 'model',
        model: attempt.model,
        ...(attempt.usage ? { usage: attempt.usage } : {}),
        operations: [],
        reply: parsed.reply || deterministic.reply,
      };
    }

    if (stableSpecKey(parsed.spec) === stableSpecKey(input.currentSpec)) {
      if (deterministic.changed) return deterministicOutcome();
      return {
        spec: input.currentSpec,
        changed: false,
        source: 'model',
        model: attempt.model,
        ...(attempt.usage ? { usage: attempt.usage } : {}),
        operations: [],
        reply: parsed.reply || deterministic.reply,
      };
    }

    return {
      spec: parsed.spec,
      changed: true,
      source: 'model',
      model: attempt.model,
      ...(attempt.usage ? { usage: attempt.usage } : {}),
      operations: parsed.operations.map((detail) => ({ type: 'chat', detail })),
      reply: parsed.reply,
    };
  } catch (error) {
    return deterministicOutcome(redactedReason(error, input.provider));
  }
}
