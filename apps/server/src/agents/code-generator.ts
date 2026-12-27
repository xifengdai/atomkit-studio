import type { ChatRequestDTO, ChatResponseDTO, ChatUsageDTO } from '@atomkit/shared';
import { callChatCompletion, configuredMultiAgentMode, type ResolvedProvider } from '../services/provider-service.js';
import { redactProviderError } from '../services/error-redaction.js';
import { modelBrainAvailable } from './model-brain.js';
import { extractModelJson } from './appspec-generator.js';
import { buildAgentSkillsPrompt } from './agent-skills.js';
import {
  validateCodeFiles,
  type CodeFileMap,
} from '../services/code-sandbox-service.js';
import { buildDeterministicReact2048Files } from './code-templates/react-2048.js';

/**
 * Requirement → React/HTML source files with a model, plus deterministic
 * fallbacks for supported offline requests (React 2048).
 */

export type CodeModelCall = (
  provider: ResolvedProvider,
  request: ChatRequestDTO,
) => Promise<Pick<ChatResponseDTO, 'content'> & Partial<Omit<ChatResponseDTO, 'content'>>>;

export type CodeGenerationSource = 'model' | 'deterministic';

export interface CodeGenerationOutcome {
  files: CodeFileMap | null;
  changed: boolean;
  source: CodeGenerationSource;
  model: string | null;
  usage?: ChatUsageDTO;
  appName?: string;
  /** Paths whose contents differ from the previous artifact (for edits) or were generated. */
  changedFiles?: string[];
  reply: string;
  fallbackReason?: string;
}

export interface GenerateCodeInput {
  prompt: string;
  appName?: string;
  provider: ResolvedProvider;
  remoteReady?: boolean;
  callModel?: CodeModelCall;
}

export interface GenerateCodeEditInput {
  instruction: string;
  currentFiles: CodeFileMap;
  appName?: string;
  provider: ResolvedProvider;
  remoteReady?: boolean;
  callModel?: CodeModelCall;
}

export const CODE_MODEL_MAX_TOKENS = 10000;
export const CODE_MODEL_RETRY_TOKENS = 14000;
export const CODE_MODEL_TIMEOUT_MS = 120_000;
const MAX_CODE_RESPONSE_CHARS = 400_000;
const MAX_CODE_REPLY_CHARS = 1000;

const CODE_REQUEST_PATTERNS: RegExp[] = [
  /\breact\b/i,
  /\bhtml\b/i,
  /\bcss\b/i,
  /\bjavascript\b/i,
  /\btypescript\b/i,
  /\bcanvas\b/i,
  /\bwebgl\b/i,
  /\bgame\b/i,
  /\bpuzzle\b/i,
  /前端/,
  /源码/,
  /代码/,
  /小游戏/,
  /游戏/,
  /2048/,
  /贪吃蛇/,
  /俄罗斯方块/,
  /扫雷/,
  /画板/,
  /计算器/,
  /动画/,
];

/** True when the requirement explicitly asks for React/HTML/JS code or an interactive game. */
export function detectCodeRequest(prompt: string): boolean {
  return CODE_REQUEST_PATTERNS.some((pattern) => pattern.test(prompt));
}

/** True when the requirement describes a 2048-style number-merge game. */
export function is2048Request(prompt: string): boolean {
  const text = prompt.toLowerCase();
  if (text.includes('2048')) return true;
  const merge = ['数字合并', '相同数字', '合并数字', 'number merge', 'merge tiles'].some((hint) => text.includes(hint));
  const game = ['小游戏', '游戏', 'game', 'puzzle'].some((hint) => text.includes(hint));
  return merge && game;
}

