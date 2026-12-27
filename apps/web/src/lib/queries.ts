import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import { translateExternal } from '../i18n/store';
import { getRunRefetchInterval } from './run-polling';
import { normalizeRecords, specFromResponse } from './spec';
import type {
  AppSpec,
  Automation,
  AutomationRunRecord,
  AutomationUpsertInput,
  CreatedMessageResponse,
  CreatedProjectResponse,
  Interaction,
  Project,
  ProjectArtifact,
  PublishRequest,
  RecordItem,
  SelectionContext,
  Workspace,
} from './types';
import {
  createTemplateRecord,
  deleteTemplateRecord,
  listTemplateRecords,
  updateTemplateRecord,
} from './template-preview-store';

export type DataScope =
  | { kind: 'project'; projectId: string }
  | { kind: 'public'; slug: string }
  | { kind: 'template'; templateId: string };

export const queryKeys = {
  providerStatus: ['provider', 'status'] as const,
  providerPresets: ['provider', 'presets'] as const,
  agentSkills: ['agent-skills'] as const,
  projects: (filter?: string) => ['projects', filter ?? 'all'] as const,
  project: (id: string) => ['projects', id] as const,
  workspaces: ['workspaces'] as const,
  automations: (workspaceId?: string) => ['automations', workspaceId ?? 'all'] as const,
  automationRuns: (automationId: string) => ['automations', automationId, 'runs'] as const,
  templatePreview: (templateId: string) => ['templates', templateId, 'preview-spec'] as const,
  workingSpec: (id: string) => ['projects', id, 'working-spec'] as const,
  artifact: (id: string) => ['projects', id, 'artifact'] as const,
  messages: (id: string) => ['projects', id, 'messages'] as const,
  runs: (id: string) => ['projects', id, 'runs'] as const,
  run: (id: string) => ['runs', id] as const,
  events: (id: string) => ['runs', id, 'events'] as const,
  agentMessages: (id: string) => ['runs', id, 'agent-messages'] as const,
  proposals: (id: string) => ['runs', id, 'proposals'] as const,
  critiques: (id: string) => ['runs', id, 'critiques'] as const,
  negotiation: (id: string) => ['runs', id, 'negotiation'] as const,
  interactions: (id: string) => ['projects', id, 'interactions'] as const,
  queue: (id: string) => ['projects', id, 'queue'] as const,
  versions: (id: string) => ['projects', id, 'versions'] as const,
  files: (id: string) => ['projects', id, 'files'] as const,
  fileContent: (id: string, path: string) => ['projects', id, 'files', path] as const,
  publishCheck: (id: string) => ['projects', id, 'publish-check'] as const,
  publish: (id: string) => ['projects', id, 'publish'] as const,
  discover: (query?: string) => ['discover', query ?? ''] as const,
  records: (scope: DataScope | null, entity: string) => ['records', scope, entity] as const,
};

export function useProviderStatus() {
  return useQuery({ queryKey: queryKeys.providerStatus, queryFn: api.providerStatus, staleTime: 30_000, retry: 1 });
}

export function useProviderPresets() {
  return useQuery({ queryKey: queryKeys.providerPresets, queryFn: api.providerPresets, staleTime: 60_000, retry: 1 });
}

export function useAgentSkills() {
  return useQuery({ queryKey: queryKeys.agentSkills, queryFn: api.getAgentSkills, staleTime: 60_000, retry: 1 });
}

export function useProjects(filter: 'all' | 'starred' = 'all', q = '', workspaceId?: string) {
  return useQuery({
    queryKey: queryKeys.projects(`${filter}:${q}:${workspaceId ?? 'all'}`),
    queryFn: () => api.listProjects({ filter, q, workspaceId, pageSize: 100 }),
    staleTime: 5_000,
  });
}

export function useWorkspaces() {
  return useQuery<Workspace[]>({
    queryKey: queryKeys.workspaces,
    queryFn: api.listWorkspaces,
    staleTime: 30_000,
  });
}

export function useCreateWorkspace() {
  const client = useQueryClient();
  return useMutation<Workspace, Error, Record<string, unknown>>({
    mutationFn: (body) => api.createWorkspace(body),
    onSuccess: () => void client.invalidateQueries({ queryKey: queryKeys.workspaces }),
  });
}

