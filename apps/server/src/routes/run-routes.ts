import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { ok, type SseEvent } from '@atomkit/shared';
import { prisma } from '../db.js';
import { agentMessageToDTO, critiqueToDTO, proposalToDTO } from '../serializers.js';
import { listEvents } from '../events/event-service.js';
import { eventBus } from '../events/event-bus.js';
import { getRunOrThrow, listProjectRuns, requestStop } from '../services/run-service.js';

interface RunParams {
  runId: string;
}

export async function runRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/projects/:projectId/runs', async (request) => {
    const { projectId } = request.params as { projectId: string };
    return ok(await listProjectRuns(projectId));
  });

  app.get('/api/runs/:runId', async (request) => {
    const { runId } = request.params as RunParams;
    return ok(await getRunOrThrow(runId));
  });

  app.post('/api/runs/:runId/stop', async (request) => {
    const { runId } = request.params as RunParams;
    return ok(await requestStop(runId));
  });

  app.get('/api/runs/:runId/agent-messages', async (request) => {
    const { runId } = request.params as RunParams;
    await getRunOrThrow(runId);
    const rows = await prisma.agentMessage.findMany({ where: { runId }, orderBy: { sequence: 'asc' } });
    return ok(rows.map(agentMessageToDTO));
  });

  app.get('/api/runs/:runId/proposals', async (request) => {
    const { runId } = request.params as RunParams;
    await getRunOrThrow(runId);
    const rows = await prisma.agentProposal.findMany({ where: { runId }, orderBy: { createdAt: 'asc' } });
    return ok(rows.map(proposalToDTO));
  });

  app.get('/api/runs/:runId/critiques', async (request) => {
    const { runId } = request.params as RunParams;
    await getRunOrThrow(runId);
    const rows = await prisma.agentCritique.findMany({ where: { runId }, orderBy: { createdAt: 'asc' } });
    return ok(rows.map(critiqueToDTO));
  });

  app.get('/api/runs/:runId/negotiation', async (request) => {
    const { runId } = request.params as RunParams;
    const run = await getRunOrThrow(runId);
    const [proposalRows, critiqueRows] = await Promise.all([
      prisma.agentProposal.findMany({ where: { runId }, orderBy: { createdAt: 'asc' } }),
      prisma.agentCritique.findMany({ where: { runId }, orderBy: { createdAt: 'asc' } }),
    ]);
    const proposals = proposalRows.map(proposalToDTO);
    const critiques = critiqueRows.map(critiqueToDTO);
    const roundNumbers = [...new Set(proposals.map((proposal) => proposal.round))].sort((a, b) => a - b);
    const rounds = roundNumbers.map((round) => {
      const roundProposals = proposals.filter((proposal) => proposal.round === round);
      const proposalIds = new Set(roundProposals.map((proposal) => proposal.id));
      const roundCritiques = critiques.filter((critique) => proposalIds.has(critique.proposalId));
      const blockingOpen = roundCritiques.some((critique) => critique.verdict === 'blocking');
      return {
        round,
        topicKey: roundProposals[0]?.topicKey ?? `round-${round}`,
        status: run.status === 'succeeded' ? 'consensus' : blockingOpen ? 'critiquing' : 'open',
        proposalIds: roundProposals.map((proposal) => proposal.id),
        critiqueIds: roundCritiques.map((critique) => critique.id),
        decision: run.status === 'succeeded' ? 'Accepted validated AppSpec and created version.' : null,
        blockingOpen,
        startedAt: roundProposals[0]?.createdAt ?? run.createdAt,
        completedAt: run.finishedAt,
      };
    });
    return ok({ run, rounds, proposals, critiques, consensusReached: run.status === 'succeeded' });
  });

  app.get('/api/runs/:runId/events', async (request: FastifyRequest<{ Params: RunParams; Querystring: { afterSequence?: string } }>, reply: FastifyReply) => {
    const { runId } = request.params;
    await getRunOrThrow(runId);
    const afterSequence = Number(request.query.afterSequence ?? 0) || 0;
    const accept = request.headers.accept ?? '';

    if (accept.includes('application/json') && !accept.includes('text/event-stream')) {
      return ok(await listEvents(runId, afterSequence));
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });

    const write = (event: SseEvent): void => {
      reply.raw.write(`id: ${event.sequence}\n`);
      reply.raw.write(`event: ${event.type}\n`);
      reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    const missed = await listEvents(runId, afterSequence);
    missed.forEach(write);

    const unsubscribe = eventBus.subscribe(runId, (event) => {
      if (event.sequence > afterSequence) write(event);
    });
    const heartbeat = setInterval(() => {
      reply.raw.write(': heartbeat\n\n');
    }, 25_000);

    request.raw.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
      reply.raw.end();
    });
  });
}
