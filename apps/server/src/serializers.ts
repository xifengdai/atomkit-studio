import type {
  AgentCritique,
  AgentInteraction,
  AgentMessage,
  AgentProposal,
  AgentRun,
  AppVersion,
  Message,
  Project,
  PromptQueueItem,
} from '@prisma/client';
import type {
  AgentCritiqueDTO,
  AgentInteractionDTO,
  AgentMessageDTO,
  AgentProposalDTO,
  ProjectDTO,
  PromptQueueItemDTO,
  RunDetailDTO,
  VersionSummary,
  VersionChangeSummary,
} from '@atomkit/shared';
import { redactFilesystemPaths } from './services/error-redaction.js';

export interface MessageDTO {
  id: string;
  projectId: string;
  role: string;
  authorAgent: string | null;
  agentRole: string | null;
  clientMessageId: string | null;
  kind: string;
  content: string;
  metadata: unknown;
  feedback: string | null;
  createdAt: string;
}

const iso = (value: Date | null | undefined): string | null => (value ? value.toISOString() : null);

function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function projectToDTO(row: Project): ProjectDTO {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    prompt: row.prompt,
    templateId: row.templateId,
    templateSelected: row.templateSelected,
    teamMode: row.teamMode,
    inputMode: row.inputMode as ProjectDTO['inputMode'],
    slug: row.slug,
    starred: row.starred,
    status: row.status,
    currentVersionId: row.currentVersionId,
    publishedSiteId: row.publishedSiteId,
    queuePaused: row.queuePaused,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function runToDTO(row: AgentRun): RunDetailDTO {
  return {
    id: row.id,
    projectId: row.projectId,
    messageId: row.messageId,
    status: row.status as RunDetailDTO['status'],
    phase: (row.phase as RunDetailDTO['phase']) ?? undefined,
    currentStep: row.currentStep,
    orchestrationMode: row.orchestrationMode as RunDetailDTO['orchestrationMode'],
    generatorMode: row.generatorMode as RunDetailDTO['generatorMode'],
    providerId: row.providerId,
    provider: row.provider,
    providerSource: row.providerSource,
    model: row.model,
    promptTokens: row.promptTokens,
    completionTokens: row.completionTokens,
    totalTokens: row.totalTokens,
    error: row.error ? redactFilesystemPaths(row.error) : row.error,
    cancelRequested: row.cancelRequested,
    startedAt: iso(row.startedAt),
    finishedAt: iso(row.finishedAt),
    createdAt: row.createdAt.toISOString(),
  };
}

export function messageToDTO(row: Message): MessageDTO {
  return {
    id: row.id,
    projectId: row.projectId,
    role: row.role,
    authorAgent: row.authorAgent,
    agentRole: row.authorAgent,
    clientMessageId: row.clientMessageId,
    kind: row.kind,
    content: row.content,
    metadata: parseJson<unknown>(row.metadataJson, null),
    feedback: row.feedback,
    createdAt: row.createdAt.toISOString(),
  };
}

export function agentMessageToDTO(row: AgentMessage): AgentMessageDTO {
  return {
    id: row.id,
    runId: row.runId,
    sequence: row.sequence,
    round: row.round,
    fromAgent: row.fromAgent as AgentMessageDTO['fromAgent'],
    toAgent: (row.toAgent as AgentMessageDTO['toAgent']) ?? undefined,
    kind: row.kind as AgentMessageDTO['kind'],
    topicKey: row.topicKey ?? undefined,
    proposalId: row.proposalId ?? undefined,
    parentMessageId: row.parentMessageId ?? undefined,
    content: row.content,
    payload: parseJson<unknown>(row.payloadJson, undefined),
    confidence: row.confidence ?? undefined,
    durationMs: row.durationMs ?? undefined,
    promptTokens: row.promptTokens ?? undefined,
    completionTokens: row.completionTokens ?? undefined,
    createdAt: row.createdAt.toISOString(),
  };
}

export function proposalToDTO(row: AgentProposal): AgentProposalDTO {
  return {
    id: row.id,
    runId: row.runId,
    round: row.round,
    topicKey: row.topicKey,
    authorAgent: row.authorAgent as AgentProposalDTO['authorAgent'],
    kind: row.kind as AgentProposalDTO['kind'],
    baseVersionId: row.baseVersionId,
    parentProposalId: row.parentProposalId,
    status: row.status as AgentProposalDTO['status'],
    title: row.title,
    rationale: row.rationale,
    payload: parseJson(row.payloadJson, {}),
    confidence: row.confidence ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function critiqueToDTO(row: AgentCritique): AgentCritiqueDTO {
  return {
    id: row.id,
    runId: row.runId,
    proposalId: row.proposalId,
    reviewerAgent: row.reviewerAgent as AgentCritiqueDTO['reviewerAgent'],
    verdict: row.verdict as AgentCritiqueDTO['verdict'],
    severity: row.severity as AgentCritiqueDTO['severity'],
    content: row.content,
    issues: parseJson(row.issuesJson, []),
    suggestedPatch: parseJson<unknown>(row.suggestedPatchJson, undefined),
    createdAt: row.createdAt.toISOString(),
  };
}

export function interactionToDTO(row: AgentInteraction): AgentInteractionDTO {
  const options = parseJson<AgentInteractionDTO['options']>(row.optionsJson, undefined);
  const storedSchema = parseJson<{ questions?: unknown[] } | undefined>(row.schemaJson, undefined);
  const schema = storedSchema?.questions?.length
    ? storedSchema
    : options?.length
      ? {
          questions: [
            {
              id: 'optionId',
              title: row.title,
              prompt: row.prompt,
              type: 'single',
              required: true,
              options: options.map((option) => ({ ...option, value: option.id })),
            },
          ],
        }
      : storedSchema;

  return {
    id: row.id,
    runId: row.runId,
    projectId: row.projectId,
    kind: row.kind as AgentInteractionDTO['kind'],
    status: row.status as AgentInteractionDTO['status'],
    title: row.title,
    prompt: row.prompt,
    schema,
    options,
    response: parseJson<unknown>(row.responseJson, undefined),
    responseText: row.responseText ?? undefined,
    createdByAgent: (row.createdByAgent as AgentInteractionDTO['createdByAgent']) ?? undefined,
    expiresAt: iso(row.expiresAt),
    answeredAt: iso(row.answeredAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function queueItemToDTO(row: PromptQueueItem): PromptQueueItemDTO {
  const storedProviderOverride = parseJson<Record<string, unknown> | undefined>(row.providerOverrideJson, undefined);
  const publicProviderOverride = storedProviderOverride
    ? (() => {
        const { apiKey: _apiKey, credentialId: _credentialId, ...publicFields } = storedProviderOverride;
        return publicFields;
      })()
    : undefined;

  return {
    id: row.id,
    projectId: row.projectId,
    clientMessageId: row.clientMessageId ?? undefined,
    content: row.content,
    position: row.position,
    status: row.status as PromptQueueItemDTO['status'],
    requestedBy: row.requestedBy,
    selection: parseJson<unknown>(row.selectionJson, undefined),
    providerOverride: publicProviderOverride,
    lastError: row.lastError,
    sentAt: iso(row.sentAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function versionToSummary(row: AppVersion, includeSpec = false): VersionSummary {
  const changeSummary = parseJson<VersionChangeSummary | null>(row.changeSummaryJson, null);
  let creator: VersionSummary['creator'];
  if (row.source === 'chat') {
    creator = { kind: 'agent', displayName: row.creatorDisplayName ?? 'Alex · Engineer', agentRole: 'alex' };
  } else if (row.source === 'restore' || row.source === 'manual') {
    creator = { kind: 'user', displayName: row.creatorDisplayName ?? 'Reviewer' };
  } else {
    creator = { kind: 'system', displayName: row.creatorDisplayName ?? 'AtomKit Runtime' };
  }
  const thumbnail = parseJson<VersionSummary['thumbnail']>(row.thumbnailJson, {
    kind: 'skeleton',
    value: row.id,
  });

  return {
    id: row.id,
    projectId: row.projectId,
    versionNumber: row.versionNumber,
    label: row.label,
    title: row.title,
    description: row.description,
    summary: changeSummary ? changeSummary.highlights.join('\n') : row.description,
    aiSummary: row.aiSummary,
    summaryStatus: row.summaryStatus as VersionSummary['summaryStatus'],
    summaryProvider: row.summaryProvider,
    summaryModel: row.summaryModel,
    summaryGeneratedAt: iso(row.summaryGeneratedAt),
    changeSummary,
    tag: row.tag,
    thumbnail,
    creator,
    source: row.source as VersionSummary['source'],
    parentVersionId: row.parentVersionId,
    restorable: true,
    artifactKind: row.artifactKind === 'code' ? 'code' : 'appspec',
    codeBuildStatus: (row.codeBuildStatus as 'none' | 'built' | 'failed') ?? 'none',
    ...(includeSpec ? { spec: parseJson<unknown>(row.specJson, {}) } : {}),
    createdAt: row.createdAt.toISOString(),
  };
}