export function useUpdateWorkspace(workspaceId: string) {
  const client = useQueryClient();
  return useMutation<Workspace, Error, Record<string, unknown>>({
    mutationFn: (body) => api.updateWorkspace(workspaceId, body),
    onSuccess: () => void client.invalidateQueries({ queryKey: queryKeys.workspaces }),
  });
}

export function useDeleteWorkspace() {
  const client = useQueryClient();
  return useMutation<{ id: string; deleted: boolean }, Error, string>({
    mutationFn: (workspaceId) => api.deleteWorkspace(workspaceId),
    onSuccess: () => void client.invalidateQueries({ queryKey: queryKeys.workspaces }),
  });
}

export function useAutomations(workspaceId?: string) {
  return useQuery<Automation[]>({
    queryKey: queryKeys.automations(workspaceId),
    queryFn: () => api.listAutomations(workspaceId),
    staleTime: 2_000,
    // Keep run status/liveness fresh while the Automations page is mounted.
    refetchInterval: (query) => {
      const rows = query.state.data;
      return Array.isArray(rows) && rows.some((item) => item.lastStatus === 'running') ? 2_000 : 15_000;
    },
  });
}

export function useAutomationRuns(automationId: string | undefined, enabled = true) {
  return useQuery<AutomationRunRecord[]>({
    queryKey: queryKeys.automationRuns(automationId ?? 'missing'),
    queryFn: () => api.listAutomationRuns(automationId as string),
    enabled: Boolean(automationId) && enabled,
    staleTime: 1_000,
    refetchInterval: (query) => {
      const rows = query.state.data;
      return Array.isArray(rows) && rows.some((run) => run.status === 'running') ? 1_500 : false;
    },
  });
}

export function useCreateAutomation() {
  const client = useQueryClient();
  return useMutation<Automation, Error, AutomationUpsertInput>({
    mutationFn: (body) => api.createAutomation(body),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['automations'] }),
  });
}

export function useUpdateAutomation(automationId: string) {
  const client = useQueryClient();
  return useMutation<Automation, Error, Partial<AutomationUpsertInput>>({
    mutationFn: (body) => api.updateAutomation(automationId, body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['automations'] });
      void client.invalidateQueries({ queryKey: queryKeys.automationRuns(automationId) });
    },
  });
}

export function useDeleteAutomation() {
  const client = useQueryClient();
  return useMutation<{ id: string; deleted: boolean }, Error, string>({
    mutationFn: (automationId) => api.deleteAutomation(automationId),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['automations'] }),
  });
}

export function useRunAutomationNow() {
  const client = useQueryClient();
  return useMutation<AutomationRunRecord, Error, string>({
    mutationFn: (automationId) => api.runAutomationNow(automationId),
    onSuccess: (run) => {
      void client.invalidateQueries({ queryKey: ['automations'] });
      void client.invalidateQueries({ queryKey: queryKeys.automationRuns(run.automationId) });
    },
  });
}

export function useTemplatePreviewSpec(templateId: string | undefined, prompt: string | undefined, name?: string) {
  return useQuery<{ spec: AppSpec }>({
    queryKey: queryKeys.templatePreview(templateId ?? 'missing'),
    queryFn: () => api.previewTemplateSpec({ prompt: prompt as string, name, templateId }),
    enabled: Boolean(templateId && prompt),
    staleTime: 60_000,
    retry: 1,
  });
}

export function useProject(projectId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.project(projectId ?? 'missing'),
    queryFn: () => api.getProject(projectId as string),
    enabled: Boolean(projectId),
    staleTime: 2_000,
  });
}

export function useCreateProject() {
  const client = useQueryClient();
  return useMutation<CreatedProjectResponse, Error, Record<string, unknown>>({
    mutationFn: (body) => api.createProject(body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['projects'] });
      void client.invalidateQueries({ queryKey: queryKeys.discover() });
    },
  });
}

