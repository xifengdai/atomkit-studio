import type { AgentEvent } from './types';

export const RUN_EVENT_NAMES = [
  'run.updated',
  'agent.turn.started',
  'agent.turn.completed',
  'agent.message.created',
  'agent.proposal.created',
  'agent.critique.created',
  'spec.generated',
  'spec.generation.fallback',
  'code.generated',
  'code.generation.fallback',
  'code.build.failed',
  'preview.verified',
  'preview.failed',
  'negotiation.round.started',
  'negotiation.round.completed',
  'consensus.reached',
  'interaction.requested',
  'interaction.answered',
  'queue.updated',
  'version.created',
  'version.summary.updated',
  'provider.status',
  'provider.credential.unavailable',
  'project.updated',
  'log',
  'done',
] as const;

export function normalizeRunEvent(raw: unknown): AgentEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const event = raw as Partial<AgentEvent> & { agent?: string | null };
  if (typeof event.sequence !== 'number' || typeof event.type !== 'string') return null;

  const sequence = event.sequence;
  const type = event.type;
  const agent = event.agent ?? event.agentRole ?? null;

  return {
    ...event,
    sequence,
    type,
    agent,
    agentRole: event.agentRole ?? agent,
    title: event.title ?? humanizeRunEventType(type),
  };
}

export function humanizeRunEventType(type: string): string {
  const labels: Record<string, string> = {
    'run.updated': 'Run update',
    'agent.turn.started': 'Agent turn started',
    'agent.turn.completed': 'Agent turn completed',
    'agent.message.created': 'Agent message',
    'agent.proposal.created': 'Proposal created',
    'agent.critique.created': 'Critique created',
    'spec.generated': 'AppSpec generated',
    'spec.generation.fallback': 'AppSpec fallback',
    'code.generated': 'Generated code built',
    'code.generation.fallback': 'Code generation fallback',
    'code.build.failed': 'Code build failed',
    'preview.verified': 'Preview verified',
    'preview.failed': 'Preview verification failed',
    'negotiation.round.started': 'Negotiation round started',
    'negotiation.round.completed': 'Negotiation round completed',
    'consensus.reached': 'Consensus reached',
    'interaction.requested': 'Question requested',
    'interaction.answered': 'Question answered',
    'queue.updated': 'Queue updated',
    'version.created': 'Version created',
    'version.summary.updated': 'Version summary updated',
    'provider.status': 'Provider status',
    'provider.credential.unavailable': 'Provider credential unavailable',
    'project.updated': 'Project updated',
    done: 'Run finished',
  };
  return labels[type] ?? type.replaceAll('.', ' ');
}
