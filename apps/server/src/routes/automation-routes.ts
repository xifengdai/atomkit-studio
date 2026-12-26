import type { FastifyInstance } from 'fastify';
import { ok } from '@atomkit/shared';
import {
  createAutomation,
  deleteAutomation,
  getAutomationDTO,
  listAutomationRuns,
  listAutomations,
  startAutomationRunNow,
  updateAutomation,
} from '../services/automation-service.js';

interface AutomationParams {
  automationId: string;
}

export async function automationRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/automations', async (request) => {
    const query = request.query as { workspaceId?: string };
    const workspaceId = typeof query.workspaceId === 'string' && query.workspaceId.trim()
      ? query.workspaceId.trim()
      : undefined;
    return ok(await listAutomations(workspaceId));
  });

  app.post('/api/automations', async (request, reply) => {
    const automation = await createAutomation(request.body);
    reply.code(201);
    return ok(automation);
  });

  app.get('/api/automations/:automationId', async (request) => {
    const { automationId } = request.params as AutomationParams;
    return ok(await getAutomationDTO(automationId));
  });

  app.patch('/api/automations/:automationId', async (request) => {
    const { automationId } = request.params as AutomationParams;
    return ok(await updateAutomation(automationId, request.body));
  });

  app.delete('/api/automations/:automationId', async (request) => {
    const { automationId } = request.params as AutomationParams;
    return ok(await deleteAutomation(automationId));
  });

  app.get('/api/automations/:automationId/runs', async (request) => {
    const { automationId } = request.params as AutomationParams;
    return ok(await listAutomationRuns(automationId));
  });

  app.post('/api/automations/:automationId/run-now', async (request, reply) => {
    const { automationId } = request.params as AutomationParams;
    const run = await startAutomationRunNow(automationId, 'manual');
    reply.code(202);
    return ok(run);
  });
}