export function useUpdateProject(projectId?: string) {
  const client = useQueryClient();
  return useMutation<Project, Error, Partial<Project> & { id?: string }>({
    mutationFn: (body) => {
      const targetId = projectId ?? body.id;
      if (!targetId) throw new Error(translateExternal('缺少项目 ID'));
      const { id: _id, ...patch } = body;
      return api.updateProject(targetId, patch);
    },
    onSuccess: (project, variables) => {
      const targetId = projectId ?? variables.id ?? project.id;
      if (targetId) client.setQueryData(queryKeys.project(targetId), project);
      void client.invalidateQueries({ queryKey: ['projects'] });
    },
  });
}

export function useDeleteProject() {
  const client = useQueryClient();
  return useMutation<{ id: string }, Error, string>({
    mutationFn: (id) => api.deleteProject(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['projects'] });
    },
  });
}

export function useWorkingSpec(projectId: string | undefined) {
  return useQuery<AppSpec | null>({
    queryKey: queryKeys.workingSpec(projectId ?? 'missing'),
    queryFn: async () => specFromResponse(await api.getWorkingSpec(projectId as string)),
    enabled: Boolean(projectId),
    staleTime: 1_000,
    retry: 1,
  });
}

export function useSaveWorkingSpec(projectId: string) {
  const client = useQueryClient();
  return useMutation<unknown, Error, AppSpec>({
    mutationFn: (spec) => api.saveWorkingSpec(projectId, spec),
    onSuccess: (_data, spec) => {
      client.setQueryData(queryKeys.workingSpec(projectId), spec);
      void client.invalidateQueries({ queryKey: queryKeys.versions(projectId) });
      void client.invalidateQueries({ queryKey: queryKeys.artifact(projectId) });
    },
  });
}

export function useProjectArtifact(projectId: string | undefined) {
  return useQuery<ProjectArtifact | null>({
    queryKey: queryKeys.artifact(projectId ?? 'missing'),
    queryFn: async () => {
      const response = await api.getProjectArtifact(projectId as string);
      const artifactKind = response.artifactKind === 'code' ? 'code' : 'appspec';
      return {
        artifactKind,
        spec: specFromResponse(response),
        code: response.code ?? null,
      };
    },
    enabled: Boolean(projectId),
    staleTime: 1_000,
    retry: 1,
  });
}

export function useMessages(projectId: string | undefined, refetchInterval: number | false = false) {
  return useQuery({
    queryKey: queryKeys.messages(projectId ?? 'missing'),
    queryFn: () => api.listMessages(projectId as string),
    enabled: Boolean(projectId),
    retry: false,
    staleTime: 1_000,
    refetchInterval,
  });
}

export function useSendMessage(projectId: string) {
  const client = useQueryClient();
  return useMutation<CreatedMessageResponse, Error, { content: string; selection?: SelectionContext; queueIfBusy?: boolean }>({
    mutationFn: (body) => api.sendMessage(projectId, body),
    onSuccess: (response) => {
      if (response.run?.id) {
        client.setQueryData(queryKeys.run(response.run.id), response.run);
        void client.invalidateQueries({ queryKey: queryKeys.run(response.run.id) });
      }
      void client.invalidateQueries({ queryKey: queryKeys.messages(projectId) });
      void client.invalidateQueries({ queryKey: queryKeys.runs(projectId) });
      void client.invalidateQueries({ queryKey: queryKeys.queue(projectId) });
    },
  });
}

export function useRuns(projectId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.runs(projectId ?? 'missing'),
    queryFn: () => api.listRuns(projectId as string),
    enabled: Boolean(projectId),
    refetchInterval: 4_000,
    staleTime: 1_000,
  });
}

export function useRun(runId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.run(runId ?? 'missing'),
    queryFn: () => api.getRun(runId as string),
    enabled: Boolean(runId),
    retry: false,
    refetchInterval: getRunRefetchInterval,
  });
}

export function useStopRun(runId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.stopRun(runId),
    onSuccess: (run) => {
      client.setQueryData(queryKeys.run(runId), run);
      void client.invalidateQueries({ queryKey: queryKeys.runs(run.projectId ?? '') });
    },
  });
}

