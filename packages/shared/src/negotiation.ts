import { z } from 'zod';

export const AGENT_ROLES = ['mike', 'emma', 'bob', 'alex', 'validator', 'iris', 'system'] as const;
export type AgentRole = (typeof AGENT_ROLES)[number];

export const AGENT_DISPLAY_NAMES: Record<AgentRole, string> = {
  mike: 'Mike · Team Leader',
  emma: 'Emma · Product Manager',
  bob: 'Bob · Architect',
  alex: 'Alex · Engineer',
  validator: 'Validator · Tool Gate',
  iris: 'Iris · Research',
  system: 'AtomKit Runtime',
};

export const RUN_STATUSES = ['queued', 'running', 'awaiting_approval', 'succeeded', 'failed', 'stopped'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const RUN_PHASES = ['queued', 'planning', 'negotiating', 'generating', 'validating', 'summarizing', 'succeeded', 'failed', 'stopped'] as const;
export type RunPhase = (typeof RUN_PHASES)[number];

export const PROPOSAL_STATUSES = ['proposed', 'critiqued', 'revised', 'accepted', 'rejected', 'arbitrated'] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const CRITIQUE_VERDICTS = ['approved', 'minor_change', 'blocking'] as const;
export type CritiqueVerdict = (typeof CRITIQUE_VERDICTS)[number];

export const INTERACTION_KINDS = ['question', 'approval', 'choice'] as const;
export type InteractionKind = (typeof INTERACTION_KINDS)[number];

export const INTERACTION_STATUSES = ['pending', 'answered', 'dismissed', 'expired'] as const;
export type InteractionStatus = (typeof INTERACTION_STATUSES)[number];

export const QUEUE_STATUSES = ['queued', 'processing', 'sent', 'failed', 'cancelled'] as const;
export type QueueStatus = (typeof QUEUE_STATUSES)[number];

export const AgentMessageSchema = z.object({
  id: z.string(),
  runId: z.string(),
  sequence: z.number().int().nonnegative(),
  round: z.number().int().nonnegative().default(0),
  fromAgent: z.enum(AGENT_ROLES),
  toAgent: z.enum(AGENT_ROLES).optional(),
  kind: z.enum(['message', 'thought', 'tool_call', 'tool_result', 'decision', 'system', 'proposal', 'critique']).default('message'),
  topicKey: z.string().optional(),
  proposalId: z.string().optional(),
  parentMessageId: z.string().optional(),
  content: z.string(),
  payload: z.unknown().optional(),
  confidence: z.number().min(0).max(1).optional(),
  durationMs: z.number().int().nonnegative().optional(),
  promptTokens: z.number().int().nonnegative().optional(),
  completionTokens: z.number().int().nonnegative().optional(),
  createdAt: z.string(),
});
export type AgentMessageDTO = z.infer<typeof AgentMessageSchema>;

export const AgentProposalSchema = z.object({
  id: z.string(),
  runId: z.string(),
  round: z.number().int().nonnegative(),
  topicKey: z.string(),
  authorAgent: z.enum(AGENT_ROLES),
  kind: z.enum(['plan', 'architecture', 'app-spec', 'revision', 'decision']),
  baseVersionId: z.string().nullable().optional(),
  parentProposalId: z.string().nullable().optional(),
  status: z.enum(PROPOSAL_STATUSES),
  title: z.string(),
  rationale: z.string(),
  payload: z.unknown(),
  confidence: z.number().min(0).max(1).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AgentProposalDTO = z.infer<typeof AgentProposalSchema>;

export const AgentCritiqueSchema = z.object({
  id: z.string(),
  runId: z.string(),
  proposalId: z.string(),
  reviewerAgent: z.enum(AGENT_ROLES),
  verdict: z.enum(CRITIQUE_VERDICTS),
  severity: z.enum(['info', 'warning', 'error']).default('warning'),
  content: z.string(),
  issues: z.array(z.object({ path: z.string(), message: z.string(), severity: z.enum(['error', 'warning']).default('error') })).default([]),
  suggestedPatch: z.unknown().optional(),
  createdAt: z.string(),
});
export type AgentCritiqueDTO = z.infer<typeof AgentCritiqueSchema>;

export const NegotiationRoundSchema = z.object({
  round: z.number().int().nonnegative(),
  topicKey: z.string(),
  status: z.enum(['open', 'critiquing', 'revising', 'voting', 'consensus', 'arbitrated', 'stopped']),
  proposalIds: z.array(z.string()),
  critiqueIds: z.array(z.string()),
  decision: z.string().nullable(),
  blockingOpen: z.boolean(),
  startedAt: z.string(),
  completedAt: z.string().nullable(),
});
export type NegotiationRoundDTO = z.infer<typeof NegotiationRoundSchema>;

export const AgentInteractionSchema = z.object({
  id: z.string(),
  runId: z.string().nullable(),
  projectId: z.string(),
  kind: z.enum(INTERACTION_KINDS),
  status: z.enum(INTERACTION_STATUSES),
  title: z.string(),
  prompt: z.string(),
  schema: z.unknown().optional(),
  options: z
    .array(z.object({ id: z.string(), label: z.string(), description: z.string().optional() }))
    .optional(),
  response: z.unknown().optional(),
  responseText: z.string().optional(),
  createdByAgent: z.enum(AGENT_ROLES).optional(),
  expiresAt: z.string().nullable().optional(),
  answeredAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AgentInteractionDTO = z.infer<typeof AgentInteractionSchema>;

export const PromptQueueItemSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  clientMessageId: z.string().optional(),
  content: z.string(),
  position: z.number().int().nonnegative(),
  status: z.enum(QUEUE_STATUSES),
  requestedBy: z.string().default('reviewer'),
  selection: z.unknown().optional(),
  providerOverride: z.unknown().optional(),
  lastError: z.string().nullable().optional(),
  sentAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PromptQueueItemDTO = z.infer<typeof PromptQueueItemSchema>;

export const RunDetailSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  messageId: z.string().nullable(),
  status: z.enum(RUN_STATUSES),
  phase: z.enum(RUN_PHASES).optional(),
  currentStep: z.string().nullable().optional(),
  orchestrationMode: z.enum(['multi-agent-real', 'multi-agent-local', 'single-agent']),
  generatorMode: z.enum(['deterministic', 'auto', 'real']),
  providerId: z.string().nullable().optional(),
  provider: z.string().nullable().optional(),
  providerSource: z.string().nullable().optional(),
  model: z.string().nullable().optional(),
  promptTokens: z.number().int().nonnegative().default(0),
  completionTokens: z.number().int().nonnegative().default(0),
  totalTokens: z.number().int().nonnegative().default(0),
  error: z.string().nullable().optional(),
  cancelRequested: z.boolean().default(false),
  startedAt: z.string().nullable().optional(),
  finishedAt: z.string().nullable().optional(),
  createdAt: z.string(),
});
export type RunDetailDTO = z.infer<typeof RunDetailSchema>;

export const SSE_EVENT_TYPES = [
  'run.updated',
  'agent.turn.started',
  'agent.turn.completed',
  'agent.message.created',
  'agent.proposal.created',
  'agent.critique.created',
  'negotiation.round.started',
  'negotiation.round.completed',
  'consensus.reached',
  'interaction.requested',
  'interaction.answered',
  'queue.updated',
  'version.created',
  'version.summary.updated',
  'provider.status',
  'project.updated',
  'log',
  'done',
] as const;
export type SseEventType = (typeof SSE_EVENT_TYPES)[number];

export interface SseEvent<T = unknown> {
  id: string;
  runId: string;
  sequence: number;
  type: SseEventType | string;
  agent?: AgentRole;
  message?: string;
  payload?: T;
  createdAt: string;
}

export const CreateInteractionResponseSchema = z.object({
  responseText: z.string().max(5000).optional(),
  optionId: z.string().max(120).optional(),
  response: z.unknown().optional(),
});
export type CreateInteractionResponse = z.infer<typeof CreateInteractionResponseSchema>;

export const CreateQueueItemSchema = z.object({
  content: z.string().min(1).max(12000),
  clientMessageId: z.string().max(160).optional(),
  selection: z.unknown().optional(),
  providerOverride: z.unknown().optional(),
  position: z.number().int().nonnegative().optional(),
});
export type CreateQueueItemInput = z.infer<typeof CreateQueueItemSchema>;

export const UpdateQueueItemSchema = z.object({
  content: z.string().min(1).max(12000).optional(),
  position: z.number().int().nonnegative().optional(),
  status: z.enum(QUEUE_STATUSES).optional(),
});
export type UpdateQueueItemInput = z.infer<typeof UpdateQueueItemSchema>;
