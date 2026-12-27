import { rm } from 'node:fs/promises';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import {
  AppSpecSchema,
  CreateMessageRequestSchema,
  CreateProjectRequestSchema,
  UpdateProjectRequestSchema,
  ok,
  parseAppSpec,
} from '@atomkit/shared';
import { prisma } from '../db.js';
import { env } from '../env.js';
import { AppError } from '../app-error.js';
import { messageToDTO, projectToDTO } from '../serializers.js';
import { findActiveRun } from '../services/run-service.js';
import { listProjectTranscript } from '../services/chat-transcript-service.js';
import { buildProgressStatusReport } from '../services/progress-status-service.js';
import { isProgressStatusPrompt } from '../services/chat-intent.js';
import { queuePromptForActiveRun, startRunForNewMessage } from '../agents/orchestrator.js';
import { createProjectWithInitialRun } from '../services/project-creation-service.js';
import { isValidBuildId } from '../services/code-sandbox-service.js';

export async function projectRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/health', async () => ok({ status: 'ok', service: 'atomkit-server', time: new Date().toISOString() }));

  app.get('/api/projects', async (request) => {
    const query = request.query as { filter?: string; q?: string; pageSize?: unknown; workspaceId?: string };
    const where: {
      starred?: boolean;
      workspaceId?: string;
      OR?: Array<{ name: { contains: string } } | { prompt: { contains: string } }>;
    } = {};

    if (query.filter === 'starred') where.starred = true;
    if (typeof query.workspaceId === 'string' && query.workspaceId.trim()) {
      where.workspaceId = query.workspaceId.trim();
    }

    const search = typeof query.q === 'string' ? query.q.trim() : '';
    if (search) {
      where.OR = [{ name: { contains: search } }, { prompt: { contains: search } }];
    }

    // Fastify may hand us arrays/objects for repeated or bracket params; only a
    // plain string is parsed, everything else safely falls back to the default.
    const rawPageSize = typeof query.pageSize === 'string' ? query.pageSize : '100';
    const requestedPageSize = Number.parseInt(rawPageSize, 10);
    const pageSize = Number.isFinite(requestedPageSize)
      ? Math.min(Math.max(requestedPageSize, 1), 100)
      : 100;

    const rows = await prisma.project.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: pageSize,
    });
    return ok(rows.map(projectToDTO));
  });

  app.post('/api/projects', async (request, reply) => {
    const parsed = CreateProjectRequestSchema.safeParse(request.body);
    if (!parsed.success) throw AppError.badRequest('validation_error', 'Invalid project request.', parsed.error.flatten());
    const input = parsed.data;

    const result = await createProjectWithInitialRun({
      prompt: input.prompt,
      name: input.name,
      templateId: input.templateId,
      workspaceId: input.workspaceId,
      teamMode: input.teamMode,
      inputMode: input.inputMode,
      guided: input.guided,
      providerOverride: input.providerOverride,
    });

    reply.code(201);
    return ok(result);
  });

  app.get('/api/projects/:projectId', async (request) => {
    const { projectId } = request.params as { projectId: string };
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw AppError.notFound('project_not_found', 'Project not found.');
    const [messageCount, versionCount, recordCount] = await Promise.all([
      prisma.message.count({ where: { projectId } }),
      prisma.appVersion.count({ where: { projectId } }),
      prisma.entityRecord.count({ where: { projectId } }),
    ]);
    return ok({ ...projectToDTO(project), counts: { messages: messageCount, versions: versionCount, records: recordCount } });
  });

  app.patch('/api/projects/:projectId', async (request) => {
    const { projectId } = request.params as { projectId: string };
    const parsed = UpdateProjectRequestSchema.safeParse(request.body);
    if (!parsed.success) throw AppError.badRequest('validation_error', 'Invalid project update.', parsed.error.flatten());
    const project = await prisma.project.update({ where: { id: projectId }, data: parsed.data }).catch(() => null);
    if (!project) throw AppError.notFound('project_not_found', 'Project not found.');
    return ok(projectToDTO(project));
  });

  app.delete('/api/projects/:projectId', async (request) => {
    const { projectId } = request.params as { projectId: string };
    const versions = await prisma.appVersion.findMany({ where: { projectId }, select: { codeBuildId: true } });
    const buildIds = [...new Set(versions.map((version) => version.codeBuildId).filter((id): id is string => Boolean(id)))];
    await prisma.project.delete({ where: { id: projectId } }).catch(() => {
      throw AppError.notFound('project_not_found', 'Project not found.');
    });
    // Remove generated-code build directories that are no longer referenced by
    // any remaining version (remix versions may share the same build id).
    for (const buildId of buildIds) {
      if (!isValidBuildId(buildId)) continue;
      const stillReferenced = await prisma.appVersion.count({ where: { codeBuildId: buildId } }).catch(() => 1);
      if (stillReferenced === 0) {
        await rm(path.join(env.codeSandboxRoot, buildId), { recursive: true, force: true }).catch(() => undefined);
      }
    }
    return ok({ id: projectId, deleted: true });
  });

  app.get('/api/projects/:projectId/messages', async (request) => {
    const { projectId } = request.params as { projectId: string };
    return ok(await listProjectTranscript(projectId));
  });

  app.get('/api/projects/:projectId/working-spec', async (request) => {
    const { projectId } = request.params as { projectId: string };
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { workingSpecJson: true, currentVersionId: true } });
    if (!project) throw AppError.notFound('project_not_found', 'Project not found.');
    return ok({ spec: JSON.parse(project.workingSpecJson), currentVersionId: project.currentVersionId });
  });

  app.put('/api/projects/:projectId/working-spec', async (request) => {
    const { projectId } = request.params as { projectId: string };
    const body = (request.body ?? {}) as { spec?: unknown };
    const parsed = AppSpecSchema.safeParse(body.spec);
    if (!parsed.success) throw AppError.badRequest('invalid_spec', 'Working spec failed schema validation.', parsed.error.flatten());
    parseAppSpec(parsed.data);
    const project = await prisma.project.update({
      where: { id: projectId },
      data: { workingSpecJson: JSON.stringify(parsed.data), name: parsed.data.name },
    });
    return ok({ spec: parsed.data, project: projectToDTO(project) });
  });

  app.post('/api/projects/:projectId/messages', async (request, reply) => {
    const { projectId } = request.params as { projectId: string };
    const parsed = CreateMessageRequestSchema.safeParse(request.body);
    if (!parsed.success) throw AppError.badRequest('validation_error', 'Invalid message request.', parsed.error.flatten());
    const input = parsed.data;
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw AppError.notFound('project_not_found', 'Project not found.');

    if (isProgressStatusPrompt(input.content)) {
      const report = await buildProgressStatusReport(projectId);
      const progressMetadata = input.selection
        ? JSON.stringify({ selection: input.selection, intent: 'progress-status' })
        : JSON.stringify({ intent: 'progress-status' });
      const [message, assistantMessage] = await prisma.$transaction([
        prisma.message.create({
          data: {
            projectId,
            role: 'user',
            content: input.content,
            clientMessageId: input.clientMessageId,
            metadataJson: progressMetadata,
          },
        }),
        prisma.message.create({
          data: {
            projectId,
            role: 'assistant',
            authorAgent: report.authorAgent,
            kind: 'progress-report',
            content: report.content,
            metadataJson: JSON.stringify(report.metadata),
          },
        }),
      ]);
      reply.code(200);
      return ok({
        progress: true,
        queued: false,
        message: messageToDTO(message),
        assistantMessage: messageToDTO(assistantMessage),
        run: report.relatedRun,
      });
    }

    const active = await findActiveRun(projectId);
    if (active) {
      const queued = await queuePromptForActiveRun({
        projectId,
        content: input.content,
        clientMessageId: input.clientMessageId,
        selection: input.selection,
        providerOverride: input.providerOverride,
      });
      reply.code(202);
      return ok({ ...queued, activeRunId: active.id });
    }

    const message = await prisma.message.create({
      data: {
        projectId,
        role: 'user',
        content: input.content,
        clientMessageId: input.clientMessageId,
        metadataJson: input.selection ? JSON.stringify({ selection: input.selection }) : null,
      },
    });
    const run = await startRunForNewMessage({
      projectId,
      messageId: message.id,
      content: input.content,
      mode: 'edit',
      options: { selection: input.selection as never, providerOverride: input.providerOverride, guided: input.guided },
    });
    reply.code(201);
    return ok({ queued: false, message: messageToDTO(message), run });
  });
}