const CODE_SYSTEM_PROMPT = [
  'You are AtomKit Studio\'s React/HTML code generator. Build a complete, self-contained, interactive front-end application that fully satisfies the user requirement.',
  'RETURN CONTRACT: return ONLY one JSON object with this shape: { "name": string, "files": { "<relative path>": "<text contents>" } }. No Markdown fences or commentary.',
  'ALLOWED FILE PATHS (only these): "index.html" (required) and files under "src/" ending in .ts, .tsx, .js, .jsx or .css (for example src/main.tsx, src/App.tsx, src/styles.css). Do NOT generate package.json, lockfiles, config files, dotfiles, server code or assets.',
  'index.html must be a complete HTML document with <div id="root"></div> and <script type="module" src="/src/main.tsx"></script> (or the matching entry file you generate).',
  'React 19, react-dom and the react/jsx runtime are available; import only from "react" and "react-dom/client" plus your own relative src files. Do not import any other package.',
  'NO network access at runtime: do not call fetch/WebSocket/XMLHttpRequest, and do not load remote scripts, styles, fonts or images. Use CSS, inline SVG or data URIs only.',
  'SANDBOX PREVIEW RULES (critical): the app runs inside a sandboxed iframe without same-origin. Do NOT use service workers (navigator.serviceWorker / serviceWorker.register), PWA install prompts (beforeinstallprompt), manifest/service-worker registration, document.cookie, localStorage, sessionStorage, indexedDB, Cache Storage or Notification.requestPermission. Keep all state in memory. Guard any optional browser API in try/catch and always render the main UI.',
  'Make the app genuinely interactive and visually polished: responsive at 390px and desktop, keyboard accessible, clear empty/playing/ended states. Match the user\'s language for visible copy and fully honor explicit names, features, rules and controls from the requirement. Do not implement unrelated features.',
  'Keep the implementation focused and compact: aim for one src/App.tsx plus src/main.tsx, index.html and src/styles.css (typically under ~500 total lines). Avoid long comments or unnecessary abstractions so the complete JSON response fits within the output limit.',
].join('\n');

const CODE_EDIT_SYSTEM_PROMPT = [
  'You are AtomKit Studio\'s React/HTML code editor. Apply the user instruction to the current generated source files.',
  'RETURN CONTRACT: return ONLY one JSON object: { "changed": boolean, "reply": string, "files"?: { "<relative path>": "<text contents>" } }. When changed=true, files must contain the COMPLETE updated file map (all files, not a diff). When changed=false, omit files and explain briefly in reply. No Markdown fences or commentary.',
  'Stay inside the same file constraints: "index.html" plus "src/**" .ts/.tsx/.js/.jsx/.css files only; React/react-dom imports only; no network requests or remote assets; no package.json/config files. Preserve everything the instruction does not ask to change.',
  'SANDBOX PREVIEW RULES (critical): the app runs inside a sandboxed iframe without same-origin. Never use service workers (navigator.serviceWorker / serviceWorker.register), PWA install prompts, manifest/service-worker registration, document.cookie, localStorage, sessionStorage, indexedDB, Cache Storage or Notification.requestPermission. Keep all state in memory. Remove any such calls you encounter in the files being edited; guard other optional browser APIs with try/catch and keep the main UI rendering.',
].join('\n');

async function requestCodeModel<T>(input: {
  provider: ResolvedProvider;
  callModel: CodeModelCall;
  messages: ChatRequestDTO['messages'];
  parse: (content: string) => T;
}): Promise<{ value: T; model: string | null; usage?: ChatUsageDTO }> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const messages = attempt === 0
      ? input.messages
      : [
          ...input.messages,
          {
            role: 'user' as const,
            content: `Your previous output was rejected: ${(lastError instanceof Error ? lastError.message : String(lastError)).slice(0, 400)}. Return the corrected, compact JSON only — keep the source code concise so the complete JSON fits within the output budget.`,
          },
        ];
    const response = await input.callModel(input.provider, {
      messages,
      temperature: 0.2,
      maxTokens: attempt === 0 ? CODE_MODEL_MAX_TOKENS : CODE_MODEL_RETRY_TOKENS,
      timeoutMs: CODE_MODEL_TIMEOUT_MS,
      disableReasoning: true,
    });
    try {
      return { value: input.parse(response.content), model: response.model ?? null, usage: response.usage };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const raw = response.raw as { choices?: Array<{ finish_reason?: unknown }> } | undefined;
      const finishReason = raw?.choices?.[0]?.finish_reason;
      lastError = new Error(
        typeof finishReason === 'string' && finishReason !== 'stop'
          ? `${message} (finish_reason=${finishReason})`
          : message,
      );
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Model code generation failed.');
}

