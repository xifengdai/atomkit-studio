import {
  ARK_AGENT_PLAN_PRESET,
  DETERMINISTIC_PRESET,
  OPENAI_COMPATIBLE_PRESET,
  mapLegacyGeneratorMode,
  maskSecret,
  normalizeMultiAgentMode,
  type ChatRequestDTO,
  type ChatResponseDTO,
  type MultiAgentMode,
  type ProviderKind,
  ProviderOverrideSchema,
  type ProviderOverride,
  type ProviderPresetDTO,
  type ProviderStatusDTO,
  type ProviderTestRequest,
  type ProviderTestResult,
} from '@atomkit/shared';
import { env } from '../env.js';
import { AppError } from '../app-error.js';
import { readEphemeralCredential, storeEphemeralCredential } from './credential-store.js';
import { redactProviderError } from './error-redaction.js';

export interface ResolvedProvider {
  id: string;
  kind: ProviderKind;
  protocol: 'openai' | 'anthropic' | 'local';
  label: string;
  baseUrl: string;
  model: string | null;
  apiKey?: string;
  source: ProviderStatusDTO['source'];
  capabilities: ProviderStatusDTO['capabilities'];
}

export interface PersistedProviderOverride extends Omit<ProviderOverride, 'apiKey'> {
  credentialId?: string;
}

export function toPersistedProviderOverride(
  override: unknown,
  scope: string,
): PersistedProviderOverride | undefined {
  if (override === undefined || override === null) return undefined;

  // Parse at the persistence boundary. Zod strips unknown fields, including a
  // client-supplied credentialId that must never select another credential.
  const parsed = ProviderOverrideSchema.safeParse(override);
  if (!parsed.success) {
    throw AppError.badRequest('invalid_provider_override', 'Provider override is invalid.', parsed.error.flatten());
  }

  const { apiKey, baseUrl, ...safeOverride } = parsed.data;
  if (apiKey && !env.providerAllowBrowserKey) {
    throw AppError.unauthorized('browser_key_disabled', 'Browser-supplied provider keys are disabled by server policy.');
  }

  const normalizedBaseUrl = baseUrl ? normalizeSafeRemoteBaseUrl(baseUrl) : undefined;
  const persistedOverride: PersistedProviderOverride = {
    ...safeOverride,
    ...(normalizedBaseUrl ? { baseUrl: normalizedBaseUrl } : {}),
  };
  if (!apiKey) return persistedOverride;

  return {
    ...persistedOverride,
    credentialId: storeEphemeralCredential(apiKey, scope),
  };
}

export function resolvePersistedProviderOverride(
  stored: unknown,
  scope: string,
): ProviderOverride | undefined {
  if (!stored || typeof stored !== 'object') return undefined;

  const record = stored as Record<string, unknown>;
  const ephemeralApiKey = readEphemeralCredential(record.credentialId, scope);
  // Legacy rows may contain a previously persisted key. New writes never store
  // apiKey; keeping the read fallback avoids breaking an existing local DB.
  const legacyApiKey = typeof record.apiKey === 'string' ? record.apiKey : undefined;
  const apiKey = ephemeralApiKey ?? legacyApiKey;
  const { apiKey: _storedApiKey, credentialId: _credentialId, ...safeFields } = record;
  const parsed = ProviderOverrideSchema.safeParse(safeFields);
  if (!parsed.success) return undefined;

  return {
    ...parsed.data,
    ...(apiKey ? { apiKey } : {}),
  };
}

const REMOTE_CAPABILITIES: ProviderStatusDTO['capabilities'] = {
  chat: true,
  structuredJson: true,
  toolCalling: true,
  usage: true,
};

const LOCAL_CAPABILITIES: ProviderStatusDTO['capabilities'] = {
  chat: true,
  structuredJson: true,
  toolCalling: true,
  usage: false,
};

export function configuredMultiAgentMode(): MultiAgentMode {
  return mapLegacyGeneratorMode(process.env.GENERATOR_MODE) ?? normalizeMultiAgentMode(env.multiAgentMode);
}

