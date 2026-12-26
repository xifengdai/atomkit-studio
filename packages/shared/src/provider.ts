import { z } from 'zod';

export const PROVIDER_KINDS = ['ark-agent-plan', 'openai-compatible', 'anthropic-compatible', 'deterministic'] as const;
export type ProviderKind = (typeof PROVIDER_KINDS)[number];

export const PROVIDER_PROTOCOLS = ['openai', 'anthropic', 'local'] as const;
export type ProviderProtocol = (typeof PROVIDER_PROTOCOLS)[number];

export const PROVIDER_SOURCES = ['run-override', 'project', 'admin-db', 'env', 'fallback'] as const;
export type ProviderSource = (typeof PROVIDER_SOURCES)[number];

export const MULTI_AGENT_MODES = ['auto', 'real', 'deterministic'] as const;
export type MultiAgentMode = (typeof MULTI_AGENT_MODES)[number];

export interface ProviderCapabilities {
  chat: boolean;
  structuredJson: boolean;
  toolCalling: boolean;
  usage: boolean;
}

export interface ProviderStatusDTO {
  activeProviderId: string;
  kind: ProviderKind;
  label: string;
  protocol: ProviderProtocol;
  source: ProviderSource;
  baseUrl: string;
  model: string | null;
  keyConfigured: boolean;
  keyHint?: string;
  multiAgentMode: MultiAgentMode;
  orchestrationMode: 'multi-agent-real' | 'multi-agent-local' | 'single-agent';
  negotiationEngine?: 'model-brain-with-rule-fallback' | 'persistent-rule-agents';
  capabilities: ProviderCapabilities;
  message: string;
}

export interface ProviderPresetDTO {
  id: string;
  kind: ProviderKind;
  label: string;
  protocol: ProviderProtocol;
  baseUrl: string;
  model: string | null;
  docsUrl?: string;
  defaultFor?: 'ark' | 'openai' | 'local';
  notes: string;
}

export interface ProviderTestRequest {
  kind?: ProviderKind;
  baseUrl?: string;
  model?: string;
  apiKey?: string;
}

export interface ProviderTestResult {
  ok: boolean;
  kind: ProviderKind;
  label: string;
  model: string | null;
  latencyMs: number;
  message: string;
  sample?: string;
}

export interface ChatMessageDTO {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  name?: string;
  toolCallId?: string;
}

export interface ChatRequestDTO {
  messages: ChatMessageDTO[];
  model?: string;
  temperature?: number;
  maxTokens?: number;
  responseJson?: boolean;
  timeoutMs?: number;
  /**
   * Caller asks the provider to skip hidden reasoning tokens for bounded prose
   * turns. Providers that do not support such a switch ignore the intent;
   * the server maps it to provider-specific request fields where known.
   */
  disableReasoning?: boolean;
}

export interface ChatUsageDTO {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface ChatResponseDTO {
  content: string;
  model: string | null;
  usage?: ChatUsageDTO;
  raw?: unknown;
}

export const ProviderOverrideSchema = z.object({
  kind: z.enum(PROVIDER_KINDS).optional(),
  baseUrl: z.string().url().max(300).optional(),
  model: z.string().min(1).max(120).optional(),
  apiKey: z.string().min(1).max(400).optional(),
  remember: z.boolean().optional(),
});
export type ProviderOverride = z.infer<typeof ProviderOverrideSchema>;

export const ProviderTestRequestSchema = z.object({
  kind: z.enum(PROVIDER_KINDS).optional(),
  baseUrl: z.string().url().max(300).optional(),
  model: z.string().min(1).max(120).optional(),
  apiKey: z.string().min(1).max(400).optional(),
});

export const ARK_AGENT_PLAN_PRESET: ProviderPresetDTO = {
  id: 'ark-agent-plan',
  kind: 'ark-agent-plan',
  label: 'Volcengine Ark · Agent Plan',
  protocol: 'openai',
  baseUrl: 'https://ark.cn-beijing.volces.com/api/plan/v3',
  model: 'ark-code-latest',
  docsUrl: 'https://ark.volcengine.com/region:cn-beijing/docs/agent-plan-personal-other-tools',
  defaultFor: 'ark',
  notes: 'Agent Plan personal edition uses an Agent Plan-specific key and the /api/plan/v3 OpenAI-compatible lane.',
};

export const OPENAI_COMPATIBLE_PRESET: ProviderPresetDTO = {
  id: 'openai-compatible',
  kind: 'openai-compatible',
  label: 'OpenAI-compatible endpoint',
  protocol: 'openai',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4.1-mini',
  notes: 'Use for OpenAI, gateway, proxy, or another /chat/completions compatible endpoint.',
};

export const DETERMINISTIC_PRESET: ProviderPresetDTO = {
  id: 'deterministic',
  kind: 'deterministic',
  label: 'Offline Rule Agents',
  protocol: 'local',
  baseUrl: 'local://atomkit-rule-engine',
  model: 'rule-agent-brain-v1',
  defaultFor: 'local',
  notes: 'Runs the same persistent proposal/critique/revision protocol without a remote model.',
};

export const PROVIDER_PRESETS: ProviderPresetDTO[] = [
  ARK_AGENT_PLAN_PRESET,
  OPENAI_COMPATIBLE_PRESET,
  DETERMINISTIC_PRESET,
];

export function maskSecret(secret: string | undefined | null): string | undefined {
  if (!secret) return undefined;
  const value = secret.trim();
  if (value.length <= 8) return '••••';
  return `${value.slice(0, 3)}…${value.slice(-4)}`;
}

export function normalizeMultiAgentMode(value: string | undefined): MultiAgentMode {
  if (value === 'real' || value === 'deterministic') return value;
  return 'auto';
}

export function mapLegacyGeneratorMode(value: string | undefined): MultiAgentMode | undefined {
  if (!value) return undefined;
  if (value === 'deterministic') return 'deterministic';
  if (value === 'llm-only') return 'real';
  if (value === 'llm-first') return 'auto';
  return normalizeMultiAgentMode(value);
}