function parseCodeFilesResponse(content: string): { name?: string; files: CodeFileMap } {
  if (content.length > MAX_CODE_RESPONSE_CHARS) throw new Error('Model code response exceeded the size limit.');
  const raw = extractModelJson(content);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Model code output was not a JSON object.');
  const record = raw as Record<string, unknown>;
  const validation = validateCodeFiles(record.files);
  if (!validation.ok) throw new Error(validation.error);
  const name = typeof record.name === 'string' && record.name.trim() ? record.name.trim().slice(0, 120) : undefined;
  return { ...(name ? { name } : {}), files: validation.files };
}

function deterministicFallback(prompt: string, appName?: string): CodeGenerationOutcome {
  if (is2048Request(prompt)) {
    return {
      files: buildDeterministicReact2048Files(appName),
      changed: true,
      source: 'deterministic',
      model: null,
      reply: 'Generated a deterministic React 2048 game implementation.',
    };
  }
  return {
    files: null,
    changed: false,
    source: 'deterministic',
    model: null,
    reply: 'No deterministic code fallback is available for this requirement.',
  };
}

function codeModelReady(provider: ResolvedProvider, remoteReady?: boolean): boolean {
  if (remoteReady !== undefined) return remoteReady;
  return modelBrainAvailable(provider, configuredMultiAgentMode());
}

/** Generate React/HTML files for the requirement; falls back deterministically for 2048. */
export async function generateCodeFiles(input: GenerateCodeInput): Promise<CodeGenerationOutcome> {
  const ready = codeModelReady(input.provider, input.remoteReady);
  if (!ready) return deterministicFallback(input.prompt, input.appName);

  const callModel = input.callModel ?? callChatCompletion;
  try {
    const attempt = await requestCodeModel({
      provider: input.provider,
      callModel,
      messages: [
        {
          role: 'system',
          content: [CODE_SYSTEM_PROMPT, buildAgentSkillsPrompt('alex')].filter(Boolean).join('\n\n'),
        },
        {
          role: 'user',
          content: JSON.stringify({
            requirement: input.prompt,
            ...(input.appName ? { suggestedName: input.appName } : {}),
          }),
        },
      ],
      parse: parseCodeFilesResponse,
    });
    return {
      files: attempt.value.files,
      changed: true,
      source: 'model',
      model: attempt.model,
      ...(attempt.usage ? { usage: attempt.usage } : {}),
      ...(attempt.value.name ? { appName: attempt.value.name } : {}),
      changedFiles: Object.keys(attempt.value.files),
      reply: 'Model generated React/HTML source files from the requirement.',
    };
  } catch (error) {
    const fallback = deterministicFallback(input.prompt, input.appName);
    return {
      ...fallback,
      fallbackReason: redactProviderError(error, [input.provider.apiKey]),
    };
  }
}

function stableFilesKey(files: CodeFileMap): string {
  return JSON.stringify(Object.keys(files).sort().map((key) => [key, files[key]]));
}

function diffChangedFiles(previous: CodeFileMap, next: CodeFileMap): string[] {
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
  return [...keys].filter((key) => previous[key] !== next[key]).sort();
}

// Large existing codebases (or long redesign briefs) cannot fit a full
// "return every file" JSON update in one completion; update each file in its
// own bounded call instead (still using the same trusted file allow-list).
const PER_FILE_EDIT_TOTAL_CHARS = 8000;
const PER_FILE_EDIT_INSTRUCTION_CHARS = 500;
const PER_FILE_EDIT_MIN_TOKENS = 16000;
const PER_FILE_EDIT_MAX_TOKENS = 16000;
const PER_FILE_EDIT_RETRY_MAX_TOKENS = 20000;

function shouldUsePerFileEdit(files: CodeFileMap, instruction: string): boolean {
  const totalChars = Object.values(files).reduce((total, content) => total + content.length, 0);
  return totalChars > PER_FILE_EDIT_TOTAL_CHARS || instruction.length > PER_FILE_EDIT_INSTRUCTION_CHARS;
}

