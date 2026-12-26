import { z } from 'zod';
import {
  type AppSpec,
  type ChatMessageDTO,
  type ChatRequestDTO,
  type ChatResponseDTO,
  type RuntimeAiResultDTO,
  type RuntimeAiUsage,
  findSelectOptions,
} from '@atomkit/shared';
import { callChatCompletion, configuredMultiAgentMode, type ResolvedProvider } from './provider-service.js';

/**
 * Runtime AI Assist execution layer.
 *
 * Every capability has a deterministic local implementation so the feature
 * works offline, under `MULTI_AGENT_MODE=deterministic`, and in Playwright.
 * When a global server-side provider is configured and the mode allows remote
 * calls, a bounded model call is attempted; ANY failure degrades to the local
 * result instead of surfacing a 5xx to the runtime.
 */

export const MAX_SOURCE_TEXT = 4000;
export const MAX_QUESTION = 1000;
export const MAX_ASSISTANT_RECORDS = 20;
export const MAX_PUBLIC_ASSISTANT_RECORDS = 10;
export const MAX_RECORD_KEYS = 40;
export const MAX_RECORD_JSON_CHARS = 2000;
export const MAX_ASSISTANT_ANSWER = 600;
export const LOCAL_SUMMARY_LIMIT = 220;
export const AI_REQUEST_TIMEOUT_MS = 20_000;
export const AI_MAX_TOKENS = 500;

const ClassifyJsonSchema = z.object({ value: z.string().min(1).max(120) });

/** Structural model-call seam: tests may return partial chat responses. */
export type RuntimeAiModelCall = (
  provider: ResolvedProvider,
  request: ChatRequestDTO,
) => Promise<Pick<ChatResponseDTO, 'content'> & Partial<Omit<ChatResponseDTO, 'content'>>>;

function toUsage(usage: ChatResponseDTO['usage']): RuntimeAiUsage | undefined {
  if (!usage) return undefined;
  return {
    promptTokens: usage.promptTokens ?? 0,
    completionTokens: usage.completionTokens ?? 0,
    totalTokens: usage.totalTokens ?? 0,
  };
}

export interface RuntimeAiExecutionInput {
  action: 'summarize' | 'classify' | 'assistant';
  spec: AppSpec;
  entity?: string;
  sourceField?: string;
  targetField?: string;
  /** Field text supplied directly by the client (the common case). */
  text?: string;
  /** Optional source record; used when `text` is absent. */
  record?: Record<string, unknown>;
  question?: string;
  records?: Array<Record<string, unknown>>;
  /** Routes compute this through runtimeAiRemoteReady(); tests can force it. */
  remoteEnabled: boolean;
  provider: ResolvedProvider;
  /** Injection seam for offline unit tests; defaults to the real provider call. */
  callModel?: RuntimeAiModelCall;
}

