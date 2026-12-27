import type {
  AgentCritique,
  AgentEvent,
  AgentMessage,
  AgentProposal,
  AgentSkillsPayload,
  AppSpec,
  Automation,
  CodeArtifactInfo,
  ProjectArtifact,
  AutomationRunRecord,
  AutomationUpsertInput,
  CreatedMessageResponse,
  CreatedProjectResponse,
  DiscoverItem,
  FileArtifact,
  Interaction,
  Message,
  NegotiationSnapshot,
  Project,
  ProviderPreset,
  ProviderStatus,
  ProviderTestRequest,
  ProviderTestResult,
  PublishCheckReport,
  PublishInfo,
  PublicSitePayload,
  PublishRequest,
  QueueItem,
  RecordItem,
  RecordListResponse,
  Run,
  VersionSummary,
  Workspace,
} from './types';
import { RUN_EVENT_NAMES, normalizeRunEvent } from './run-events';
import { translateExternal } from '../i18n/store';

const API_BASE = '/api';

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;
  retryable?: boolean;

  constructor(message: string, status: number, code = 'API_ERROR', details?: unknown, retryable?: boolean) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.retryable = retryable;
  }
}

type QueryValue = string | number | boolean | null | undefined;
type QueryParams = Record<string, QueryValue>;

