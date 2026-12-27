import type { FastifyInstance } from 'fastify';
import { VersionPatchSchema, buildVirtualFiles, ok, readVirtualFile } from '@atomkit/shared';
import { prisma } from '../db.js';
import { AppError } from '../app-error.js';
import { getVersion, listVersions, parseCodeFiles, regenerateSummary, restoreVersion, updateVersion } from '../services/version-service.js';
import { resolveRunProvider } from '../services/provider-service.js';
import { getSeedRecords } from '@atomkit/shared';

function codeLanguageForPath(filePath: string): string {
  if (filePath.endsWith('.ts') || filePath.endsWith('.tsx')) return 'typescript';
  if (filePath.endsWith('.js') || filePath.endsWith('.jsx')) return 'javascript';
  if (filePath.endsWith('.css')) return 'css';
  if (filePath.endsWith('.html')) return 'html';
  if (filePath.endsWith('.json')) return 'json';
  return 'text';
}

async function loadCurrentCodeFiles(projectId: string): Promise<{ versionId: string; files: Record<string, string> } | null> {
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { currentVersionId: true } });
  if (!project?.currentVersionId) return null;
  const version = await prisma.appVersion.findUnique({
    where: { id: project.currentVersionId },
    select: { artifactKind: true, codeFilesJson: true },
  });
  if (!version || version.artifactKind !== 'code') return null;
  return { versionId: project.currentVersionId, files: parseCodeFiles(version.codeFilesJson) };
}

export async function versionRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/projects/:projectId/versions', async (request) => {
    const { projectId } = request.params as { projectId: string };
    return ok(await listVersions(projectId));
  });

  app.get('/api/projects/:projectId/versions/:versionId', async (request) => {
    const { versionId } = request.params as { projectId: string; versionId: string };
    return ok(await getVersion(versionId, true));
  });

  app.patch('/api/projects/:projectId/versions/:versionId', async (request) => {
    const { projectId, versionId } = request.params as { projectId: string; versionId: string };
    const parsed = VersionPatchSchema.safeParse(request.body);
    if (!parsed.success) throw AppError.badRequest('validation_error', 'Invalid version patch.', parsed.error.flatten());
    return ok(await updateVersion(projectId, versionId, parsed.data));
  });

  app.post('/api/projects/:projectId/versions/:versionId/restore', async (request) => {
    const { projectId, versionId } = request.params as { projectId: string; versionId: string };
    const version = await restoreVersion(projectId, versionId);
    return ok(version);
  });

  app.get('/api/projects/:projectId/versions/:versionId/summary', async (request) => {
    const { versionId } = request.params as { projectId: string; versionId: string };
    return ok(await getVersion(versionId, true));
  });

  app.post('/api/projects/:projectId/versions/:versionId/summary', async (request) => {
    const { projectId, versionId } = request.params as { projectId: string; versionId: string };
    const body = (request.body ?? {}) as { providerOverride?: Parameters<typeof resolveRunProvider>[0] };
    const provider = resolveRunProvider(body.providerOverride);
    return ok(await regenerateSummary(projectId, versionId, provider));
  });

  // Compatible alias for clients that use the action-style resource name.
  app.post('/api/projects/:projectId/versions/:versionId/summarize', async (request) => {
    const { projectId, versionId } = request.params as { projectId: string; versionId: string };
    const body = (request.body ?? {}) as { providerOverride?: Parameters<typeof resolveRunProvider>[0] };
    const provider = resolveRunProvider(body.providerOverride);
    return ok(await regenerateSummary(projectId, versionId, provider));
  });

  app.get('/api/projects/:projectId/files', async (request) => {
    const { projectId } = request.params as { projectId: string };
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw AppError.notFound('project_not_found', 'Project not found.');
    const codeArtifact = await loadCurrentCodeFiles(projectId);
    if (codeArtifact) {
      const files = Object.entries(codeArtifact.files)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([filePath, content]) => ({
          path: filePath,
          name: filePath.split('/').pop() ?? filePath,
          language: codeLanguageForPath(filePath),
          description: 'Generated source file',
          size: content.length,
        }));
      return ok(files);
    }
    const spec = JSON.parse(project.workingSpecJson);
    const files = buildVirtualFiles(spec, getSeedRecords(spec)).map(({ content: _content, ...meta }) => meta);
    return ok(files);
  });

  app.get('/api/projects/:projectId/files/content', async (request) => {
    const { projectId } = request.params as { projectId: string };
    const query = request.query as { path?: string };
    if (!query.path) throw AppError.badRequest('path_required', 'File path query parameter is required.');
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw AppError.notFound('project_not_found', 'Project not found.');
    const codeArtifact = await loadCurrentCodeFiles(projectId);
    if (codeArtifact) {
      const content = codeArtifact.files[query.path];
      if (content === undefined) throw AppError.notFound('file_not_found', 'Generated source file not found.');
      return ok({
        path: query.path,
        name: query.path.split('/').pop() ?? query.path,
        language: codeLanguageForPath(query.path),
        description: 'Generated source file',
        size: content.length,
        content,
      });
    }
    const spec = JSON.parse(project.workingSpecJson);
    const file = readVirtualFile(spec, query.path, getSeedRecords(spec));
    if (!file) throw AppError.notFound('file_not_found', 'Virtual file not found.');
    return ok(file);
  });

  app.get('/api/projects/:projectId/export', async (request) => {
    const { projectId } = request.params as { projectId: string };
    const query = request.query as { format?: string };
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw AppError.notFound('project_not_found', 'Project not found.');
    const spec = JSON.parse(project.workingSpecJson);
    if (query.format && query.format !== 'json') {
      throw AppError.badRequest('format_unsupported', 'The P0 export format is a JSON artifact bundle. ZIP export is a P1 enhancement.');
    }
    const codeArtifact = await loadCurrentCodeFiles(projectId);
    if (codeArtifact) {
      return ok({
        project: { id: project.id, name: project.name, exportedAt: new Date().toISOString() },
        artifactKind: 'code',
        versionId: codeArtifact.versionId,
        spec,
        files: codeArtifact.files,
      });
    }
    const files = buildVirtualFiles(spec, getSeedRecords(spec));
    return ok({
      project: { id: project.id, name: project.name, exportedAt: new Date().toISOString() },
      spec,
      files: Object.fromEntries(files.map((file) => [file.path, file.content])),
    });
  });
}