export function useAgentMessages(
  runId: string | undefined,
  enabled = true,
  refetchInterval: number | false = 3_000,
) {
  return useQuery({
    queryKey: queryKeys.agentMessages(runId ?? 'missing'),
    queryFn: () => api.listAgentMessages(runId as string),
    enabled: Boolean(runId) && enabled,
    refetchInterval,
  });
}

export function useProposals(
  runId: string | undefined,
  enabled = true,
  refetchInterval: number | false = 4_000,
) {
  return useQuery({
    queryKey: queryKeys.proposals(runId ?? 'missing'),
    queryFn: () => api.listProposals(runId as string),
    enabled: Boolean(runId) && enabled,
    refetchInterval,
  });
}

export function useCritiques(
  runId: string | undefined,
  enabled = true,
  refetchInterval: number | false = 4_000,
) {
  return useQuery({
    queryKey: queryKeys.critiques(runId ?? 'missing'),
    queryFn: () => api.listCritiques(runId as string),
    enabled: Boolean(runId) && enabled,
    refetchInterval,
  });
}

export function useNegotiation(runId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: queryKeys.negotiation(runId ?? 'missing'),
    queryFn: () => api.getNegotiation(runId as string),
    enabled: Boolean(runId) && enabled,
    refetchInterval: 3_000,
  });
}

export function useInteractions(projectId: string | undefined) {
  return useQuery<Interaction[]>({
    queryKey: queryKeys.interactions(projectId ?? 'missing'),
    queryFn: () => api.listInteractions(projectId as string),
    enabled: Boolean(projectId),
    refetchInterval: 3_000,
  });
}

export function useRespondInteraction(projectId: string) {
  const client = useQueryClient();
  return useMutation<Interaction, Error, { interactionId: string; answers: unknown[] }>({
    mutationFn: ({ interactionId, answers }) => api.respondInteraction(projectId, interactionId, { answers }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.interactions(projectId) });
      void client.invalidateQueries({ queryKey: queryKeys.runs(projectId) });
    },
  });
}

export function useQueue(projectId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.queue(projectId ?? 'missing'),
    queryFn: () => api.listQueue(projectId as string),
    enabled: Boolean(projectId),
    refetchInterval: 3_000,
  });
}

export function useQueueAction(projectId: string) {
  const client = useQueryClient();
  const invalidate = (): void => {
    void client.invalidateQueries({ queryKey: queryKeys.queue(projectId) });
    void client.invalidateQueries({ queryKey: queryKeys.runs(projectId) });
  };
  return {
    create: useMutation({ mutationFn: (content: string) => api.createQueueItem(projectId, content), onSuccess: invalidate }),
    update: useMutation({ mutationFn: ({ id, body }: { id: string; body: Partial<import('./types').QueueItem> }) => api.updateQueueItem(projectId, id, body), onSuccess: invalidate }),
    remove: useMutation({ mutationFn: (id: string) => api.deleteQueueItem(projectId, id), onSuccess: invalidate }),
    send: useMutation({ mutationFn: (id: string) => api.sendQueueItem(projectId, id), onSuccess: invalidate }),
    pause: useMutation({ mutationFn: () => api.pauseQueue(projectId), onSuccess: invalidate }),
    resume: useMutation({ mutationFn: () => api.resumeQueue(projectId), onSuccess: invalidate }),
  };
}

export function useVersions(projectId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.versions(projectId ?? 'missing'),
    queryFn: () => api.listVersions(projectId as string),
    enabled: Boolean(projectId),
    refetchInterval: 5_000,
  });
}

export function useRestoreVersion(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (versionId: string) => api.restoreVersion(projectId, versionId),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.versions(projectId) });
      void client.invalidateQueries({ queryKey: queryKeys.workingSpec(projectId) });
      void client.invalidateQueries({ queryKey: queryKeys.project(projectId) });
    },
  });
}

export function useSummarizeVersion(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (versionId: string) => api.summarizeVersion(projectId, versionId),
    onSuccess: () => void client.invalidateQueries({ queryKey: queryKeys.versions(projectId) }),
  });
}

export function useFiles(projectId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.files(projectId ?? 'missing'),
    queryFn: () => api.listFiles(projectId as string),
    enabled: Boolean(projectId),
    retry: false,
    staleTime: 10_000,
  });
}

