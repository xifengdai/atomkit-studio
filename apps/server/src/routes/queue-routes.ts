import type { FastifyInstance } from 'fastify';
import { CreateQueueItemSchema, UpdateQueueItemSchema, ok } from '@atomkit/shared';
import { AppError } from '../app-error.js';
import {
  deleteQueueItem,
  enqueueItem,
  listQueue,
  setQueuePaused,
  updateQueueItem,
} from '../services/queue-service.js';
import { listInteractions, respondToInteraction } from '../services/interaction-service.js';
import { redactProviderError } from '../services/error-redaction.js';
import { continueRunWithInteraction, drainProjectQueue } from '../agents/orchestrator.js';

export async function queueAndInteractionRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/projects/:projectId/queue', async (request) => {
    const { projectId } = request.params as { projectId: string };
    return ok(await listQueue(projectId));
  });

  app.post('/api/projects/:projectId/queue', async (request, reply) => {
    const { projectId } = request.params as { projectId: string };
    const parsed = CreateQueueItemSchema.safeParse(request.body);
    if (!parsed.success) throw AppError.badRequest('validation_error', 'Invalid queue item.', parsed.error.flatten());
    const item = await enqueueItem({ projectId, ...parsed.data });
    reply.code(201);
    void drainProjectQueue(projectId).catch((error: unknown) => {
      request.log.error({ error: redactProviderError(error) }, 'Queue drain failed');
    });
    return ok(item);
  });

  app.patch('/api/projects/:projectId/queue/:itemId', async (request) => {
    const { projectId, itemId } = request.params as { projectId: string; itemId: string };
    const parsed = UpdateQueueItemSchema.safeParse(request.body);
    if (!parsed.success) throw AppError.badRequest('validation_error', 'Invalid queue update.', parsed.error.flatten());
    return ok(await updateQueueItem(projectId, itemId, parsed.data));
  });

  app.delete('/api/projects/:projectId/queue/:itemId', async (request) => {
    const { projectId, itemId } = request.params as { projectId: string; itemId: string };
    await deleteQueueItem(projectId, itemId);
    return ok({ id: itemId, deleted: true });
  });

  app.post('/api/projects/:projectId/queue/pause', async (request) => {
    const { projectId } = request.params as { projectId: string };
    const result = await setQueuePaused(projectId, true);
    return ok({ ...result, paused: result.queuePaused });
  });

  app.post('/api/projects/:projectId/queue/resume', async (request) => {
    const { projectId } = request.params as { projectId: string };
    const result = await setQueuePaused(projectId, false);
    void drainProjectQueue(projectId).catch((error: unknown) => {
      request.log.error({ error: redactProviderError(error) }, 'Queue drain failed');
    });
    return ok({ ...result, paused: result.queuePaused });
  });

  app.post('/api/projects/:projectId/queue/:itemId/send', async (request) => {
    const { projectId, itemId } = request.params as { projectId: string; itemId: string };
    const item = await updateQueueItem(projectId, itemId, { position: 0, status: 'queued' });
    void drainProjectQueue(projectId).catch((error: unknown) => {
      request.log.error({ error: redactProviderError(error) }, 'Queue drain failed');
    });
    return ok(item);
  });

  app.get('/api/projects/:projectId/interactions', async (request) => {
    const { projectId } = request.params as { projectId: string };
    return ok(await listInteractions(projectId));
  });

  app.post('/api/projects/:projectId/interactions/:interactionId/respond', async (request) => {
    const { projectId, interactionId } = request.params as { projectId: string; interactionId: string };
    const body = (request.body ?? {}) as {
      responseText?: string;
      optionId?: string;
      response?: unknown;
      answers?: Array<{ questionId?: string; value?: unknown }>;
    };
    const result = await respondToInteraction(projectId, interactionId, body);
    if (result.interaction.runId) {
      // Replayed answers must also attempt recovery; the run CAS ensures only
      // one awaiting_approval -> queued transition actually starts execution.
      void continueRunWithInteraction(result.interaction).catch((error: unknown) => {
        request.log.error(
          { interactionId, error: redactProviderError(error) },
          'Failed to continue run after interaction response',
        );
      });
    }
    return ok(result.interaction);
  });
}
