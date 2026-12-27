import {
  generateInitialSpec,
  getSeedRecords,
  parseAppSpec,
  type ProviderOverride,
} from '@atomkit/shared';
import { prisma } from '../db.js';
import { AppError } from '../app-error.js';
import { messageToDTO, projectToDTO } from '../serializers.js';
import { seedRecords } from './record-service.js';
import { startRunForNewMessage } from '../agents/orchestrator.js';
import { resolveWorkspaceRuntime } from './workspace-service.js';

export interface CreateProjectWithInitialRunInput {
  prompt: string;
  name?: string;
  templateId?: string;
  workspaceId?: string;
  teamMode?: boolean;
  inputMode?: 'build' | 'plan';
  guided?: boolean;
  providerOverride?: ProviderOverride;
}

export interface CreatedProjectWithRun {
  project: ReturnType<typeof projectToDTO>;
  run: Awaited<ReturnType<typeof startRunForNewMessage>>;
  message: ReturnType<typeof messageToDTO>;
  seedCount: number;
  workspaceId: string;
}

/**
 * Single server-side creation pipeline shared by POST /api/projects and by
 * Automations running in "new chat" mode: validate the generated AppSpec,
 * persist project + seed records + first user Message, then start the real
 * orchestrator Run (deterministic offline agents in test/demo, real model
 * when a key is configured).
 */
export async function createProjectWithInitialRun(
  input: CreateProjectWithInitialRunInput,
): Promise<CreatedProjectWithRun> {
  const runtime = await resolveWorkspaceRuntime(input.workspaceId);
  if (input.workspaceId?.trim() && !runtime.workspace) {
    throw AppError.badRequest('workspace_not_found', 'Workspace not found.');
  }

  // Workspace agent binding wins over the request default; 'system' leaves the
  // caller value untouched. Workspace model binding merges under a request key.
  const teamMode = runtime.teamMode ?? input.teamMode ?? true;
  const mergedProviderOverride: ProviderOverride | undefined = runtime.providerOverride?.model || input.providerOverride
    ? { ...(runtime.providerOverride ?? {}), ...(input.providerOverride ?? {}) }
    : undefined;

  const { spec } = generateInitialSpec({ prompt: input.prompt, name: input.name, templateId: input.templateId });
  parseAppSpec(spec);

  const project = await prisma.project.create({
    data: {
      workspaceId: runtime.workspaceId,
      name: spec.name,
      prompt: input.prompt,
      templateId: spec.templateId ?? input.templateId ?? null,
      templateSelected: Boolean(input.templateId?.trim()),
      teamMode,
      inputMode: input.inputMode ?? 'build',
      workingSpecJson: JSON.stringify(spec),
    },
  });

  const seedCount = await seedRecords(project.id, getSeedRecords(spec));
  const message = await prisma.message.create({
    data: { projectId: project.id, role: 'user', content: input.prompt, kind: 'prompt' },
  });
  const run = await startRunForNewMessage({
    projectId: project.id,
    messageId: message.id,
    content: input.prompt,
    mode: 'initial',
    options: { providerOverride: mergedProviderOverride, guided: input.guided },
  });

  return {
    project: projectToDTO(project),
    run,
    message: messageToDTO(message),
    seedCount,
    workspaceId: runtime.workspaceId,
  };
}
