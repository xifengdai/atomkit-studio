import { describe, expect, it } from 'vitest';
import { normalizeRunEvent, RUN_EVENT_NAMES } from './run-events';

describe('run event normalization', () => {
  it('maps server agent field to the web AgentEvent role field', () => {
    const event = normalizeRunEvent({
      sequence: 7,
      type: 'agent.proposal.created',
      agent: 'emma',
      message: 'MVP scope',
    });

    expect(event).toMatchObject({
      sequence: 7,
      type: 'agent.proposal.created',
      agent: 'emma',
      agentRole: 'emma',
      title: 'Proposal created',
      message: 'MVP scope',
    });
  });

  it('rejects malformed SSE payloads', () => {
    expect(normalizeRunEvent(null)).toBeNull();
    expect(normalizeRunEvent({ type: 'done' })).toBeNull();
    expect(normalizeRunEvent({ sequence: 1 })).toBeNull();
  });

  it('covers every named SSE event emitted by the server contract', () => {
    expect(RUN_EVENT_NAMES).toContain('agent.critique.created');
    expect(RUN_EVENT_NAMES).toContain('consensus.reached');
    expect(RUN_EVENT_NAMES).toContain('interaction.requested');
  });
});