export function useFileContent(projectId: string, path: string | null) {
  return useQuery({
    queryKey: queryKeys.fileContent(projectId, path ?? ''),
    queryFn: () => api.getFileContent(projectId, path as string),
    enabled: Boolean(path),
    retry: false,
    staleTime: 30_000,
  });
}

export function usePublishCheck(projectId: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.publishCheck(projectId),
    queryFn: () => api.publishCheck(projectId),
    enabled,
    refetchInterval: enabled ? 5_000 : false,
  });
}

export function usePublishInfo(projectId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.publish(projectId ?? 'missing'),
    queryFn: () => api.getPublish(projectId as string),
    enabled: Boolean(projectId),
    retry: false,
  });
}

export function usePublish(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: PublishRequest) => api.publish(projectId, body),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.publish(projectId) });
      void client.invalidateQueries({ queryKey: queryKeys.publishCheck(projectId) });
      void client.invalidateQueries({ queryKey: queryKeys.project(projectId) });
      void client.invalidateQueries({ queryKey: queryKeys.projects() });
      void client.invalidateQueries({ queryKey: queryKeys.discover() });
    },
  });
}

export function useUnpublish(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.unpublish(projectId),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.publish(projectId) });
      void client.invalidateQueries({ queryKey: queryKeys.projects() });
      void client.invalidateQueries({ queryKey: queryKeys.discover() });
    },
  });
}

export function useDiscover(q = '', category = '') {
  return useQuery({
    queryKey: queryKeys.discover(`${q}:${category}`),
    queryFn: () => api.listDiscover({ q, category, pageSize: 48 }),
    staleTime: 15_000,
  });
}

export function useRecords(scope: DataScope | null, entity: string | undefined) {
  return useQuery<RecordItem[]>({
    queryKey: queryKeys.records(scope, entity ?? 'missing'),
    queryFn: async () => {
      if (!scope || !entity) return [];
      if (scope.kind === 'template') return listTemplateRecords(scope.templateId, entity);
      const response = scope.kind === 'project'
        ? await api.listProjectRecords(scope.projectId, entity, { pageSize: 100 })
        : await api.listPublicRecords(scope.slug, entity, { pageSize: 100 });
      return normalizeRecords(response);
    },
    enabled: Boolean(scope && entity),
    staleTime: 1_000,
  });
}

export function useRecordMutations(scope: DataScope | null, entity: string) {
  const client = useQueryClient();
  const key = queryKeys.records(scope, entity);
  const invalidate = (): void => void client.invalidateQueries({ queryKey: key });
  return {
    create: useMutation<RecordItem, Error, Record<string, unknown>>({
      mutationFn: (body) => {
        if (!scope) throw new Error('Data scope is required');
        if (scope.kind === 'template') {
          return Promise.resolve(createTemplateRecord(scope.templateId, entity, body));
        }
        return scope.kind === 'project'
          ? api.createProjectRecord(scope.projectId, entity, body)
          : api.createPublicRecord(scope.slug, entity, body);
      },
      onSuccess: invalidate,
    }),
    update: useMutation<RecordItem, Error, { id: string; body: Record<string, unknown> }>({
      mutationFn: ({ id, body }) => {
        if (!scope) throw new Error('Data scope is required');
        if (scope.kind === 'template') {
          return Promise.resolve(updateTemplateRecord(scope.templateId, entity, id, body));
        }
        return scope.kind === 'project'
          ? api.updateProjectRecord(scope.projectId, entity, id, body)
          : api.updatePublicRecord(scope.slug, entity, id, body);
      },
      onSuccess: invalidate,
    }),
    remove: useMutation<{ id: string }, Error, string>({
      mutationFn: (id) => {
        if (!scope) throw new Error('Data scope is required');
        if (scope.kind === 'template') {
          return Promise.resolve(deleteTemplateRecord(scope.templateId, entity, id));
        }
        return scope.kind === 'project'
          ? api.deleteProjectRecord(scope.projectId, entity, id)
          : api.deletePublicRecord(scope.slug, entity, id);
      },
      onSuccess: invalidate,
    }),
  };
}