function buildUrl(path: string, query?: QueryParams): string {
  const url = `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
  if (!query) return url;
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

function isEnvelope(value: unknown): value is { success?: boolean; ok?: boolean; data?: unknown; error?: unknown; meta?: unknown } {
  return typeof value === 'object' && value !== null && ('success' in value || 'ok' in value || 'data' in value || 'error' in value);
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'string' && error.trim()) return error;
  if (error && typeof error === 'object') {
    const maybe = error as { message?: unknown; error?: unknown };
    if (typeof maybe.message === 'string' && maybe.message) return maybe.message;
    if (typeof maybe.error === 'string' && maybe.error) return maybe.error;
  }
  return fallback;
}

export async function request<T>(path: string, init: RequestInit = {}, query?: QueryParams): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      ...init,
      headers,
      credentials: 'same-origin',
    });
  } catch (cause) {
    throw new ApiClientError(translateExternal('网络连接失败，请确认本地 Server 已启动。'), 0, 'NETWORK_ERROR', cause, true);
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    const errorPayload = isEnvelope(payload) ? payload.error : payload;
    const message = extractErrorMessage(errorPayload, translateExternal('请求失败（{status}）', { status: response.status }));
    const code = errorPayload && typeof errorPayload === 'object' && 'code' in errorPayload
      ? String((errorPayload as { code?: unknown }).code ?? `HTTP_${response.status}`)
      : `HTTP_${response.status}`;
    const retryable = errorPayload && typeof errorPayload === 'object' && 'retryable' in errorPayload
      ? Boolean((errorPayload as { retryable?: unknown }).retryable)
      : response.status >= 500 || response.status === 429;
    throw new ApiClientError(message, response.status, code, payload, retryable);
  }

  if (isEnvelope(payload)) {
    if (payload.success === false || payload.ok === false) {
      throw new ApiClientError(extractErrorMessage(payload.error, translateExternal('请求未成功')), response.status, 'ENVELOPE_ERROR', payload);
    }
    return (payload.data ?? payload) as T;
  }
  return payload as T;
}

function jsonBody(body: unknown): string {
  return JSON.stringify(body ?? {});
}

function normalizePublishInfo(data: unknown): PublishInfo | null {
  if (!data || typeof data !== 'object') return null;
  const row = data as PublishInfo & { publishedSite?: PublishInfo | null };
  const site = row.publishedSite;
  if (site && typeof site === 'object') {
    return {
      ...site,
      status: row.status ?? site.status ?? (site.isPublished === false ? 'unpublished' : 'live'),
      url: site.publicUrl ?? site.url,
      publicUrl: site.publicUrl ?? site.url,
      publishedVersionId: site.versionId ?? site.publishedVersionId ?? null,
    };
  }
  return row;
}

export const api = {
  providerStatus: (): Promise<ProviderStatus> => request<ProviderStatus>('/provider/status'),
  providerPresets: (): Promise<ProviderPreset[]> => request<ProviderPreset[]>('/provider/presets'),
  getAgentSkills: (): Promise<AgentSkillsPayload> => request<AgentSkillsPayload>('/agent-skills'),
  testProvider: (body: ProviderTestRequest): Promise<ProviderTestResult> =>
    request<ProviderTestResult>('/provider/test', { method: 'POST', body: jsonBody(body) }),

  listProjects: (query?: QueryParams): Promise<Project[]> => request<Project[]>('/projects', {}, query),
  getProject: (projectId: string): Promise<Project> => request<Project>(`/projects/${projectId}`),
  createProject: (body: Record<string, unknown>): Promise<CreatedProjectResponse> =>
    request<CreatedProjectResponse>('/projects', { method: 'POST', body: jsonBody(body) }),
  updateProject: (projectId: string, body: Partial<Project>): Promise<Project> =>
    request<Project>(`/projects/${projectId}`, { method: 'PATCH', body: jsonBody(body) }),
  deleteProject: (projectId: string): Promise<{ id: string }> =>
    request<{ id: string }>(`/projects/${projectId}`, { method: 'DELETE' }),

  getWorkingSpec: (projectId: string): Promise<AppSpec | { spec: AppSpec; workingSpec?: AppSpec }> =>
    request<AppSpec | { spec: AppSpec; workingSpec?: AppSpec }>(`/projects/${projectId}/working-spec`),
  saveWorkingSpec: (projectId: string, spec: AppSpec): Promise<{ spec?: AppSpec; version?: VersionSummary } | AppSpec> =>
    request(`/projects/${projectId}/working-spec`, { method: 'PUT', body: jsonBody({ spec, workingSpec: spec }) }),

  listMessages: (projectId: string): Promise<Message[]> => request<Message[]>(`/projects/${projectId}/messages`),
  sendMessage: (projectId: string, body: Record<string, unknown>): Promise<CreatedMessageResponse> =>
    request<CreatedMessageResponse>(`/projects/${projectId}/messages`, { method: 'POST', body: jsonBody(body) }),

  listRuns: (projectId: string): Promise<Run[]> => request<Run[]>(`/projects/${projectId}/runs`),
  getRun: (runId: string): Promise<Run> => request<Run>(`/runs/${runId}`),
  stopRun: (runId: string): Promise<Run> => request<Run>(`/runs/${runId}/stop`, { method: 'POST' }),
  listRunEvents: (runId: string, afterSequence = 0): Promise<AgentEvent[]> =>
    request<AgentEvent[]>(`/runs/${runId}/events`, { headers: { Accept: 'application/json' } }, { afterSequence }),
  listAgentMessages: (runId: string): Promise<AgentMessage[]> => request<AgentMessage[]>(`/runs/${runId}/agent-messages`),
  listProposals: (runId: string): Promise<AgentProposal[]> => request<AgentProposal[]>(`/runs/${runId}/proposals`),
  listCritiques: (runId: string): Promise<AgentCritique[]> => request<AgentCritique[]>(`/runs/${runId}/critiques`),
  getNegotiation: (runId: string): Promise<NegotiationSnapshot> => request<NegotiationSnapshot>(`/runs/${runId}/negotiation`),

  listInteractions: (projectId: string): Promise<Interaction[]> => request<Interaction[]>(`/projects/${projectId}/interactions`),
  respondInteraction: (projectId: string, interactionId: string, body: { answers?: unknown[]; response?: unknown; note?: string }): Promise<Interaction> =>
    request<Interaction>(`/projects/${projectId}/interactions/${interactionId}/respond`, { method: 'POST', body: jsonBody(body) }),

  listQueue: (projectId: string): Promise<QueueItem[]> => request<QueueItem[]>(`/projects/${projectId}/queue`),
  createQueueItem: (projectId: string, content: string): Promise<QueueItem> =>
    request<QueueItem>(`/projects/${projectId}/queue`, { method: 'POST', body: jsonBody({ content }) }),
  updateQueueItem: (projectId: string, itemId: string, body: Partial<QueueItem>): Promise<QueueItem> =>
    request<QueueItem>(`/projects/${projectId}/queue/${itemId}`, { method: 'PATCH', body: jsonBody(body) }),
  deleteQueueItem: (projectId: string, itemId: string): Promise<{ id: string }> =>
    request<{ id: string }>(`/projects/${projectId}/queue/${itemId}`, { method: 'DELETE' }),
  sendQueueItem: (projectId: string, itemId: string): Promise<CreatedMessageResponse> =>
    request<CreatedMessageResponse>(`/projects/${projectId}/queue/${itemId}/send`, { method: 'POST' }),
  pauseQueue: (projectId: string): Promise<{ paused: boolean }> =>
    request<{ paused: boolean }>(`/projects/${projectId}/queue/pause`, { method: 'POST' }),
  resumeQueue: (projectId: string): Promise<{ paused: boolean }> =>
    request<{ paused: boolean }>(`/projects/${projectId}/queue/resume`, { method: 'POST' }),

  listVersions: (projectId: string): Promise<VersionSummary[]> => request<VersionSummary[]>(`/projects/${projectId}/versions`),
  updateVersion: (projectId: string, versionId: string, body: { label?: string; tag?: string | null }): Promise<VersionSummary> =>
    request<VersionSummary>(`/projects/${projectId}/versions/${versionId}`, { method: 'PATCH', body: jsonBody(body) }),
  restoreVersion: (projectId: string, versionId: string): Promise<VersionSummary> =>
    request<VersionSummary>(`/projects/${projectId}/versions/${versionId}/restore`, { method: 'POST' }),
  getVersionSummary: (projectId: string, versionId: string): Promise<VersionSummary> =>
    request<VersionSummary>(`/projects/${projectId}/versions/${versionId}/summary`),
  summarizeVersion: (projectId: string, versionId: string): Promise<VersionSummary> =>
    request<VersionSummary>(`/projects/${projectId}/versions/${versionId}/summarize`, { method: 'POST' }),

  listFiles: (projectId: string): Promise<FileArtifact[]> => request<FileArtifact[]>(`/projects/${projectId}/files`),
  getFileContent: (projectId: string, path: string): Promise<{ path: string; content: string; language?: string }> =>
    request(`/projects/${projectId}/files/content`, {}, { path }),
  exportProjectUrl: (projectId: string, format: 'json' | 'zip' = 'json'): string =>
    buildUrl(`/projects/${projectId}/export`, { format }),
  exportProject: (projectId: string): Promise<{ files: Record<string, string>; artifactKind?: string; spec?: AppSpec }> =>
    request(`/projects/${projectId}/export`, {}, { format: 'json' }),

  publishCheck: (projectId: string): Promise<PublishCheckReport> =>
    request<PublishCheckReport>(`/projects/${projectId}/publish/check`),
  getPublish: async (projectId: string): Promise<PublishInfo | null> =>
    normalizePublishInfo(await request<unknown>(`/projects/${projectId}/publish`)),
  publish: async (projectId: string, body: PublishRequest): Promise<PublishInfo> => {
    const info = normalizePublishInfo(
      await request<unknown>(`/projects/${projectId}/publish`, { method: 'POST', body: jsonBody(body) }),
    );
    if (!info) throw new ApiClientError('Publish response did not include site information.', 502, 'INVALID_PUBLISH_RESPONSE');
    return info;
  },
  unpublish: async (projectId: string): Promise<PublishInfo | null> =>
    normalizePublishInfo(await request<unknown>(`/projects/${projectId}/publish`, { method: 'DELETE' })),

  listProjectRecords: (projectId: string, entity: string, query?: QueryParams): Promise<RecordItem[] | RecordListResponse> =>
    request<RecordItem[] | RecordListResponse>(`/projects/${projectId}/data/${entity}`, {}, query),
  createProjectRecord: (projectId: string, entity: string, body: Record<string, unknown>): Promise<RecordItem> =>
    request<RecordItem>(`/projects/${projectId}/data/${entity}`, { method: 'POST', body: jsonBody(body) }),
  updateProjectRecord: (projectId: string, entity: string, recordId: string, body: Record<string, unknown>): Promise<RecordItem> =>
    request<RecordItem>(`/projects/${projectId}/data/${entity}/${recordId}`, { method: 'PATCH', body: jsonBody(body) }),
  deleteProjectRecord: (projectId: string, entity: string, recordId: string): Promise<{ id: string }> =>
    request<{ id: string }>(`/projects/${projectId}/data/${entity}/${recordId}`, { method: 'DELETE' }),

  getProjectAiStatus: (projectId: string): Promise<Record<string, unknown>> =>
    request(`/projects/${projectId}/ai/status`),
  runProjectAiAction: (projectId: string, body: import('./runtime-ai').AiActionBody): Promise<import('./runtime-ai').AiResult> =>
    request(`/projects/${projectId}/ai/actions`, { method: 'POST', body: jsonBody(body) }),
  runPublicAiAction: (slug: string, body: import('./runtime-ai').AiActionBody): Promise<import('./runtime-ai').AiResult> =>
    request(`/public/sites/${slug}/ai/actions`, { method: 'POST', body: jsonBody(body) }),

  getPublicSite: (slug: string): Promise<PublicSitePayload | AppSpec> =>
    request(`/public/sites/${slug}`),
  getProjectArtifact: (projectId: string): Promise<ProjectArtifact> =>
    request<ProjectArtifact>(`/projects/${projectId}/artifact`),
  listPublicRecords: (slug: string, entity: string, query?: QueryParams): Promise<RecordItem[] | RecordListResponse> =>
    request<RecordItem[] | RecordListResponse>(`/public/sites/${slug}/data/${entity}`, {}, query),
  createPublicRecord: (slug: string, entity: string, body: Record<string, unknown>): Promise<RecordItem> =>
    request<RecordItem>(`/public/sites/${slug}/data/${entity}`, { method: 'POST', body: jsonBody(body) }),
  updatePublicRecord: (slug: string, entity: string, recordId: string, body: Record<string, unknown>): Promise<RecordItem> =>
    request<RecordItem>(`/public/sites/${slug}/data/${entity}/${recordId}`, { method: 'PATCH', body: jsonBody(body) }),
  deletePublicRecord: (slug: string, entity: string, recordId: string): Promise<{ id: string }> =>
    request<{ id: string }>(`/public/sites/${slug}/data/${entity}/${recordId}`, { method: 'DELETE' }),
  remixSite: (slug: string, body: { projectName?: string; copyData?: boolean } = {}): Promise<{ projectId: string; redirectUrl?: string }> =>
    request(`/public/sites/${slug}/remix`, { method: 'POST', body: jsonBody(body) }),

  listDiscover: (query?: QueryParams): Promise<DiscoverItem[]> => request<DiscoverItem[]>('/discover', {}, query),

  listWorkspaces: (): Promise<Workspace[]> => request<Workspace[]>('/workspaces'),
  createWorkspace: (body: Record<string, unknown>): Promise<Workspace> =>
    request<Workspace>('/workspaces', { method: 'POST', body: jsonBody(body) }),
  updateWorkspace: (workspaceId: string, body: Record<string, unknown>): Promise<Workspace> =>
    request<Workspace>(`/workspaces/${workspaceId}`, { method: 'PATCH', body: jsonBody(body) }),
  deleteWorkspace: (workspaceId: string): Promise<{ id: string; deleted: boolean }> =>
    request<{ id: string; deleted: boolean }>(`/workspaces/${workspaceId}`, { method: 'DELETE' }),

  listAutomations: (workspaceId?: string): Promise<Automation[]> =>
    request<Automation[]>('/automations', {}, { workspaceId }),
  getAutomation: (automationId: string): Promise<Automation> =>
    request<Automation>(`/automations/${automationId}`),
  createAutomation: (body: AutomationUpsertInput): Promise<Automation> =>
    request<Automation>('/automations', { method: 'POST', body: jsonBody(body) }),
  updateAutomation: (automationId: string, body: Partial<AutomationUpsertInput>): Promise<Automation> =>
    request<Automation>(`/automations/${automationId}`, { method: 'PATCH', body: jsonBody(body) }),
  deleteAutomation: (automationId: string): Promise<{ id: string; deleted: boolean }> =>
    request<{ id: string; deleted: boolean }>(`/automations/${automationId}`, { method: 'DELETE' }),
  runAutomationNow: (automationId: string): Promise<AutomationRunRecord> =>
    request<AutomationRunRecord>(`/automations/${automationId}/run-now`, { method: 'POST' }),
  listAutomationRuns: (automationId: string): Promise<AutomationRunRecord[]> =>
    request<AutomationRunRecord[]>(`/automations/${automationId}/runs`),

  previewTemplateSpec: (body: { prompt: string; name?: string; templateId?: string }): Promise<{ spec: AppSpec }> =>
    request<{ spec: AppSpec }>('/templates/preview-spec', { method: 'POST', body: jsonBody(body) }),
};

export function openRunEvents(runId: string, afterSequence: number, onEvent: (event: AgentEvent) => void): EventSource {
  const source = new EventSource(buildUrl(`/runs/${runId}/events`, { afterSequence, live: true }));
  const handle = (raw: MessageEvent<string>): void => {
    try {
      const event = normalizeRunEvent(JSON.parse(raw.data) as unknown);
      if (event) onEvent(event);
    } catch {
      // Heartbeats and non-JSON comments are ignored by EventSource; malformed frames are skipped.
    }
  };

  RUN_EVENT_NAMES.forEach((name) => source.addEventListener(name, handle as EventListener));
  source.addEventListener('agent.event', handle as EventListener);
  source.addEventListener('message', handle as EventListener);
  return source;
}