function sumUsage(usages: Array<ChatUsageDTO | undefined>): ChatUsageDTO | undefined {
  const present = usages.filter((usage): usage is ChatUsageDTO => Boolean(usage));
  if (present.length === 0) return undefined;
  return present.reduce<ChatUsageDTO>((total, usage) => ({
    promptTokens: (total.promptTokens ?? 0) + (usage.promptTokens ?? 0),
    completionTokens: (total.completionTokens ?? 0) + (usage.completionTokens ?? 0),
    totalTokens: (total.totalTokens ?? 0) + (usage.totalTokens ?? 0),
  }), { promptTokens: 0, completionTokens: 0, totalTokens: 0 });
}

interface PerFileEditRequest {
  path: string;
  content: string;
  otherPaths: string[];
  instruction: string;
  planSummary?: string;
  fileInstructions?: string;
  /** When the edit plan requires this file to change, changed=false is retried / rejected. */
  mustChange?: boolean;
  appName?: string;
  provider: ResolvedProvider;
  callModel: CodeModelCall;
}

interface PerFileEditResult {
  path: string;
  changed: boolean;
  content: string;
  reply: string;
  model: string | null;
  usage?: ChatUsageDTO;
}

const PER_FILE_PLAN_MAX_TOKENS = 2500;

type PerFilePlanAction = 'keep' | 'update' | 'rewrite';

interface PerFileEditPlan {
  summary: string;
  files: Record<string, { action: PerFilePlanAction; instructions: string }>;
}

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

async function planPerFileEdit(
  input: GenerateCodeEditInput,
  callModel: CodeModelCall,
  usages: Array<ChatUsageDTO | undefined>,
): Promise<PerFileEditPlan | null> {
  const paths = Object.keys(input.currentFiles);
  const system = [
    "You are AtomKit Studio's edit planner for a generated React/HTML single-page application that runs in a sandboxed preview iframe.",
    'The user requirement may mention native iOS/Android apps, 3D engines, PWA, service workers or multiplayer. Translate it into an achievable React/react-dom + CSS web implementation inside the existing files, and clearly note platform limitations in summary.',
    'Decide which existing files must change and give concrete, file-specific instructions. For any substantive feature, gameplay or UI requirement, identify the code file(s) that implement the behavior (usually src/App.tsx) and the style file; do not mark every file keep unless the request genuinely needs no change.',
    'SANDBOX PREVIEW RULES: no service workers/PWA install flows, no localStorage/sessionStorage/indexedDB/document.cookie/Notification/Cache Storage; keep all state in memory.',
    'RETURN ONLY one JSON object: { "summary": string, "files": Array<{ "path": string, "action": "keep" | "update" | "rewrite", "instructions": string }> }. Include every existing file path exactly once.',
    '',
    buildAgentSkillsPrompt('alex'),
  ].join('\n');
  const user = JSON.stringify({
    requirement: input.instruction,
    ...(input.appName ? { appName: input.appName } : {}),
    files: paths.map((path) => ({ path, chars: (input.currentFiles[path] ?? '').length })),
  });
  try {
    const response = await callModel(input.provider, {
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      temperature: 0.15,
      maxTokens: PER_FILE_PLAN_MAX_TOKENS,
      timeoutMs: CODE_MODEL_TIMEOUT_MS,
      disableReasoning: true,
    });
    usages.push(response.usage);
    const raw = extractModelJson(response.content);
    if (!isRecordValue(raw)) throw new Error('Edit planner output was not a JSON object.');
    const summary = typeof raw.summary === 'string' ? raw.summary.slice(0, MAX_CODE_REPLY_CHARS) : '';
    const files: PerFileEditPlan['files'] = {};
    const entries = Array.isArray(raw.files) ? raw.files : [];
    for (const entry of entries) {
      if (!isRecordValue(entry)) continue;
      const path = typeof entry.path === 'string' ? entry.path : '';
      if (!path || !(path in input.currentFiles)) continue;
      const action = typeof entry.action === 'string' && ['keep', 'update', 'rewrite'].includes(entry.action)
        ? entry.action as PerFilePlanAction
        : 'update';
      files[path] = {
        action,
        instructions: typeof entry.instructions === 'string' ? entry.instructions.slice(0, 1500) : '',
      };
    }
    for (const path of paths) {
      if (!files[path]) files[path] = { action: 'keep', instructions: '' };
    }
    const allKeep = paths.every((path) => files[path]?.action === 'keep');
    if (allKeep && input.instruction.trim().length > 0) return null;
    return { summary, files };
  } catch {
    return null;
  }
}

