import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ok } from '@atomkit/shared';
import { AppError } from '../app-error.js';
import {
  createWorkspace,
  deleteWorkspace,
  listWorkspaces,
  updateWorkspace,
} from '../services/workspace-service.js';

const AGENT_KEYS = ['mike', 'emma', 'bob', 'alex'] as const;

const WorkspaceBodySchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(400).nullish(),
  agentMode: z.enum(['system', 'solo', 'team']).optional(),
  model: z.string().trim().max(120).nullish(),
  providerRef: z.string().trim().max(120).nullish(),
  enabledAgents: z.array(z.enum(AGENT_KEYS)).max(4).optional(),
});

const WorkspacePatchSchema = WorkspaceBodySchema.partial();

interface WorkspaceParams {
  workspaceId: string;
}

export async function workspaceRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/workspaces', async () => ok(await listWorkspaces()));

  app.post('/api/workspaces', async (request, reply) => {
    const parsed = WorkspaceBodySchema.safeParse(request.body);
    if (!parsed.success) throw AppError.badRequest('validation_error', 'Invalid workspace request.', parsed.error.flatten());
    const workspace = await createWorkspace(parsed.data);
    reply.code(201);
    return ok(workspace);
  });

  app.get('/api/workspaces/:workspaceId', async (request) => {
    const { workspaceId } = request.params as WorkspaceParams;
    const workspaces = await listWorkspaces();
    const workspace = workspaces.find((item) => item.id === workspaceId);
    if (!workspace) throw AppError.notFound('workspace_not_found', 'Workspace not found.');
    return ok(workspace);
  });

  app.patch('/api/workspaces/:workspaceId', async (request) => {
    const { workspaceId } = request.params as WorkspaceParams;
    const parsed = WorkspacePatchSchema.safeParse(request.body);
    if (!parsed.success) throw AppError.badRequest('validation_error', 'Invalid workspace update.', parsed.error.flatten());
    return ok(await updateWorkspace(workspaceId, parsed.data));
  });

  app.delete('/api/workspaces/:workspaceId', async (request) => {
    const { workspaceId } = request.params as WorkspaceParams;
    return ok(await deleteWorkspace(workspaceId));
  });
}
