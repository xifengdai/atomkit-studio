import type { FastifyInstance, FastifyReply } from 'fastify';
import { ok } from '@atomkit/shared';
import { prisma } from '../db.js';
import { AppError } from '../app-error.js';
import { parseCodeFiles } from '../services/version-service.js';
import {
  SANDBOX_CONTENT_SECURITY_POLICY,
  resolveBuiltCodeFile,
} from '../services/code-sandbox-service.js';

interface ProjectParams {
  projectId: string;
}

interface CodePreviewParams extends ProjectParams {
  '*': string;
}

export function applySandboxHeaders(reply: FastifyReply, contentType: string): void {
  reply
    .header('Content-Type', contentType)
    .header('Content-Security-Policy', SANDBOX_CONTENT_SECURITY_POLICY)
    .header('X-Content-Type-Options', 'nosniff')
    .header('Referrer-Policy', 'no-referrer')
    .header('Cache-Control', 'no-cache');
}

/**
 * Artifact endpoints for the generic AppSpec runtime and the generated
 * React/HTML code sandbox. Built code is always served as inert static files
 * (strict CSP, sandboxed iframe) — never executed on the server.
 */
export async function artifactRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/projects/:projectId/artifact', async (request) => {
    const { projectId } = request.params as ProjectParams;
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw AppError.notFound('project_not_found', 'Project not found.');
    const spec = JSON.parse(project.workingSpecJson) as unknown;
    if (!project.currentVersionId) {
      return ok({ artifactKind: 'appspec', spec, code: null });
    }
    const version = await prisma.appVersion.findUnique({ where: { id: project.currentVersionId } });
    if (version?.artifactKind === 'code') {
      const files = parseCodeFiles(version.codeFilesJson);
      return ok({
        artifactKind: 'code',
        spec,
        code: {
          versionId: version.id,
          versionLabel: version.label,
          buildStatus: version.codeBuildStatus,
          buildLog: version.codeBuildLog,
          buildId: version.codeBuildId,
          files: Object.keys(files).sort(),
          previewUrl: `/api/projects/${projectId}/code-preview/index.html?v=${version.id}`,
        },
      });
    }
    return ok({ artifactKind: 'appspec', spec, code: null });
  });

  app.get('/api/projects/:projectId/code-preview/*', async (request, reply) => {
    const { projectId, '*': wildcard } = request.params as CodePreviewParams;
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project?.currentVersionId) throw AppError.notFound('code_artifact_not_found', 'No generated code artifact is available.');
    const version = await prisma.appVersion.findUnique({ where: { id: project.currentVersionId } });
    if (!version || version.artifactKind !== 'code' || version.codeBuildStatus !== 'built') {
      throw AppError.notFound('code_artifact_not_found', 'No generated code artifact is available.');
    }
    const file = await resolveBuiltCodeFile(version.codeBuildId, wildcard || 'index.html');
    if (!file) throw AppError.notFound('code_file_not_found', 'Generated code file not found.');
    applySandboxHeaders(reply, file.contentType);
    return reply.send(file.content);
  });
}