function kindFromEnv(): ProviderKind {
  const value = env.modelProvider;
  if (value === 'openai-compatible' || value === 'anthropic-compatible' || value === 'deterministic') return value;
  return 'ark-agent-plan';
}

function presetForKind(kind: ProviderKind): ProviderPresetDTO {
  if (kind === 'openai-compatible') return OPENAI_COMPATIBLE_PRESET;
  if (kind === 'deterministic') return DETERMINISTIC_PRESET;
  if (kind === 'anthropic-compatible') {
    return {
      id: 'anthropic-compatible',
      kind: 'anthropic-compatible',
      label: 'Anthropic-compatible endpoint',
      protocol: 'anthropic',
      baseUrl: 'https://api.anthropic.com',
      model: 'claude-sonnet-5',
      notes: 'Reserved provider protocol in this exam slice.',
    };
  }
  return ARK_AGENT_PLAN_PRESET;
}

export function globalProviderConfig(): ResolvedProvider {
  const kind = kindFromEnv();
  const preset = presetForKind(kind);
  const apiKey = kind === 'ark-agent-plan' ? env.arkApiKey : kind === 'openai-compatible' ? env.openaiApiKey : '';
  const baseUrl = kind === 'ark-agent-plan' ? env.arkBaseUrl : kind === 'openai-compatible' ? env.openaiBaseUrl || preset.baseUrl : preset.baseUrl;
  const model = kind === 'ark-agent-plan' ? env.arkModel : kind === 'openai-compatible' ? env.openaiModel || preset.model : preset.model;
  return {
    id: kind,
    kind,
    protocol: preset.protocol,
    label: preset.label,
    baseUrl: baseUrl.replace(/\/$/, ''),
    model,
    apiKey: apiKey || undefined,
    source: apiKey ? 'env' : 'fallback',
    capabilities: kind === 'deterministic' ? LOCAL_CAPABILITIES : REMOTE_CAPABILITIES,
  };
}

export function providerStatus(override?: { apiKey?: string; kind?: ProviderKind; baseUrl?: string; model?: string }): ProviderStatusDTO {
  const resolved = resolveRunProvider(override);
  const mode = configuredMultiAgentMode();
  const remoteReady = Boolean(resolved.apiKey) && resolved.kind !== 'deterministic';
  const brainReady = remoteReady && mode !== 'deterministic';
  const orchestrationMode: ProviderStatusDTO['orchestrationMode'] = brainReady ? 'multi-agent-real' : 'multi-agent-local';
  const statusMessage = brainReady
    ? `${resolved.label} key is configured. Model-generated role turns will be attempted, with the persistent Rule Agent protocol as the safe fallback.`
    : remoteReady && mode === 'deterministic'
      ? `${resolved.label} key is configured, but MULTI_AGENT_MODE=deterministic forces offline Rule Agents; no remote model calls are made.`
      : 'No usable remote model key is available for this provider/origin; the same persistent proposal/critique/revision protocol runs with deterministic Rule Agents.';

  return {
    activeProviderId: remoteReady ? resolved.kind : 'deterministic',
    kind: remoteReady ? resolved.kind : 'deterministic',
    label: remoteReady ? resolved.label : `${resolved.label} preset · offline Rule Agents`,
    protocol: remoteReady ? resolved.protocol : 'local',
    source: resolved.source,
    baseUrl: remoteReady ? resolved.baseUrl : DETERMINISTIC_PRESET.baseUrl,
    model: remoteReady ? resolved.model : DETERMINISTIC_PRESET.model,
    keyConfigured: Boolean(resolved.apiKey),
    keyHint: maskSecret(resolved.apiKey),
    multiAgentMode: mode,
    orchestrationMode,
    negotiationEngine: brainReady ? 'model-brain-with-rule-fallback' : 'persistent-rule-agents',
    capabilities: remoteReady ? REMOTE_CAPABILITIES : LOCAL_CAPABILITIES,
    message: statusMessage,
  };
}