export function clipText(value: unknown, max: number): string {
  if (value === undefined || value === null) return '';
  const text = typeof value === 'string' ? value : String(value);
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** Trim record context to a bounded, JSON-safe shape before sending anywhere. */
export function sanitizeRecords(
  records: Array<Record<string, unknown>> | undefined,
  maxRecords: number = MAX_ASSISTANT_RECORDS,
): Array<Record<string, unknown>> {
  if (!Array.isArray(records)) return [];
  return records.slice(0, maxRecords).map((record) => {
    const entries = Object.entries(record).slice(0, MAX_RECORD_KEYS);
    const trimmed = Object.fromEntries(entries.map(([key, value]) => [key, clipText(value, 300)]));
    const json = JSON.stringify(trimmed);
    if (json.length <= MAX_RECORD_JSON_CHARS) return trimmed;
    return { _truncated: clipText(json, MAX_RECORD_JSON_CHARS) };
  });
}

function resolveSourceText(input: RuntimeAiExecutionInput): string {
  if (input.text !== undefined) return clipText(input.text, MAX_SOURCE_TEXT);
  if (input.record && input.sourceField) {
    return clipText(input.record[input.sourceField], MAX_SOURCE_TEXT);
  }
  return '';
}

function recordsContext(records: Array<Record<string, unknown>>): string {
  return records
    .map((record, index) => `${index + 1}. ${clipText(JSON.stringify(record), MAX_RECORD_JSON_CHARS)}`)
    .join('\n');
}

export function buildRuntimeAiMessages(input: RuntimeAiExecutionInput): ChatMessageDTO[] {
  if (input.action === 'assistant') {
    const question = clipText(input.question ?? '', MAX_QUESTION);
    const records = sanitizeRecords(input.records);
    const system = [
      '你是 AtomKit 生成应用内置的数据助手。',
      '只能依据用户提供的 AppSpec 字段与记录 JSON 回答；不得编造已经执行的写入、删除或发布操作。',
      '如果记录中没有答案，明确说明当前数据不足。回答简洁，默认使用中文；若用户使用其他语言则跟随该语言。',
      `回答不超过 ${MAX_ASSISTANT_ANSWER} 个字符。`,
    ].join('\n');
    const user = [
      `应用名称：${input.spec.name}`,
      `可用实体与字段：${input.spec.entities.map((entity) => `${entity.name}(${entity.fields.map((f) => f.name).join(', ')})`).join('; ')}`,
      `记录上下文（最多 ${MAX_ASSISTANT_RECORDS} 条）：\n${records.length > 0 ? recordsContext(records) : '（无记录）'}`,
      `用户问题：${question}`,
    ].join('\n\n');
    return [{ role: 'system', content: system }, { role: 'user', content: user }];
  }

  const source = resolveSourceText(input);
  if (input.action === 'classify') {
    const options = input.entity && input.targetField
      ? findSelectOptions(input.spec, input.entity, input.targetField) ?? []
      : [];
    return [
      {
        role: 'system',
        content: [
          '你是严格的文本分类器。只能从给定选项中选择一个。',
          '只返回 JSON：{"value":"选项原文"}，不要输出解释或 Markdown。',
        ].join('\n'),
      },
      {
        role: 'user',
        content: `选项：${options.map((option) => `"${option}"`).join('、')}\n待分类文本：\n${source}`,
      },
    ];
  }

  return [
    {
      role: 'system',
      content: '你是写作助手。基于给定文本生成简洁、忠实的中文摘要，不添加文本中没有的事实，不超过 120 字。',
    },
    { role: 'user', content: `请摘要以下内容：\n${source}` },
  ];
}

function splitSentences(text: string): string[] {
  // Split on sentence-ending punctuation even when Chinese text has no spaces
  // after the full stop; keep the delimiter on each sentence.
  return text
    .match(/[^。！？!?\.…\n]+[。！？!?\.…]*/g)
    ?.map((sentence) => sentence.trim())
    .filter(Boolean) ?? [];
}

/** Extractive local summary: first one or two complete sentences, length-capped. */
export function localSummarize(text: unknown): string {
  const source = clipText(text, MAX_SOURCE_TEXT).trim();
  if (!source) return '没有可摘要的文本内容。';
  const sentences = splitSentences(source);
  const picked: string[] = [];
  let length = 0;
  for (const sentence of sentences) {
    if (picked.length >= 2) break;
    if (length + sentence.length > LOCAL_SUMMARY_LIMIT && picked.length > 0) break;
    picked.push(sentence);
    length += sentence.length;
  }
  const summary = (picked.length > 0 ? picked.join(' ') : source).slice(0, LOCAL_SUMMARY_LIMIT);
  return summary.length < source.length ? `${summary}…` : summary;
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/\s+/g, '');
}

