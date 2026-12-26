import type { Workspace } from '@prisma/client';
import { prisma } from '../db.js';
import { AppError } from '../app-error.js';

export const DEFAULT_WORKSPACE_ID = 'local';

export type WorkspaceAgentMode = 'system' | 'solo' | 'team';

export interface WorkspaceDTO {
  id: string;
  name: string;
  description: string | null;
  avatarColor: string | null;
  isDefault: boolean;
  agentMode: WorkspaceAgentMode;
  providerRef: string | null;
  model: string | null;
  enabledAgents: string[];
  createdAt: string;
  updatedAt: string;
}

const AGENT_KEYS = ['mike', 'emma', 'bob', 'alex'] as const;
const AVATAR_COLORS = [
  'linear-gradient(135deg,#4f46e5,#06b6d4)',
  'linear-gradient(135deg,#0f766e,#84cc16)',
  'linear-gradient(135deg,#92400e,#f59e0b)',
  'linear-gradient(135deg,#be123c,#fb7185)',
  'linear-gradient(135deg,#1d4ed8,#8b5cf6)',
];

export function workspaceToDTO(row: Workspace): WorkspaceDTO {
  let enabledAgents: string[] = [];
  if (row.enabledAgentsJson) {
    try {
      const parsed = JSON.parse(row.enabledAgentsJson) as unknown;
      if (Array.isArray(parsed)) {
        enabledAgents = parsed.filter((value): value is string => typeof value === 'string' && (AGENT_KEYS as readonly string[]).includes(value));
      }
    } catch {
      enabledAgents = [];
    }
  }
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    avatarColor: row.avatarColor,
    isDefault: row.isDefault,
    agentMode: (['system', 'solo', 'team'].includes(row.agentMode) ? row.agentMode : 'system') as WorkspaceAgentMode,
    providerRef: row.providerRef,
    model: row.model,
    enabledAgents,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Idempotently seed the fixed "local" system-default workspace. */
export async function ensureDefaultWorkspace(): Promise<Workspace> {
  const existing = await prisma.workspace.findUnique({ where: { id: DEFAULT_WORKSPACE_ID } });
  if (existing) return existing;
  return prisma.workspace.create({
    data: {
      id: DEFAULT_WORKSPACE_ID,
      name: 'Local Demo',
      description: '免注册本地工作区；未绑定的模型与 Agent 使用系统默认。',
      avatarColor: AVATAR_COLORS[0],
      isDefault: true,
      agentMode: 'system',
    },
  });
}

export async function listWorkspaces(): Promise<WorkspaceDTO[]> {
  await ensureDefaultWorkspace();
  const rows = await prisma.workspace.findMany({ orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] });
  return rows.map(workspaceToDTO);
}

export async function getWorkspaceOrThrow(workspaceId: string): Promise<Workspace> {
  const row = await prisma.workspace.findUnique({ where: { id: workspaceId } });
  if (!row) throw AppError.notFound('workspace_not_found', 'Workspace not found.');
  return row;
}

export interface CreateWorkspaceInput {
  name: string;
  description?: string | null;
  agentMode?: WorkspaceAgentMode;
  model?: string | null;
  providerRef?: string | null;
  enabledAgents?: string[];
}

export async function createWorkspace(input: CreateWorkspaceInput): Promise<WorkspaceDTO> {
  await ensureDefaultWorkspace();
  const count = await prisma.workspace.count();
  const row = await prisma.workspace.create({
    data: {
      name: input.name.trim(),
      description: input.description?.trim() || null,
      avatarColor: AVATAR_COLORS[count % AVATAR_COLORS.length],
      isDefault: false,
      agentMode: input.agentMode ?? 'system',
      model: input.model?.trim() || null,
      providerRef: input.providerRef ?? null,
      enabledAgentsJson: JSON.stringify(input.enabledAgents ?? []),
    },
  });
  return workspaceToDTO(row);
}

export interface UpdateWorkspaceInput {
  name?: string;
  description?: string | null;
  agentMode?: WorkspaceAgentMode;
  model?: string | null;
  providerRef?: string | null;
  enabledAgents?: string[];
}

export async function updateWorkspace(workspaceId: string, patch: UpdateWorkspaceInput): Promise<WorkspaceDTO> {
  await getWorkspaceOrThrow(workspaceId);
  const row = await prisma.workspace.update({
    where: { id: workspaceId },
    data: {
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.description !== undefined ? { description: patch.description?.trim() || null } : {}),
      ...(patch.agentMode !== undefined ? { agentMode: patch.agentMode } : {}),
      ...(patch.model !== undefined ? { model: patch.model?.trim() || null } : {}),
      ...(patch.providerRef !== undefined ? { providerRef: patch.providerRef } : {}),
      ...(patch.enabledAgents !== undefined ? { enabledAgentsJson: JSON.stringify(patch.enabledAgents) } : {}),
    },
  });
  return workspaceToDTO(row);
}

/** The seeded default workspace cannot be removed while projects reference it. */
export async function deleteWorkspace(workspaceId: string): Promise<{ id: string; deleted: true }> {
  if (workspaceId === DEFAULT_WORKSPACE_ID) {
    throw AppError.badRequest('default_workspace_protected', 'The built-in local workspace cannot be deleted.');
  }
  await getWorkspaceOrThrow(workspaceId);
  await prisma.workspace.delete({ where: { id: workspaceId } });
  // Projects/Automations keep their loose workspaceId and continue to work;
  // callers fall back to the system default when the workspace is missing.
  return { id: workspaceId, deleted: true };
}

export interface ResolvedWorkspaceRuntime {
  workspaceId: string;
  workspace: Workspace | null;
  /** undefined means "do not override the request/project value". */
  teamMode: boolean | undefined;
  providerOverride: { model?: string } | undefined;
  model: string | null;
}

/**
 * Resolve workspace bindings with system-default fallback: any unbound field
 * yields undefined so the caller keeps the existing system resolution chain.
 */
export async function resolveWorkspaceRuntime(workspaceId: string | null | undefined): Promise<ResolvedWorkspaceRuntime> {
  const id = workspaceId?.trim() || DEFAULT_WORKSPACE_ID;
  const workspace = await prisma.workspace.findUnique({ where: { id } }).catch(() => null);
  if (!workspace) {
    return { workspaceId: id, workspace: null, teamMode: undefined, providerOverride: undefined, model: null };
  }
  const teamMode = workspace.agentMode === 'solo'
    ? false
    : workspace.agentMode === 'team'
      ? true
      : undefined;
  const model = workspace.model?.trim() || null;
  return {
    workspaceId: workspace.id,
    workspace,
    teamMode,
    model,
    providerOverride: model ? { model } : undefined,
  };
}