const ALLOWED_REMOTE_HOSTS = new Set(['ark.cn-beijing.volces.com', 'api.openai.com', 'api.anthropic.com', 'openai.azure.com']);

function isLoopbackHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return normalized === 'localhost'
    || normalized === '127.0.0.1'
    || normalized === '::1';
}

export function normalizeSafeRemoteBaseUrl(baseUrl: string): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw AppError.badRequest('invalid_base_url', 'Provider base URL is not valid.');
  }

  if (url.username || url.password) {
    throw AppError.badRequest(
      'invalid_base_url_credentials',
      'Provider base URL must not contain userinfo credentials. Use the dedicated API key field instead.',
    );
  }
  if (url.search || url.hash) {
    throw AppError.badRequest(
      'invalid_base_url_query',
      'Provider base URL must not contain query parameters or fragments; send credentials through the API key field.',
    );
  }

  const loopback = isLoopbackHostname(url.hostname);
  if (url.protocol !== 'https:' && !loopback) {
    throw AppError.badRequest('invalid_base_url', 'Remote provider base URL must use HTTPS.');
  }
  if (loopback && !env.providerAllowLoopbackBaseUrl) {
    throw AppError.badRequest(
      'loopback_base_url_disabled',
      'Loopback provider base URLs are disabled in this deployment. Set PROVIDER_ALLOW_LOOPBACK_BASE_URL=true only for local development.',
    );
  }
  if (!env.providerAllowCustomBaseUrl && !ALLOWED_REMOTE_HOSTS.has(url.hostname) && !loopback) {
    throw AppError.badRequest(
      'custom_base_url_disabled',
      'Custom provider hosts are disabled in this demo. Set PROVIDER_ALLOW_CUSTOM_BASE_URL=true only in a trusted deployment.',
    );
  }

  return `${url.origin}${url.pathname}`.replace(/\/+$/, '');
}

export function assertSafeRemoteBaseUrl(baseUrl: string): void {
  normalizeSafeRemoteBaseUrl(baseUrl);
}

export function resolveRunProvider(override?: {
  kind?: ProviderKind;
  baseUrl?: string;
  model?: string;
  apiKey?: string;
}): ResolvedProvider {
  const global = globalProviderConfig();
  if (!override) return global;
  if (override.apiKey && !env.providerAllowBrowserKey) {
    throw AppError.unauthorized('browser_key_disabled', 'Browser-supplied provider keys are disabled by server policy.');
  }
  const safeOverrideBaseUrl = override.baseUrl ? normalizeSafeRemoteBaseUrl(override.baseUrl) : undefined;
  const kind = override.kind ?? global.kind;
  const preset = presetForKind(kind);
  const baseUrl = (safeOverrideBaseUrl || global.baseUrl || preset.baseUrl).replace(/\/$/, '');
  const model = override.model || global.model || preset.model;
  const inheritsGlobalCredential = !override.apiKey
    && kind === global.kind
    && baseUrl === global.baseUrl.replace(/\/$/, '');
  const apiKey = override.apiKey || (inheritsGlobalCredential ? global.apiKey : undefined);

  return {
    id: override.apiKey ? `run-${kind}` : kind,
    kind,
    protocol: preset.protocol,
    label: preset.label,
    baseUrl,
    model,
    apiKey: apiKey || undefined,
    source: override.apiKey ? 'run-override' : inheritsGlobalCredential ? global.source : 'fallback',
    capabilities: kind === 'deterministic' ? LOCAL_CAPABILITIES : REMOTE_CAPABILITIES,
  };
}