async function editSingleCodeFile(input: PerFileEditRequest): Promise<PerFileEditResult> {
  const system = [
    "You are AtomKit Studio's React/HTML file editor. You are editing exactly ONE file of a generated application.",
    `Target file: ${input.path}`,
    `Other files that stay unchanged unless edited separately: ${input.otherPaths.join(', ') || '(none)'}`,
    'Apply the user instruction to THIS file only. Keep React/react-dom imports only, no network requests or remote assets, same file path, valid syntax, and concise focused code.',
    ...(input.planSummary ? [`Overall edit plan: ${input.planSummary}`] : []),
    ...(input.fileInstructions ? [`Required changes for this file: ${input.fileInstructions}`] : []),
    ...(input.mustChange ? ['The edit plan marks this file as requiring changes: you MUST return changed=true with the complete updated file content.'] : []),
    'SANDBOX PREVIEW RULES (critical): the app runs inside a sandboxed iframe without same-origin. Never use service workers (navigator.serviceWorker / serviceWorker.register), PWA install prompts, manifest/service-worker registration, document.cookie, localStorage, sessionStorage, indexedDB, Cache Storage or Notification.requestPermission. Keep all state in memory; remove any such calls from this file if present.',
    'RETURN CONTRACT: return ONLY one JSON object: { "changed": boolean, "reply": string, "content"?: string }.',
    '- If this file does not need changes, set changed=false and omit content.',
    '- If changed=true, content MUST be the complete updated contents of this file (not a diff, no Markdown fences).',
    'Match the instruction language in reply. Do not claim other files changed.',
    '',
    buildAgentSkillsPrompt('alex'),
  ].join('\n');
  const baseMessages: ChatRequestDTO['messages'] = [
    { role: 'system', content: system },
    {
      role: 'user',
      content: JSON.stringify({
        instruction: input.instruction,
        ...(input.appName ? { appName: input.appName } : {}),
        path: input.path,
        content: input.content,
      }),
    },
  ];
  // A substantial requirement can expand a file far beyond its current size
  // (e.g. a 10k-char runner rewritten into a 28k-char full game). Always give
  // per-file edits a generous completion budget instead of sizing it from the
  // old content length, otherwise the JSON is truncated and the file update is
  // silently dropped.
  const budget = PER_FILE_EDIT_MAX_TOKENS;
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const maxTokens = attempt === 0 ? budget : PER_FILE_EDIT_RETRY_MAX_TOKENS;
    const messages = attempt === 0
      ? baseMessages
      : [
          ...baseMessages,
          {
            role: 'user' as const,
            content: `Your previous output was rejected: ${(lastError instanceof Error ? lastError.message : String(lastError)).slice(0, 400)}. Return the corrected, complete valid JSON for ${input.path} only with the full updated content; keep the implementation focused but do not drop requested features or return changed=false merely to save space.`,
          },
        ];
    const response = await input.callModel(input.provider, {
      messages,
      temperature: 0.2,
      maxTokens,
      timeoutMs: CODE_MODEL_TIMEOUT_MS,
      disableReasoning: true,
    });
    try {
      const raw = extractModelJson(response.content);
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Model file edit output was not a JSON object.');
      const record = raw as Record<string, unknown>;
      const reply = typeof record.reply === 'string' ? record.reply.slice(0, MAX_CODE_REPLY_CHARS) : '';
      if (record.changed === false) {
        if (input.mustChange) {
          throw new Error(`The edit plan requires ${input.path} to change, but the model returned changed=false.`);
        }
        return { path: input.path, changed: false, content: input.content, reply, model: response.model ?? null, usage: response.usage };
      }
      if (record.changed !== true) throw new Error('Model file edit output must include a boolean changed field.');
      if (typeof record.content !== 'string' || !record.content.trim()) {
        throw new Error('Model file edit output with changed=true omitted content.');
      }
      if (input.mustChange && record.content === input.content) {
        throw new Error(`The edit plan requires ${input.path} to change, but the returned content was identical.`);
      }
      return {
        path: input.path,
        changed: record.content !== input.content,
        content: record.content,
        reply,
        model: response.model ?? null,
        usage: response.usage,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const raw = response.raw as { choices?: Array<{ finish_reason?: unknown }> } | undefined;
      const finishReason = raw?.choices?.[0]?.finish_reason;
      lastError = new Error(
        typeof finishReason === 'string' && finishReason !== 'stop'
          ? `${message} (finish_reason=${finishReason})`
          : message,
      );
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Model file edit failed.');
}

async function generatePerFileCodeEdit(
  input: GenerateCodeEditInput,
  callModel: CodeModelCall,
  usages: Array<ChatUsageDTO | undefined>,
): Promise<{
  changed: boolean;
  files: CodeFileMap;
  changedFiles: string[];
  reply: string;
  model: string | null;
  usage?: ChatUsageDTO;
}> {
  const paths = Object.keys(input.currentFiles);
  // Plan first so each file edit knows exactly what to implement (and which
  // files genuinely remain unchanged), then edit files sequentially so the
  // provider is not asked to produce several large rewrites at once.
  const plan = await planPerFileEdit(input, callModel, usages);
  const plannedPaths = plan
    ? paths.filter((path) => (plan.files[path]?.action ?? 'keep') !== 'keep')
    : paths;
  const pathsToEdit = plannedPaths.length > 0 ? plannedPaths : paths;

  const nextFiles: CodeFileMap = { ...input.currentFiles };
  const changedFiles: string[] = [];
  let changed = false;
  let reply = '';
  let model: string | null = null;
  for (const filePath of pathsToEdit) {
    const filePlan = plan?.files[filePath];
    const plannedChange = Boolean(filePlan && filePlan.action !== 'keep');
    const result = await editSingleCodeFile({
      path: filePath,
      content: input.currentFiles[filePath] ?? '',
      otherPaths: paths.filter((path) => path !== filePath),
      instruction: input.instruction,
      ...(plan?.summary ? { planSummary: plan.summary } : {}),
      ...(filePlan?.instructions ? { fileInstructions: filePlan.instructions } : {}),
      // If planning failed, still require the main code files to change for a
      // substantial requirement instead of silently accepting a CSS-only no-op.
      mustChange: plannedChange || (!plan && input.instruction.length > 300 && /^src\/.+\.(tsx|jsx|ts|js)$/.test(filePath)),
      ...(input.appName ? { appName: input.appName } : {}),
      provider: input.provider,
      callModel,
    });
    usages.push(result.usage);
    if (result.changed) {
      nextFiles[filePath] = result.content;
      changedFiles.push(filePath);
      changed = true;
    }
    if (!reply && result.reply.trim()) reply = result.reply.trim();
    if (!model && result.model) model = result.model;
  }
  if (changed) {
    const validation = validateCodeFiles(nextFiles);
    if (!validation.ok) throw new Error(validation.error);
  }
  return {
    changed,
    files: nextFiles,
    changedFiles: changedFiles.sort(),
    reply: plan?.summary || reply,
    model,
    usage: sumUsage(usages),
  };
}

/** Apply a requirement edit to generated React/HTML files (model-only; no deterministic rewrite). */
export async function generateEditedCodeFiles(input: GenerateCodeEditInput): Promise<CodeGenerationOutcome> {
  const ready = codeModelReady(input.provider, input.remoteReady);
  const unchanged = (
    reply: string,
    fallbackReason?: string,
    usage?: ChatUsageDTO,
  ): CodeGenerationOutcome => ({
    files: input.currentFiles,
    changed: false,
    source: 'deterministic',
    model: null,
    reply,
    ...(fallbackReason ? { fallbackReason } : {}),
    ...(usage ? { usage } : {}),
  });
  if (!ready) {
    return unchanged('这个代码应用需要可用的远程模型才能按新需求修改源码；当前版本保持不变。');
  }

  const callModel = input.callModel ?? callChatCompletion;
  if (shouldUsePerFileEdit(input.currentFiles, input.instruction)) {
    const usages: Array<ChatUsageDTO | undefined> = [];
    try {
      const result = await generatePerFileCodeEdit(input, callModel, usages);
      if (!result.changed) {
        return {
          files: input.currentFiles,
          changed: false,
          source: 'model',
          model: result.model,
          ...(result.usage ? { usage: result.usage } : {}),
          changedFiles: [],
          reply: result.reply || 'No code change was needed for this request.',
        };
      }
      if (stableFilesKey(result.files) === stableFilesKey(input.currentFiles)) {
        return {
          files: input.currentFiles,
          changed: false,
          source: 'model',
          model: result.model,
          ...(result.usage ? { usage: result.usage } : {}),
          changedFiles: [],
          reply: result.reply || 'No code change was needed for this request.',
        };
      }
      return {
        files: result.files,
        changed: true,
        source: 'model',
        model: result.model,
        ...(result.usage ? { usage: result.usage } : {}),
        changedFiles: result.changedFiles,
        reply: result.reply || 'Model updated the generated source files.',
      };
    } catch (error) {
      return unchanged(
        '模型源码修改失败，当前版本保持不变；请稍后重试。',
        redactProviderError(error, [input.provider.apiKey]),
        sumUsage(usages),
      );
    }
  }

  try {
    const attempt = await requestCodeModel({
      provider: input.provider,
      callModel,
      messages: [
        {
          role: 'system',
          content: [CODE_EDIT_SYSTEM_PROMPT, buildAgentSkillsPrompt('alex')].filter(Boolean).join('\n\n'),
        },
        {
          role: 'user',
          content: JSON.stringify({
            instruction: input.instruction,
            ...(input.appName ? { appName: input.appName } : {}),
            files: input.currentFiles,
          }),
        },
      ],
      parse: (content) => {
        const raw = extractModelJson(content);
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Model code edit output was not a JSON object.');
        const record = raw as Record<string, unknown>;
        if (record.changed === false) {
          return { changed: false as const, reply: typeof record.reply === 'string' ? record.reply.slice(0, MAX_CODE_REPLY_CHARS) : '' };
        }
        if (record.changed !== true) throw new Error('Model code edit output must include a boolean changed field.');
        const validation = validateCodeFiles(record.files);
        if (!validation.ok) throw new Error(validation.error);
        return {
          changed: true as const,
          reply: typeof record.reply === 'string' && record.reply.trim() ? record.reply.slice(0, MAX_CODE_REPLY_CHARS) : 'Model updated the generated source files.',
          files: validation.files,
        };
      },
    });

    if (!attempt.value.changed || !attempt.value.files) {
      return {
        files: input.currentFiles,
        changed: false,
        source: 'model',
        model: attempt.model,
        ...(attempt.usage ? { usage: attempt.usage } : {}),
        reply: attempt.value.reply || 'No code change was needed for this request.',
      };
    }
    if (stableFilesKey(attempt.value.files) === stableFilesKey(input.currentFiles)) {
      return {
        files: input.currentFiles,
        changed: false,
        source: 'model',
        model: attempt.model,
        ...(attempt.usage ? { usage: attempt.usage } : {}),
        reply: attempt.value.reply || 'No code change was needed for this request.',
      };
    }
    return {
      files: attempt.value.files,
      changed: true,
      source: 'model',
      model: attempt.model,
      ...(attempt.usage ? { usage: attempt.usage } : {}),
      changedFiles: diffChangedFiles(input.currentFiles, attempt.value.files),
      reply: attempt.value.reply,
    };
  } catch (error) {
    return unchanged(
      '模型源码修改失败，当前版本保持不变；请稍后重试。',
      redactProviderError(error, [input.provider.apiKey]),
    );
  }
}
