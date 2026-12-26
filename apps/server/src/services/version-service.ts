import {
  summarizeDeterministic,
  type AppSpec,
  type ProviderStatusDTO,
  type VersionSource,
  type VersionSummary,
} from '@atomkit/shared';
import { prisma } from '../db.js';
import { AppError } from '../app-error.js';
import { versionToSummary } from '../serializers.js';
import { appendEvent } from '../events/event-service.js';
import { callChatCompletion, type ResolvedProvider } from './provider-service.js';
import { redactProviderError } from './error-redaction.js';

export interface CreateVersionInput {
  projectId: string;
  spec: AppSpec;
  source: VersionSource;
  intent?: string;
  parentVersionId?: string | null;
  creatorDisplayName?: string;
  tag?: string;
  runId?: string;
}

export async function listVersions(projectId: string): Promise<VersionSummary[]> {
  const rows = await prisma.appVersion.findMany({ where: { projectId }, orderBy: { versionNumber: 'desc' } });
  return rows.map((row) => versionToSummary(row));
}

export async function getVersion(versionId: string, includeSpec = false): Promise<VersionSummary> {
  const row = await prisma.appVersion.findUnique({ where: { id: versionId } });
  if (!row) throw AppError.notFound('version_not_found', 'Version not found.');
  return versionToSummary(row, includeSpec);
}

export async function getVersionRowForProject(projectId: string, versionId: string) {
  const row = await prisma.appVersion.findFirst({ where: { id: versionId, projectId } });
  if (!row) throw AppError.notFound('version_not_found', 'Version not found in this project.');
  return row;
}

export async function createVersion(input: CreateVersionInput): Promise<VersionSummary> {
  const latest = await prisma.appVersion.findFirst({
    where: { projectId: input.projectId },
    orderBy: { versionNumber: 'desc' },
  });

  let previousSpec: unknown = {};
  const parentId = input.parentVersionId === undefined ? latest?.id ?? null : input.parentVersionId;
  if (parentId) {
    const parent = await prisma.appVersion.findUnique({ where: { id: parentId } });
    if (parent) previousSpec = JSON.parse(parent.specJson);
  } else if (latest) {
    previousSpec = JSON.parse(latest.specJson);
  }

  const deterministic = summarizeDeterministic({
    previousSpec,
    nextSpec: input.spec,
    source: input.source,
    intent: input.intent,
  });

  const versionNumber = (latest?.versionNumber ?? 0) + 1;
  const row = await prisma.appVersion.create({
    data: {
      projectId: input.projectId,
      versionNumber,
      label: `v${versionNumber}`,
      title: deterministic.title,
      description: deterministic.description,
      changeSummaryJson: JSON.stringify(deterministic.changeSummary),
      specJson: JSON.stringify(input.spec),
      summaryStatus: 'ready',
      source: input.source,
      parentVersionId: parentId,
      creatorDisplayName: input.creatorDisplayName,
      tag: input.tag,
      thumbnailJson: JSON.stringify({ kind: 'skeleton', value: `v${versionNumber}` }),
    },
  });

  await prisma.project.update({
    where: { id: input.projectId },
    data: { currentVersionId: row.id, workingSpecJson: JSON.stringify(input.spec) },
  });

  if (input.runId) {
    await appendEvent({
      runId: input.runId,
      type: 'version.created',
      agent: 'alex',
      message: `Created immutable ${row.label} with deterministic change summary.`,
      payload: { versionId: row.id, versionNumber: row.versionNumber, title: row.title },
    });
  }

  return versionToSummary(row, true);
}

export async function updateVersion(projectId: string, versionId: string, patch: { title?: string; description?: string; tag?: string; label?: string }): Promise<VersionSummary> {
  const row = await getVersionRowForProject(projectId, versionId);
  const updated = await prisma.appVersion.update({
    where: { id: row.id },
    data: {
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.description !== undefined ? { description: patch.description } : {}),
      ...(patch.tag !== undefined ? { tag: patch.tag } : {}),
      ...(patch.label !== undefined ? { label: patch.label } : {}),
    },
  });
  return versionToSummary(updated);
}

export async function restoreVersion(projectId: string, versionId: string): Promise<VersionSummary> {
  const source = await getVersionRowForProject(projectId, versionId);
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw AppError.notFound('project_not_found', 'Project not found.');
  const spec = JSON.parse(source.specJson) as AppSpec;
  return createVersion({
    projectId,
    spec,
    source: 'restore',
    intent: `Restore ${source.label}${source.title ? ` · ${source.title}` : ''}`,
    parentVersionId: project.currentVersionId,
    creatorDisplayName: 'Reviewer',
  });
}

export async function generateAiSummaryForVersion(
  versionId: string,
  provider: ResolvedProvider,
  runId?: string,
): Promise<VersionSummary> {
  const row = await prisma.appVersion.findUnique({ where: { id: versionId } });
  if (!row) throw AppError.notFound('version_not_found', 'Version not found.');
  if (!provider.apiKey || provider.kind === 'deterministic') {
    return versionToSummary(row);
  }

  const changeSummary = row.changeSummaryJson ? JSON.parse(row.changeSummaryJson) : null;
  try {
    const response = await callChatCompletion(provider, {
      messages: [
        {
          role: 'system',
          content:
            'You summarize constrained AppSpec changes for a version history panel. Return concise Markdown, max 120 words, with a one-sentence headline and 2-4 bullets. Do not invent code execution, tests, or deployment results.',
        },
        {
          role: 'user',
          content: `Version: ${row.label}\nTitle: ${row.title ?? ''}\nDeterministic summary: ${row.description ?? ''}\nDiff JSON: ${JSON.stringify(changeSummary).slice(0, 12000)}`,
        },
      ],
      maxTokens: 700,
      temperature: 0.15,
      disableReasoning: true,
    });
    const updated = await prisma.appVersion.update({
      where: { id: row.id },
      data: {
        aiSummary: response.content.trim(),
        summaryStatus: 'ready',
        summaryProvider: provider.kind,
        summaryModel: response.model ?? provider.model,
        summaryGeneratedAt: new Date(),
      },
    });
    if (runId) {
      await appendEvent({
        runId,
        type: 'version.summary.updated',
        agent: 'system',
        message: 'AI version summary generated.',
        payload: { versionId: row.id, summaryStatus: 'ready' } satisfies Partial<ProviderStatusDTO> & { versionId: string; summaryStatus: string },
      });
    }
    return versionToSummary(updated);
  } catch (error) {
    const updated = await prisma.appVersion.update({
      where: { id: row.id },
      data: { summaryStatus: 'failed', summaryProvider: provider.kind, summaryModel: provider.model },
    });
    if (runId) {
      await appendEvent({
        runId,
        type: 'version.summary.updated',
        agent: 'system',
        message: 'AI summary failed; deterministic summary remains available.',
        payload: { versionId: row.id, summaryStatus: 'failed', error: redactProviderError(error, [provider.apiKey]) },
      });
    }
    return versionToSummary(updated);
  }
}

export async function regenerateSummary(projectId: string, versionId: string, provider: ResolvedProvider): Promise<VersionSummary> {
  const row = await getVersionRowForProject(projectId, versionId);
  if (provider.apiKey && provider.kind !== 'deterministic') {
    return generateAiSummaryForVersion(row.id, provider);
  }
  return versionToSummary(row);
}