function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`;
}

/**
 * Map the generic "skip hidden reasoning" intent to provider-specific fields.
 * Ark Agent Plan's `ark-code-latest` spends `max_tokens` on hidden reasoning,
 * which can leave `choices[0].message.content` empty; the Plan endpoint accepts
 * the Ark-style `thinking` switch. Other OpenAI-compatible providers receive
 * no vendor-specific field.
 */
function reasoningControlFields(provider: ResolvedProvider, request: ChatRequestDTO): Record<string, unknown> {
  if (!request.disableReasoning) return {};
  let hostname = '';
  try {
    hostname = new URL(provider.baseUrl).hostname.toLowerCase();
  } catch {
    hostname = '';
  }
  const isArk = provider.kind === 'ark-agent-plan'
    || hostname === 'ark.cn-beijing.volces.com'
    || hostname.endsWith('.volces.com');
  return isArk ? { thinking: { type: 'disabled' } } : {};
}

export async function callChatCompletion(provider: ResolvedProvider, request: ChatRequestDTO): Promise<ChatResponseDTO> {
  if (provider.protocol !== 'openai') {
    throw AppError.badRequest('provider_protocol_unsupported', 'This demo slice implements the OpenAI-compatible chat completions protocol.');
  }
  if (!provider.apiKey) throw AppError.badRequest('provider_key_missing', 'Provider API key is not configured.');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), request.timeoutMs ?? env.modelTimeoutMs);
  const retries = Math.max(0, env.modelMaxRetries);
  let lastError: unknown;

  try {
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        const response = await fetch(joinUrl(provider.baseUrl, '/chat/completions'), {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${provider.apiKey}`,
          },
          body: JSON.stringify({
            model: request.model ?? provider.model ?? undefined,
            messages: request.messages,
            temperature: request.temperature ?? 0.2,
            max_tokens: request.maxTokens ?? 900,
            ...(request.responseJson ? { response_format: { type: 'json_object' } } : {}),
            ...reasoningControlFields(provider, request),
          }),
          signal: controller.signal,
          // Base URLs are validated; do not let an allowed provider response
          // pivot this server-side request to an arbitrary redirect target.
          redirect: 'error',
        });
        const raw = await response.json().catch(() => null);
        if (!response.ok) {
          const message = raw?.error?.message || raw?.message || `Provider responded with HTTP ${response.status}`;
          throw new Error(message);
        }
        const content = raw?.choices?.[0]?.message?.content;
        if (typeof content !== 'string') throw new Error('Provider response did not contain choices[0].message.content.');
        return {
          content,
          model: raw?.model ?? provider.model ?? null,
          usage: raw?.usage
            ? {
                promptTokens: raw.usage.prompt_tokens,
                completionTokens: raw.usage.completion_tokens,
                totalTokens: raw.usage.total_tokens,
              }
            : undefined,
          raw,
        };
      } catch (error) {
        lastError = error;
        if (attempt === retries) break;
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
      }
    }
    if (lastError instanceof Error && lastError.name === 'AbortError') {
      throw new AppError(504, 'provider_timeout', 'Provider request timed out.');
    }
    throw new AppError(
      502,
      'provider_request_failed',
      redactProviderError(lastError, [provider.apiKey]),
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function testProviderConnection(input: ProviderTestRequest): Promise<ProviderTestResult> {
  const started = Date.now();
  const kind = input.kind ?? kindFromEnv();
  if (kind === 'deterministic') {
    return { ok: true, kind, label: DETERMINISTIC_PRESET.label, model: DETERMINISTIC_PRESET.model, latencyMs: 1, message: 'Offline Rule Agent brain is available.' };
  }
  const global = globalProviderConfig();
  const provider = resolveRunProvider({
    kind,
    baseUrl: input.baseUrl,
    model: input.model,
    apiKey: input.apiKey,
  });
  if (!provider.apiKey) {
    return {
      ok: false,
      kind,
      label: presetForKind(kind).label,
      model: provider.model,
      latencyMs: Date.now() - started,
      message: 'No API key was provided or configured for this provider.',
    };
  }
  const response = await callChatCompletion(provider, {
    messages: [{ role: 'user', content: 'Reply with the single word: ok' }],
    maxTokens: 64,
    temperature: 0,
    timeoutMs: 12000,
    disableReasoning: true,
  });
  return {
    ok: true,
    kind,
    label: presetForKind(kind).label,
    model: response.model,
    latencyMs: Date.now() - started,
    message: 'Connection and chat completion succeeded.',
    sample: response.content.slice(0, 120),
  };
}
