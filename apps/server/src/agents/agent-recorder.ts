import type { AgentRole, AgentCritiqueDTO, AgentMessageDTO, AgentProposalDTO } from '@atomkit/shared';
import { prisma } from '../db.js';
import { appendEvent } from '../events/event-service.js';
import { agentMessageToDTO, critiqueToDTO, proposalToDTO } from '../serializers.js';

export interface RecordAgentMessageInput {
  runId: string;
  fromAgent: AgentRole;
  toAgent?: AgentRole;
  content: string;
  kind?: AgentMessageDTO['kind'];
  round?: number;
  topicKey?: string;
  proposalId?: string;
  parentMessageId?: string;
  confidence?: number;
  durationMs?: number;
  payload?: unknown;
  emitTurnEvents?: boolean;
}

export async function recordAgentMessage(input: RecordAgentMessageInput): Promise<AgentMessageDTO> {
  const aggregate = await prisma.agentMessage.aggregate({ where: { runId: input.runId }, _max: { sequence: true } });
  const sequence = (aggregate._max.sequence ?? 0) + 1;
  const startedAt = Date.now();

  if (input.emitTurnEvents !== false) {
    await appendEvent({
      runId: input.runId,
      type: 'agent.turn.started',
      agent: input.fromAgent,
      message: `${input.fromAgent} started a bounded turn`,
      payload: { sequence, topicKey: input.topicKey, kind: input.kind ?? 'message' },
    });
  }

  const row = await prisma.agentMessage.create({
    data: {
      runId: input.runId,
      sequence,
      round: input.round ?? 0,
      fromAgent: input.fromAgent,
      toAgent: input.toAgent ?? null,
      kind: input.kind ?? 'message',
      topicKey: input.topicKey ?? null,
      proposalId: input.proposalId ?? null,
      parentMessageId: input.parentMessageId ?? null,
      content: input.content,
      payloadJson: input.payload === undefined ? null : JSON.stringify(input.payload),
      confidence: input.confidence ?? null,
      durationMs: input.durationMs ?? Date.now() - startedAt,
    },
  });
  const dto = agentMessageToDTO(row);
  await appendEvent({ runId: input.runId, type: 'agent.message.created', agent: input.fromAgent, message: input.content, payload: dto });
  if (input.emitTurnEvents !== false) {
    await appendEvent({ runId: input.runId, type: 'agent.turn.completed', agent: input.fromAgent, message: `${input.fromAgent} completed turn`, payload: { sequence, durationMs: dto.durationMs } });
  }
  return dto;
}

export interface RecordProposalInput {
  runId: string;
  round: number;
  topicKey: string;
  authorAgent: AgentRole;
  kind: AgentProposalDTO['kind'];
  title: string;
  rationale: string;
  payload: unknown;
  parentProposalId?: string;
  baseVersionId?: string;
  status?: AgentProposalDTO['status'];
  confidence?: number;
  contentMessage?: string;
}

export async function recordProposal(input: RecordProposalInput): Promise<AgentProposalDTO> {
  const row = await prisma.agentProposal.create({
    data: {
      runId: input.runId,
      round: input.round,
      topicKey: input.topicKey,
      authorAgent: input.authorAgent,
      kind: input.kind,
      title: input.title,
      rationale: input.rationale,
      payloadJson: JSON.stringify(input.payload),
      parentProposalId: input.parentProposalId ?? null,
      baseVersionId: input.baseVersionId ?? null,
      status: input.status ?? 'proposed',
      confidence: input.confidence ?? 0.82,
    },
  });
  const dto = proposalToDTO(row);
  await appendEvent({ runId: input.runId, type: 'agent.proposal.created', agent: input.authorAgent, message: input.title, payload: dto });
  await recordAgentMessage({
    runId: input.runId,
    fromAgent: input.authorAgent,
    toAgent: 'mike',
    kind: 'proposal',
    round: input.round,
    topicKey: input.topicKey,
    proposalId: dto.id,
    content: input.contentMessage ?? `${input.title}\n\n${input.rationale}`,
    payload: dto,
  });
  return dto;
}

export interface RecordCritiqueInput {
  runId: string;
  proposalId: string;
  reviewerAgent: AgentRole;
  verdict: AgentCritiqueDTO['verdict'];
  content: string;
  severity?: AgentCritiqueDTO['severity'];
  issues?: AgentCritiqueDTO['issues'];
  suggestedPatch?: unknown;
  round?: number;
  topicKey?: string;
}

export async function recordCritique(input: RecordCritiqueInput): Promise<AgentCritiqueDTO> {
  const row = await prisma.agentCritique.create({
    data: {
      runId: input.runId,
      proposalId: input.proposalId,
      reviewerAgent: input.reviewerAgent,
      verdict: input.verdict,
      severity: input.severity ?? (input.verdict === 'blocking' ? 'error' : 'warning'),
      content: input.content,
      issuesJson: input.issues ? JSON.stringify(input.issues) : null,
      suggestedPatchJson: input.suggestedPatch === undefined ? null : JSON.stringify(input.suggestedPatch),
    },
  });
  if (input.verdict === 'blocking') {
    await prisma.agentProposal.update({ where: { id: input.proposalId }, data: { status: 'critiqued' } });
  } else {
    await prisma.agentProposal.update({ where: { id: input.proposalId }, data: { status: 'accepted' } });
  }
  const dto = critiqueToDTO(row);
  await appendEvent({ runId: input.runId, type: 'agent.critique.created', agent: input.reviewerAgent, message: input.content, payload: dto });
  await recordAgentMessage({
    runId: input.runId,
    fromAgent: input.reviewerAgent,
    toAgent: 'alex',
    kind: 'critique',
    round: input.round ?? 0,
    topicKey: input.topicKey,
    proposalId: input.proposalId,
    content: input.content,
    payload: dto,
  });
  return dto;
}