/** Deterministic keyword/overlap classifier; lowConfidence when nothing matches. */
export function localClassify(text: unknown, options: string[]): { value: string; lowConfidence: boolean } {
  const source = normalize(clipText(text, MAX_SOURCE_TEXT));
  const safeOptions = options.length > 0 ? options : [''];
  let best = safeOptions[0] ?? '';
  let bestScore = 0;
  for (const option of safeOptions) {
    const candidate = normalize(option);
    if (!candidate) continue;
    let score = 0;
    if (source.includes(candidate)) score += candidate.length * 2;
    for (const char of candidate) {
      if (/[\p{Script=Han}a-z0-9]/u.test(char) && source.includes(char)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = option;
    }
  }
  return { value: best, lowConfidence: bestScore === 0 };
}

function formatRecordLine(record: Record<string, unknown>): string {
  return Object.entries(record)
    .filter(([key]) => key !== 'id')
    .slice(0, 12)
    .map(([key, value]) => `${key}=${clipText(value, 60)}`)
    .join('，');
}

/** Template-based local assistant over the supplied records. */
export function localAssistant(question: unknown, recordsInput?: Array<Record<string, unknown>>): string {
  const query = clipText(question, MAX_QUESTION).trim();
  const records = sanitizeRecords(recordsInput);
  if (records.length === 0) {
    return '当前应用还没有可引用的记录。请先新增一条记录，或换一个与应用功能相关的问题。';
  }

  const matchedKeys = new Set<string>();
  if (query) {
    for (const record of records) {
      for (const key of Object.keys(record)) {
        if (key !== 'id' && query.toLowerCase().includes(key.toLowerCase())) matchedKeys.add(key);
      }
    }
    // Chinese field labels are not keys here; callers primarily send values.
  }

  const lines: string[] = [];
  if (matchedKeys.size > 0) {
    for (const key of matchedKeys) {
      const values = Array.from(new Set(records.map((record) => record[key]).filter((value) => value !== undefined && value !== null && value !== '').map(String))).slice(0, 8);
      lines.push(`${key}：${values.join('、') || '暂无值'}`);
    }
  } else {
    records.slice(0, 5).forEach((record, index) => lines.push(`${index + 1}. ${formatRecordLine(record)}`));
  }

  const answer = `共找到 ${records.length} 条记录。${query ? `关于“${query.slice(0, 60)}”：` : ''}\n${lines.join('\n')}`;
  return answer.length > MAX_ASSISTANT_ANSWER ? `${answer.slice(0, MAX_ASSISTANT_ANSWER)}…` : answer;
}

export function runtimeAiRemoteReady(provider: ResolvedProvider): boolean {
  return configuredMultiAgentMode() !== 'deterministic'
    && provider.kind !== 'deterministic'
    && provider.protocol === 'openai'
    && Boolean(provider.apiKey);
}

function localFallback(input: RuntimeAiExecutionInput): RuntimeAiResultDTO {
  if (input.action === 'summarize') {
    return { engine: 'local', text: localSummarize(resolveSourceText(input)) };
  }
  if (input.action === 'classify') {
    const options = input.entity && input.targetField
      ? findSelectOptions(input.spec, input.entity, input.targetField) ?? []
      : [];
    const result = localClassify(resolveSourceText(input), options);
    return { engine: 'local', text: result.value, value: result.value, lowConfidence: result.lowConfidence };
  }
  return { engine: 'local', text: localAssistant(input.question, input.records) };
}

/**
 * Execute one bounded AI action. Remote failures are swallowed and converted to
 * a local result so the runtime never breaks when a provider is misconfigured
 * or over budget.
 */
export async function executeRuntimeAi(input: RuntimeAiExecutionInput): Promise<RuntimeAiResultDTO> {
  if (!input.remoteEnabled) return localFallback(input);

  const callModel = input.callModel ?? callChatCompletion;
  try {
    const messages = buildRuntimeAiMessages(input);
    if (input.action === 'classify') {
      const response = await callModel(input.provider, {
        messages,
        temperature: 0,
        maxTokens: AI_MAX_TOKENS,
        timeoutMs: AI_REQUEST_TIMEOUT_MS,
        disableReasoning: true,
        responseJson: true,
      });
      const parsed = ClassifyJsonSchema.safeParse(safeParseJson(response.content));
      const options = input.entity && input.targetField
        ? findSelectOptions(input.spec, input.entity, input.targetField) ?? []
        : [];
      if (parsed.success && options.includes(parsed.data.value)) {
        return {
          engine: 'model',
          text: parsed.data.value,
          value: parsed.data.value,
          model: response.model ?? null,
          usage: toUsage(response.usage),
        };
      }
      return localFallback(input);
    }

    const response = await callModel(input.provider, {
      messages,
      temperature: input.action === 'assistant' ? 0.3 : 0.2,
      maxTokens: AI_MAX_TOKENS,
      timeoutMs: AI_REQUEST_TIMEOUT_MS,
      disableReasoning: true,
    });
    const text = response.content.trim();
    if (text.length < 2) return localFallback(input);
    return {
      engine: 'model',
      text: clipText(text, MAX_ASSISTANT_ANSWER * 2),
      ...(input.action === 'summarize' && input.targetField ? { value: text } : {}),
      model: response.model ?? null,
      usage: toUsage(response.usage),
    };
  } catch {
    return localFallback(input);
  }
}

function safeParseJson(content: string): unknown {
  try {
    return JSON.parse(content);
  } catch {
    const match = content.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}
