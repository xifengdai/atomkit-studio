import type { FastifyInstance } from 'fastify';
import { ok, type AppSpec } from '@atomkit/shared';
import { prisma } from '../db.js';
import { AppError } from '../app-error.js';
import { createRecord, deleteRecord, getEntity, listRecords, updateRecord } from '../services/record-service.js';
import { createVersion, parseCodeFiles, type CreateCodeArtifactInput } from '../services/version-service.js';
import { resolveBuiltCodeFile } from '../services/code-sandbox-service.js';
import { applySandboxHeaders } from './artifact-routes.js';

async function loadPublishedContext(slug: string) {
  const site = await prisma.publishedSite.findUnique({ where: { slug } });
  if (!site || !site.isPublished) throw AppError.notFound('site_not_found', 'Published site not found or unpublished.');
  const version = await prisma.appVersion.findUnique({ where: { id: site.versionId } });
  if (!version) throw AppError.notFound('version_not_found', 'Published version is missing.');
  const spec = JSON.parse(version.specJson) as AppSpec;
  return { site, version, spec };
}

function publicSiteDTO(site: {
  id: string;
  projectId: string;
  versionId: string;
  slug: string;
  title: string;
  description: string | null;
  category: string | null;
  showInDiscover: boolean;
  viewCount: number;
  remixCount: number;
  publishedAt: Date;
  updatedAt: Date;
}) {
  return {
    ...site,
    publishedAt: site.publishedAt.toISOString(),
    updatedAt: site.updatedAt.toISOString(),
  };
}

export async function publicRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/discover', async () => {
    const sites = await prisma.publishedSite.findMany({
      where: { isPublished: true, showInDiscover: true },
      orderBy: { publishedAt: 'desc' },
      take: 50,
    });
    return ok(sites.map(publicSiteDTO));
  });

  app.get('/api/public/sites/:slug', async (request) => {
    const { slug } = request.params as { slug: string };
    const context = await loadPublishedContext(slug);
    await prisma.publishedSite.update({ where: { id: context.site.id }, data: { viewCount: { increment: 1 } } });
    const isCode = context.version.artifactKind === 'code';
    return ok({
      site: publicSiteDTO(context.site),
      spec: context.spec,
      version: { id: context.version.id, versionNumber: context.version.versionNumber, label: context.version.label },
      artifactKind: isCode ? 'code' : 'appspec',
      code: isCode
        ? {
            buildStatus: context.version.codeBuildStatus,
            buildId: context.version.codeBuildId,
            files: Object.keys(parseCodeFiles(context.version.codeFilesJson)).sort(),
            previewUrl: `/api/public/sites/${encodeURIComponent(slug)}/code/index.html?v=${context.version.id}`,
          }
        : null,
    });
  });

  app.get('/api/public/sites/:slug/code/*', async (request, reply) => {
    const { slug, '*': wildcard } = request.params as { slug: string; '*': string };
    const context = await loadPublishedContext(slug);
    if (context.version.artifactKind !== 'code' || context.version.codeBuildStatus !== 'built') {
      throw AppError.notFound('code_artifact_not_found', 'No generated code artifact is available.');
    }
    const file = await resolveBuiltCodeFile(context.version.codeBuildId, wildcard || 'index.html');
    if (!file) throw AppError.notFound('code_file_not_found', 'Generated code file not found.');
    applySandboxHeaders(reply, file.contentType);
    return reply.send(file.content);
  });

  app.post('/api/public/sites/:slug/remix', async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const context = await loadPublishedContext(slug);
    const body = (request.body ?? {}) as { name?: string; projectName?: string; copyData?: boolean };
    const requestedName = body.projectName ?? body.name;
    const shouldCopyData = body.copyData !== false;
    const project = await prisma.project.create({
      data: {
        workspaceId: 'local',
        name: requestedName?.trim() || `${context.site.title} Remix`,
        prompt: `Remix from public app /p/${slug}`,
        templateId: context.spec.templateId ?? null,
        teamMode: true,
        inputMode: 'build',
        workingSpecJson: JSON.stringify(context.spec),
      },
    });
    const sourceArtifact: CreateCodeArtifactInput | undefined = context.version.artifactKind === 'code'
      ? {
          kind: 'code',
          files: parseCodeFiles(context.version.codeFilesJson),
          buildStatus: context.version.codeBuildStatus === 'built' ? 'built' : 'failed',
          buildLog: context.version.codeBuildLog,
          buildId: context.version.codeBuildId,
        }
      : undefined;
    const version = await createVersion({
      projectId: project.id,
      spec: context.spec,
      source: 'remix',
      intent: `Remix of ${context.site.title} (${slug})`,
      creatorDisplayName: 'Reviewer',
      ...(sourceArtifact ? { artifact: sourceArtifact } : {}),
    });

    const sourceRecords = shouldCopyData
      ? await prisma.entityRecord.findMany({ where: { projectId: context.site.projectId }, take: 500 })
      : [];
    if (sourceRecords.length > 0) {
      await prisma.entityRecord.createMany({
        data: sourceRecords.map((record) => ({
          projectId: project.id,
          entityName: record.entityName,
          dataJson: record.dataJson,
        })),
      });
    }
    await prisma.publishedSite.update({ where: { id: context.site.id }, data: { remixCount: { increment: 1 } } });

    reply.code(201);
    return ok({
      projectId: project.id,
      redirectUrl: `/chat/${project.id}`,
      version,
      copiedRecords: sourceRecords.length,
    });
  });

  app.get('/api/public/sites/:slug/data/:entity', async (request) => {
    const { slug, entity } = request.params as { slug: string; entity: string };
    const context = await loadPublishedContext(slug);
    const entityDef = getEntity(context.spec, entity);
    return ok(await listRecords(context.site.projectId, entityDef.name));
  });

  app.post('/api/public/sites/:slug/data/:entity', async (request, reply) => {
    const { slug, entity } = request.params as { slug: string; entity: string };
    const context = await loadPublishedContext(slug);
    if (context.spec.settings?.publicCreation === false) {
      throw AppError.unauthorized('public_creation_disabled', 'This app does not allow public record creation.');
    }
    const entityDef = getEntity(context.spec, entity);
    const record = await createRecord(context.site.projectId, entityDef, request.body);
    reply.code(201);
    return ok(record);
  });

  app.patch('/api/public/sites/:slug/data/:entity/:recordId', async (request) => {
    const { slug, entity, recordId } = request.params as { slug: string; entity: string; recordId: string };
    const context = await loadPublishedContext(slug);
    const entityDef = getEntity(context.spec, entity);
    return ok(await updateRecord(context.site.projectId, entityDef, recordId, request.body));
  });

  app.delete('/api/public/sites/:slug/data/:entity/:recordId', async (request) => {
    const { slug, entity, recordId } = request.params as { slug: string; entity: string; recordId: string };
    const context = await loadPublishedContext(slug);
    const entityDef = getEntity(context.spec, entity);
    await deleteRecord(context.site.projectId, entityDef.name, recordId);
    return ok({ id: recordId, deleted: true });
  });
}
