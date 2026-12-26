import type { FastifyInstance } from 'fastify';
import { ok, type AppSpec } from '@atomkit/shared';
import { prisma } from '../db.js';
import { AppError } from '../app-error.js';
import { createRecord, deleteRecord, getEntity, listRecords, updateRecord } from '../services/record-service.js';

interface EntityParams {
  projectId: string;
  entity: string;
  recordId?: string;
}

async function loadProjectSpec(projectId: string): Promise<AppSpec> {
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { workingSpecJson: true } });
  if (!project) throw AppError.notFound('project_not_found', 'Project not found.');
  return JSON.parse(project.workingSpecJson) as AppSpec;
}

export async function dataRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/projects/:projectId/data/:entity', async (request) => {
    const { projectId, entity } = request.params as EntityParams;
    const spec = await loadProjectSpec(projectId);
    const entityDef = getEntity(spec, entity);
    return ok(await listRecords(projectId, entityDef.name));
  });

  app.post('/api/projects/:projectId/data/:entity', async (request, reply) => {
    const { projectId, entity } = request.params as EntityParams;
    const spec = await loadProjectSpec(projectId);
    const entityDef = getEntity(spec, entity);
    const record = await createRecord(projectId, entityDef, request.body);
    reply.code(201);
    return ok(record);
  });

  app.patch('/api/projects/:projectId/data/:entity/:recordId', async (request) => {
    const { projectId, entity, recordId } = request.params as Required<EntityParams>;
    const spec = await loadProjectSpec(projectId);
    const entityDef = getEntity(spec, entity);
    return ok(await updateRecord(projectId, entityDef, recordId, request.body));
  });

  app.delete('/api/projects/:projectId/data/:entity/:recordId', async (request) => {
    const { projectId, entity, recordId } = request.params as Required<EntityParams>;
    const spec = await loadProjectSpec(projectId);
    const entityDef = getEntity(spec, entity);
    await deleteRecord(projectId, entityDef.name, recordId);
    return ok({ id: recordId, deleted: true });
  });
}
