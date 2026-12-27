import type { FastifyInstance } from 'fastify';
import { PublishRequestSchema, ok, validateAppSpec, type AppSpec } from '@atomkit/shared';
import { prisma } from '../db.js';
import { env } from '../env.js';
import { AppError } from '../app-error.js';
import { findActiveRun } from '../services/run-service.js';

type PublishCheck = {
  id: string;
  label: string;
  status: 'pass' | 'fail' | 'warn';
  message: string;
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'atomkit-app';
}

function siteDTO(site: {
  id: string;
  projectId: string;
  versionId: string;
  slug: string;
  title: string;
  description: string | null;
  category: string | null;
  showInDiscover: boolean;
  isPublished: boolean;
  viewCount: number;
  remixCount: number;
  publishedAt: Date;
  updatedAt: Date;
}) {
  return {
    ...site,
    publishedAt: site.publishedAt.toISOString(),
    updatedAt: site.updatedAt.toISOString(),
    publicUrl: `${env.publicBaseUrl.replace(/\/$/, '')}/p/${site.slug}`,
  };
}

async function buildChecks(projectId: string, requestedSlug?: string): Promise<{ checks: PublishCheck[]; canPublish: boolean; slug: string; spec: AppSpec; versionId: string }> {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw AppError.notFound('project_not_found', 'Project not found.');
  if (!project.currentVersionId) throw AppError.conflict('no_version', 'The first generated version is not ready yet.');
  const version = await prisma.appVersion.findUnique({ where: { id: project.currentVersionId } });
  if (!version) throw AppError.conflict('version_missing', 'Current version record is missing.');
  const spec = JSON.parse(version.specJson) as AppSpec;
  const validation = validateAppSpec(spec);
  const activeRun = await findActiveRun(projectId);
  const slug = requestedSlug ?? project.slug ?? `${slugify(spec.name)}-${project.id.slice(-6)}`;

  const slugOwner = await prisma.publishedSite.findUnique({ where: { slug } });
  const slugAvailable = !slugOwner || slugOwner.projectId === projectId;

  const isCodeArtifact = version.artifactKind === 'code';
  const codeBuildOk = isCodeArtifact && version.codeBuildStatus === 'built';
  const checks: PublishCheck[] = [
    { id: 'schema', label: 'AppSpec schema and semantic references', status: validation.valid ? 'pass' : 'fail', message: validation.valid ? 'Schema, pages, navigation and entity references are valid.' : validation.errors[0]?.message ?? 'AppSpec validation failed.' },
    { id: 'version', label: 'Immutable version', status: 'pass', message: `${version.label} is ready and will be pinned to the public site.` },
    {
      id: 'runtime',
      label: 'Interactive runtime surfaces',
      status: isCodeArtifact
        ? (codeBuildOk ? 'pass' : 'fail')
        : (spec.pages.some((page) => page.blocks.some((block) => ['entityTable', 'recordForm', 'game2048'].includes(block.type))) ? 'pass' : 'warn'),
      message: isCodeArtifact
        ? (codeBuildOk
          ? 'Generated React/HTML code was built successfully in the npm sandbox and will be served in a sandboxed iframe.'
          : 'Generated code artifact is missing a successful npm sandbox build.')
        : 'Forms, tables and interactive game blocks provide real runtime interactions where included.',
    },
    { id: 'persistence', label: 'Persistent records', status: 'pass', message: 'SQLite EntityRecord storage is configured for this demo.' },
    { id: 'slug', label: 'Public slug availability', status: slugAvailable ? 'pass' : 'fail', message: slugAvailable ? ` /p/${slug} is available.` : `Slug “${slug}” is already used by another project.` },
    { id: 'run', label: 'Idle generation run', status: activeRun ? 'warn' : 'pass', message: activeRun ? 'A run is still active; publishing pins the current completed version.' : 'No active generation run.' },
    { id: 'security', label: 'Demo security boundary', status: 'warn', message: 'No registration/auth in this exam demo; do not store sensitive personal data.' },
  ];
  const canPublish = checks.every((check) => check.status !== 'fail');
  return { checks, canPublish, slug, spec, versionId: version.id };
}

export async function publishRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/projects/:projectId/publish/check', async (request) => {
    const { projectId } = request.params as { projectId: string };
    const query = request.query as { slug?: string };
    const result = await buildChecks(projectId, query.slug);
    const site = await prisma.publishedSite.findUnique({ where: { projectId } });
    return ok({
      ...result,
      status: !site?.isPublished ? 'unpublished' : site.versionId === result.versionId ? 'live' : 'update_available',
      publishedSite: site ? siteDTO(site) : null,
      publicUrl: `${env.publicBaseUrl.replace(/\/$/, '')}/p/${result.slug}`,
    });
  });

  app.get('/api/projects/:projectId/publish', async (request) => {
    const { projectId } = request.params as { projectId: string };
    const site = await prisma.publishedSite.findUnique({ where: { projectId } });
    if (!site) return ok({ status: 'unpublished', publishedSite: null });
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { currentVersionId: true } });
    return ok({
      status: !site.isPublished ? 'unpublished' : site.versionId === project?.currentVersionId ? 'live' : 'update_available',
      publishedSite: siteDTO(site),
    });
  });

  app.post('/api/projects/:projectId/publish', async (request, reply) => {
    const { projectId } = request.params as { projectId: string };
    const parsed = PublishRequestSchema.safeParse(request.body ?? {});
    if (!parsed.success) throw AppError.badRequest('validation_error', 'Invalid publish settings.', parsed.error.flatten());
    const check = await buildChecks(projectId, parsed.data.slug);
    if (!check.canPublish) throw AppError.conflict('publish_checks_failed', 'Fix failing publish checks before publishing.', check.checks);

    const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
    const title = parsed.data.title ?? check.spec.name;
    const description = parsed.data.description ?? check.spec.description;
    const category = parsed.data.category ?? project.templateId ?? 'General';
    const showInDiscover = parsed.data.showInDiscover ?? true;

    const site = await prisma.publishedSite.upsert({
      where: { projectId },
      create: {
        projectId,
        versionId: check.versionId,
        slug: check.slug,
        title,
        description,
        category,
        showInDiscover,
        isPublished: true,
      },
      update: {
        versionId: check.versionId,
        slug: check.slug,
        title,
        description,
        category,
        showInDiscover,
        isPublished: true,
      },
    });
    await prisma.project.update({ where: { id: projectId }, data: { slug: site.slug, publishedSiteId: site.id, name: title } });
    reply.code(201);
    return ok({ status: 'live', publishedSite: siteDTO(site), checks: check.checks });
  });

  app.delete('/api/projects/:projectId/publish', async (request) => {
    const { projectId } = request.params as { projectId: string };
    const site = await prisma.publishedSite.findUnique({ where: { projectId } });
    if (!site) throw AppError.notFound('published_site_not_found', 'Published site not found.');
    const updated = await prisma.publishedSite.update({ where: { id: site.id }, data: { isPublished: false, showInDiscover: false } });
    return ok({ status: 'unpublished', publishedSite: siteDTO(updated) });
  });
}
