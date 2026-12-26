import {
  applyChatEdit,
  validateAppSpec,
  type AgentInteractionDTO,
  type AppSpec,
  type EditResult,
  type ProviderOverride,
  type RunDetailDTO,
  type SelectionContext,
  type VersionSource,
} from '@atomkit/shared';
import { prisma } from '../db.js';
import { env } from '../env.js';
import { AppError } from '../app-error.js';
import { appendEvent } from '../events/event-service.js';
import { runToDTO } from '../serializers.js';
import { createRunRecord, findActiveRun, getRunOrThrow, isStopRequested } from '../services/run-service.js';
import { createVersion, generateAiSummaryForVersion } from '../services/version-service.js';
import {
  claimNextQueueItem,
  enqueueItem,
  failQueueItem,
  markQueueItemSent,
} from '../services/queue-service.js';
import { createQuestion } from '../services/interaction-service.js';
import {
  configuredMultiAgentMode,
  resolvePersistedProviderOverride,
  resolveRunProvider,
  toPersistedProviderOverride,
  providerStatus,
  type ResolvedProvider,
} from '../services/provider-service.js';
import { recordCritique, recordProposal, recordAgentMessage } from './agent-recorder.js';
import { NegotiationBrain } from './negotiation-brain.js';
import { withProjectRunLock } from '../services/project-run-lock.js';
import { redactProviderError } from '../services/error-redaction.js';

interface RunBudget {
  content: string;
  mode: 'initial' | 'edit';
  selection?: SelectionContext;
  providerOverride?: unknown;
  queueItemId?: string;
  guided?: boolean;
  resumedAnswer?: string;
  credentialReferencePresent?: boolean;
}

export interface StartRunInput {
  projectId: string;
  messageId: string;
  content: string;
  mode: 'initial' | 'edit';
  options?: {
    selection?: SelectionContext;
    providerOverride?: ProviderOverride;
    guided?: boolean;
    queueItemId?: string;
    credentialReferencePresent?: boolean;
  };
}

async function delay(ms: number): Promise<void> {
  if (ms > 0) await new Promise((resolve) => setTimeout(resolve, ms));
}

async function patchRun(runId: string, data: Parameters<typeof prisma.agentRun.update>[0]['data'], eventMessage?: string): Promise<RunDetailDTO> {
  const row = await prisma.agentRun.update({ where: { id: runId }, data });
  const dto = runToDTO(row);
  await appendEvent({ runId, type: 'run.updated', message: eventMessage, payload: dto });
  return dto;
}

function parseBudget(raw: string | null): RunBudget {
  if (!raw) return { content: '', mode: 'edit' };
  try {
    return JSON.parse(raw) as RunBudget;
  } catch {
    return { content: '', mode: 'edit' };
  }
}

async function completeUnchangedEditRun(input: {
  runId: string;
  agent: 'mike' | 'alex';
  edit: EditResult;
}): Promise<void> {
  const content = `${input.edit.reply} No AppSpec or immutable version was changed for this request.`;
  await recordAgentMessage({
    runId: input.runId,
    fromAgent: input.agent,
    kind: 'decision',
    round: 0,
    topicKey: 'unchanged-edit',
    content,
    payload: { changed: false, versionCreated: false, operations: input.edit.operations },
  });
  await patchRun(input.runId, {
    status: 'succeeded',
    phase: 'succeeded',
    currentStep: 'No AppSpec change needed',
    error: null,
    finishedAt: new Date(),
  }, 'No semantic AppSpec change detected.');
  await appendEvent({
    runId: input.runId,
    type: 'done',
    message: 'succeeded-without-version',
    payload: { status: 'succeeded', changed: false, versionCreated: false },
  });
}

export function startRunForNewMessage(input: StartRunInput): Promise<RunDetailDTO> {
  return withProjectRunLock(input.projectId, () => startRunForNewMessageLocked(input));
}

async function startRunForNewMessageLocked(input: StartRunInput): Promise<RunDetailDTO> {
  const active = await findActiveRun(input.projectId);
  if (active) throw AppError.conflict('run_active', 'This project already has an active run. The prompt was queued.');

  const project = await prisma.project.findUnique({ where: { id: input.projectId } });
  if (!project) throw AppError.notFound('project_not_found', 'Project not found.');

  const provider = resolveRunProvider(input.options?.providerOverride);
  const mode = configuredMultiAgentMode();
  const remoteReady = Boolean(provider.apiKey) && provider.kind !== 'deterministic' && mode !== 'deterministic';
  const orchestrationMode = project.teamMode === false
    ? 'single-agent'
    : remoteReady ? 'multi-agent-real' : 'multi-agent-local';
  const run = await createRunRecord({
    projectId: input.projectId,
    messageId: input.messageId,
    orchestrationMode,
    generatorMode: mode,
    providerId: provider.id,
    provider: provider.kind,
    providerSource: provider.source,
    model: provider.model,
    phase: 'queued',
    currentStep: 'Preparing the agent team',
  });

  const budget: RunBudget = {
    content: input.content,
    mode: input.mode,
    selection: input.options?.selection,
    providerOverride: toPersistedProviderOverride(input.options?.providerOverride, `project:${input.projectId}`),
    guided: input.options?.guided,
    queueItemId: input.options?.queueItemId,
    credentialReferencePresent: input.options?.credentialReferencePresent,
  };
  await prisma.agentRun.update({ where: { id: run.id }, data: { budgetJson: JSON.stringify(budget) } });
  void executeRun(run.id).catch(async (error: unknown) => {
    const message = redactProviderError(error, [provider.apiKey]);
    await patchRun(run.id, { status: 'failed', phase: 'failed', error: message, finishedAt: new Date() }, message).catch(() => undefined);
  });
  return getRunOrThrow(run.id);
}

export async function queuePromptForActiveRun(input: {
  projectId: string;
  content: string;
  clientMessageId?: string;
  selection?: unknown;
  providerOverride?: unknown;
}): Promise<{ queued: true; queueItemId: string; activeRunId: string }> {
  const active = await findActiveRun(input.projectId);
  if (!active) throw AppError.badRequest('no_active_run', 'There is no active run to queue this prompt.');
  const item = await enqueueItem(input);
  await appendEvent({ runId: active.id, type: 'queue.updated', message: 'Prompt added to the persistent queue.', payload: { item } });
  return { queued: true, queueItemId: item.id, activeRunId: active.id };
}

async function finishStopped(runId: string): Promise<void> {
  await patchRun(runId, {
    status: 'stopped',
    phase: 'stopped',
    currentStep: 'Stopped at a safe turn boundary',
    finishedAt: new Date(),
  }, 'Run stopped by reviewer.');
  await appendEvent({ runId, type: 'done', message: 'stopped', payload: { status: 'stopped' } });
}

async function executeRun(runId: string): Promise<void> {
  const runRow = await prisma.agentRun.findUnique({ where: { id: runId } });
  if (!runRow) return;
  const budget = parseBudget(runRow.budgetJson);
  let provider: ResolvedProvider | undefined;

  try {
    const project = await prisma.project.findUnique({ where: { id: runRow.projectId } });
    if (!project) throw new Error('Project disappeared during run.');
    const providerOverride = resolvePersistedProviderOverride(
      budget.providerOverride,
      `project:${runRow.projectId}`,
    );
    provider = resolveRunProvider(providerOverride);
    const brain = new NegotiationBrain(
      runId,
      provider,
      configuredMultiAgentMode(),
      runRow.orchestrationMode === 'single-agent',
    );

    await patchRun(runId, {
      status: 'running',
      phase: 'planning',
      currentStep: project.teamMode === false
        ? 'Preparing the Single Agent fast path'
        : 'Mike is framing the mission and agent budget',
      startedAt: runRow.startedAt ?? new Date(),
      error: null,
    }, 'Agent run started.');
    await appendEvent({ runId, type: 'provider.status', payload: providerStatus(providerOverride) });

    const storedOverride = budget.providerOverride;
    const storedCredentialId = storedOverride && typeof storedOverride === 'object' && 'credentialId' in storedOverride
      ? (storedOverride as Record<string, unknown>).credentialId
      : undefined;
    const hadCredentialReference = typeof storedCredentialId === 'string'
      || budget.credentialReferencePresent === true;
    if (hadCredentialReference && !providerOverride?.apiKey) {
      await appendEvent({
        runId,
        type: 'provider.credential.unavailable',
        agent: 'system',
        message: 'The request-scoped provider credential expired or could not be restored; continuing with the available server provider or deterministic engine.',
        payload: { credentialReferencePresent: true },
      });
    }

    await delay(env.agentTurnDelayMs);
    if (await isStopRequested(runId)) return finishStopped(runId);

    const prompt = budget.content || project.prompt;

    if (budget.guided && !budget.resumedAnswer) {
      const solo = project.teamMode === false;
      const interaction = await createQuestion({
        projectId: project.id,
        runId,
        title: 'Which product direction should the build lock first?',
        prompt: solo
          ? 'Alex needs one product choice before freezing the first AppSpec. You can accept the recommended direction or emphasize a different reviewer path.'
          : 'Emma needs one product choice before freezing the first plan. You can accept the recommended direction or emphasize a different reviewer path.',
        options: [
          { id: 'recommended', label: 'Use recommended scope', description: 'Follow the template and plan detected from the prompt.' },
          { id: 'crud-first', label: 'Prioritize data + CRUD', description: 'Spend the first version on entities, forms and tables.' },
          { id: 'story-first', label: 'Prioritize pages + story', description: 'Polish marketing pages, hero, FAQ and calls to action.' },
        ],
        createdByAgent: solo ? 'alex' : 'emma',
      });
      await patchRun(runId, {
        status: 'awaiting_approval',
        phase: 'planning',
        currentStep: 'Waiting for reviewer answer',
        interactionId: interaction.id,
      }, 'Question requested.');
      await appendEvent({
        runId,
        type: 'interaction.requested',
        agent: solo ? 'alex' : 'emma',
        message: interaction.title,
        payload: interaction,
      });
      return;
    }

    if (project.teamMode === false) {
      await runSingleAgentAndBuild(runId, project.id, prompt, budget, provider, brain);
      return;
    }

    const missionFallback = `Mission accepted. We will convert this request into a validated AppSpec, preserve an audit trail of proposals and critiques, and only create a version after semantic validation passes. Request: “${prompt.slice(0, 500)}”`;
    const missionContent = await brain.text({
      role: 'mike',
      stage: 'mission-framing',
      instruction: 'Open the multi-agent run as Mike, the coordinator. State the mission, guardrails, audit trail and definition of done in 2-4 concise sentences. Do not claim the app is already built.',
      prompt,
      context: { mode: budget.mode, maxTurns: env.agentMaxTurns, maxRevisionRounds: env.agentMaxRevisionRounds },
      fallback: missionFallback,
      round: 0,
      topicKey: 'mission',
    });
    await recordAgentMessage({
      runId,
      fromAgent: 'mike',
      toAgent: 'emma',
      round: 0,
      topicKey: 'mission',
      content: missionContent,
      payload: { maxTurns: env.agentMaxTurns, maxRevisionRounds: env.agentMaxRevisionRounds, modelBrain: brain.orchestrationMode === 'multi-agent-real' },
    });
    await delay(env.agentTurnDelayMs);

    await runNegotiationAndBuild(runId, project.id, prompt, budget, provider, brain);
  } catch (error) {
    if (await isStopRequested(runId)) return finishStopped(runId);
    const message = redactProviderError(error, [provider?.apiKey]);
    await patchRun(runId, { status: 'failed', phase: 'failed', currentStep: 'Run failed', error: message, finishedAt: new Date() }, message);
    await appendEvent({ runId, type: 'done', message: 'failed', payload: { status: 'failed', error: message } });
  } finally {
    const fresh = await prisma.agentRun.findUnique({ where: { id: runId } });
    if (fresh && ['succeeded', 'failed', 'stopped'].includes(fresh.status)) {
      await drainProjectQueue(runRow.projectId).catch(() => undefined);
    }
  }
}

async function runSingleAgentAndBuild(
  runId: string,
  projectId: string,
  prompt: string,
  budget: RunBudget,
  provider: ResolvedProvider,
  brain: NegotiationBrain,
): Promise<void> {
  const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
  const currentSpec = JSON.parse(project.workingSpecJson) as AppSpec;
  let candidate: AppSpec = currentSpec;
  let intent = prompt;
  let operations: unknown[] = [];
  let source: VersionSource = 'initial';

  if (budget.mode === 'edit') {
    const edit = applyChatEdit(currentSpec, prompt, budget.selection);
    if (!edit.changed) {
      await completeUnchangedEditRun({ runId, agent: 'alex', edit });
      return;
    }
    candidate = edit.spec;
    intent = edit.intent;
    operations = edit.operations;
    source = edit.operations.some((op) => op.type === 'theme' || op.type === 'selection-patch') ? 'theme' : 'chat';
  }

  if (budget.resumedAnswer) intent = `${intent}\nReviewer guidance: ${budget.resumedAnswer}`;

  await patchRun(runId, {
    phase: 'generating',
    currentStep: 'Alex is applying the request and preparing validation',
  }, 'Single-agent fast path started.');

  const summary = await brain.text({
    role: 'alex',
    stage: 'single-agent-build',
    instruction: 'Act as Alex in the Solo/Single-Agent fast path. Explain the concrete AppSpec change, impacted pages/entities, and that the deterministic Validator and immutable version boundary remain mandatory. Do not claim arbitrary generated code was executed.',
    prompt,
    context: {
      mode: budget.mode,
      intent,
      operations,
      pageCount: candidate.pages.length,
      entityCount: candidate.entities.length,
    },
    fallback: budget.mode === 'initial'
      ? 'Applied the prompt to a validated starter AppSpec and prepared the runtime, records, version and publish boundaries for review.'
      : 'Applied a constrained immutable AppSpec edit and prepared the candidate for semantic validation and version diffing.',
    round: 0,
    topicKey: 'single-agent-build',
    maxTokens: 320,
  });

  await recordAgentMessage({
    runId,
    fromAgent: 'alex',
    kind: 'message',
    round: 0,
    topicKey: 'single-agent-build',
    content: summary,
    payload: {
      singleAgent: true,
      operations,
      modelBrain: brain.orchestrationMode === 'multi-agent-real',
    },
  });
  await delay(env.agentTurnDelayMs);
  if (await isStopRequested(runId)) return finishStopped(runId);

  await recordAgentMessage({
    runId,
    fromAgent: 'validator',
    kind: 'tool_call',
    round: 0,
    topicKey: 'single-agent-build',
    content: 'tool: validate_app_spec — running Zod schema, page/navigation references, entity/field consistency and security checks.',
    payload: { tool: 'validate_app_spec', singleAgent: true },
  });

  const validation = validateAppSpec(candidate);
  await recordAgentMessage({
    runId,
    fromAgent: 'validator',
    kind: 'tool_result',
    round: 0,
    topicKey: 'single-agent-build',
    content: validation.valid ? `Validation passed with ${validation.warnings.length} warning(s).` : `Validation failed: ${validation.errors.map((issue) => issue.message).join('; ')}`,
    payload: validation,
  });

  if (!validation.valid) {
    await patchRun(runId, {
      status: 'failed',
      phase: 'validating',
      currentStep: 'AppSpec validation failed',
      error: validation.errors[0]?.message ?? 'Invalid AppSpec',
      finishedAt: new Date(),
    });
    await appendEvent({ runId, type: 'done', payload: { status: 'failed', validation } });
    return;
  }

  await recordAgentMessage({
    runId,
    fromAgent: 'alex',
    kind: 'decision',
    round: 0,
    topicKey: 'single-agent-build',
    content: 'Single-agent candidate passed validation. Creating an immutable version and refreshing the working canvas.',
    payload: { decision: 'accept_validated_candidate', singleAgent: true },
  });
  await appendEvent({ runId, type: 'consensus.reached', agent: 'alex', message: 'Single-agent run produced a validated AppSpec.', payload: { singleAgent: true } });

  const version = await createVersion({
    projectId,
    spec: candidate,
    source,
    intent,
    parentVersionId: project.currentVersionId,
    runId,
    creatorDisplayName: 'Alex · Engineer',
  });

  await prisma.project.update({
    where: { id: projectId },
    data: { name: candidate.name, workingSpecJson: JSON.stringify(candidate) },
  });

  if (env.aiVersionSummary && provider.apiKey && provider.kind !== 'deterministic') {
    await generateAiSummaryForVersion(version.id, provider, runId);
  }

  await patchRun(runId, {
    status: 'succeeded',
    phase: 'succeeded',
    currentStep: `${version.label} ready`,
    error: null,
    finishedAt: new Date(),
  }, 'Single-agent generation succeeded.');
  await appendEvent({ runId, type: 'done', message: 'succeeded', payload: { status: 'succeeded', versionId: version.id, versionNumber: version.versionNumber, singleAgent: true } });
}

async function runNegotiationAndBuild(
  runId: string,
  projectId: string,
  prompt: string,
  budget: RunBudget,
  provider: ResolvedProvider,
  brain: NegotiationBrain,
): Promise<void> {
  const project = await prisma.project.findUniqueOrThrow({ where: { id: projectId } });
  const currentSpec = JSON.parse(project.workingSpecJson) as AppSpec;
  let candidate: AppSpec = currentSpec;
  let intent = prompt;
  let operations: unknown[] = [];
  let source: VersionSource = 'initial';

  if (budget.mode === 'edit') {
    const edit = applyChatEdit(currentSpec, prompt, budget.selection);
    if (!edit.changed) {
      await completeUnchangedEditRun({ runId, agent: 'mike', edit });
      return;
    }
    candidate = edit.spec;
    intent = edit.intent;
    operations = edit.operations;
    source = edit.operations.some((op) => op.type === 'theme' || op.type === 'selection-patch') ? 'theme' : 'chat';
  }

  if (budget.resumedAnswer) intent = `${intent}\nReviewer guidance: ${budget.resumedAnswer}`;

  await appendEvent({ runId, type: 'negotiation.round.started', agent: 'mike', message: 'Round 0: product scope proposal', payload: { round: 0, topicKey: 'product-scope' } });

  const emmaRationale = await brain.text({
    role: 'emma',
    stage: 'product-scope-proposal',
    instruction: 'Act as Emma, product/UX lead. Propose a crisp scope and reviewer journey, identify the key screens and data needs, and explain why this is testable in a no-registration demo. Do not claim implementation has finished.',
    prompt,
    context: {
      mode: budget.mode,
      intent,
      reviewerGuidance: budget.resumedAnswer ?? null,
      pages: candidate.pages.map((page) => ({ id: page.id, title: page.title, slug: page.slug })),
      entities: candidate.entities.map((entity) => ({ name: entity.name, fields: entity.fields.map((field) => field.name) })),
    },
    fallback: budget.mode === 'initial'
      ? 'Deliver a no-registration reviewer path: prompt → negotiated AppSpec → interactive runtime → persisted records → version history → publish/remix.'
      : 'Limit the change to strongly typed AppSpec surfaces so the runtime, validation and version diff remain predictable.',
    round: 0,
    topicKey: 'product-scope',
    maxTokens: 360,
  });

  const emmaProposal = await recordProposal({
    runId,
    round: 0,
    topicKey: 'product-scope',
    authorAgent: 'emma',
    kind: 'plan',
    title: budget.mode === 'initial' ? 'MVP scope and reviewer journey' : 'Revision scope and impacted surfaces',
    rationale: emmaRationale,
    payload: {
      intent,
      templateId: candidate.templateId,
      pages: candidate.pages.map((page) => ({ id: page.id, title: page.title, slug: page.slug })),
      entities: candidate.entities.map((entity) => ({ name: entity.name, fields: entity.fields.map((field) => field.name) })),
      reviewerGuidance: budget.resumedAnswer ?? null,
    },
  });
  await delay(env.agentTurnDelayMs);

  const bobCritiqueContent = await brain.text({
    role: 'bob',
    stage: 'blocking-architecture-critique',
    instruction: 'Act as Bob, architect and blocking reviewer. Challenge Emma’s proposal with concrete architecture and reliability requirements. Explain why interactive blocks must bind to a validated AppSpec, why records need server validation, and why versions/publish need immutable boundaries. Keep it firm but constructive.',
    prompt,
    context: { proposalTitle: emmaProposal.title, proposalRationale: emmaProposal.rationale, mode: budget.mode },
    fallback: 'Blocking architectural concern: the plan must not stop at visual blocks. It needs a validated AppSpec contract, explicit entity fields, navigation/page referential integrity, server-side record validation, immutable versions and a publish boundary.',
    round: 0,
    topicKey: 'product-scope',
    maxTokens: 360,
  });

  const blockingCritique = await recordCritique({
    runId,
    proposalId: emmaProposal.id,
    reviewerAgent: 'bob',
    verdict: 'blocking',
    severity: 'error',
    round: 0,
    topicKey: 'product-scope',
    content: bobCritiqueContent,
    issues: [
      { path: 'entities', message: 'Every interactive table/form must bind to a declared entity and field set.', severity: 'error' },
      { path: 'navigation.items.pageId', message: 'Navigation targets must resolve to existing pages.', severity: 'error' },
      { path: 'versions', message: 'Working spec and immutable published versions must be separated.', severity: 'error' },
    ],
  });

  const emmaRevision = await brain.text({
    role: 'emma',
    stage: 'scope-revision',
    instruction: 'Act as Emma responding to Bob’s blocking critique. Explicitly accept the valid architectural constraints and describe the revised scope, reviewer journey and delivery boundary. Do not argue against required validation, persistence, versions or publish checks.',
    prompt,
    context: { originalProposal: emmaProposal.rationale, blockingCritique: blockingCritique.content, critiqueIssues: blockingCritique.issues },
    fallback: 'Accepted Bob’s blocking critique. The scope now includes AppSpec validation, project-scoped EntityRecord CRUD, version diff/summary and publish checks before a public route is enabled.',
    round: 0,
    topicKey: 'product-scope',
    maxTokens: 340,
  });

  const revisedProposal = await recordProposal({
    runId,
    round: 0,
    topicKey: 'product-scope',
    authorAgent: 'emma',
    kind: 'revision',
    parentProposalId: emmaProposal.id,
    title: 'Revised scope with contract and persistence boundaries',
    rationale: emmaRevision,
    payload: { acceptedCritiqueIds: [blockingCritique.id], contract: 'AppSpec Zod + semantic validation', persistence: 'SQLite EntityRecord JSON with field whitelist' },
    status: 'revised',
  });
  await appendEvent({ runId, type: 'negotiation.round.completed', agent: 'mike', message: 'Round 0 reached a revised product/architecture contract.', payload: { round: 0, proposalIds: [emmaProposal.id, revisedProposal.id], critiqueIds: [blockingCritique.id], blockingOpen: false, status: 'consensus' } });
  await delay(env.agentTurnDelayMs);
  if (await isStopRequested(runId)) return finishStopped(runId);

  await appendEvent({ runId, type: 'negotiation.round.started', agent: 'bob', message: 'Round 1: AppSpec candidate and tool validation', payload: { round: 1, topicKey: 'appspec-candidate' } });
  const architectureRationale = await brain.text({
    role: 'bob',
    stage: 'architecture-proposal',
    instruction: 'Act as Bob presenting the implementation architecture. Explain the single AppSpec source of truth, generic runtime, project-scoped validated records, persisted events/SSE, derived code artifacts, immutable versions and publish pinning.',
    prompt,
    context: { mode: budget.mode, entityCount: candidate.entities.length, pageCount: candidate.pages.length },
    fallback: 'Use one generic AppRuntime for Studio Preview, /preview and /p; keep records project-scoped; derive Code artifacts from the same AppSpec; publish points to an immutable version.',
    round: 1,
    topicKey: 'appspec-contract',
    maxTokens: 340,
  });
  const architectureProposal = await recordProposal({
    runId,
    round: 1,
    topicKey: 'appspec-contract',
    authorAgent: 'bob',
    kind: 'architecture',
    title: 'Runtime, data and version architecture',
    rationale: architectureRationale,
    payload: { runtime: 'block-registry', data: 'EntityRecord', events: 'persisted AgentEvent + SSE replay', publicBoundary: 'PublishedSite.versionId' },
  });

  const alexRationale = await brain.text({
    role: 'alex',
    stage: 'appspec-candidate',
    instruction: 'Act as Alex, implementation engineer. Introduce the concrete AppSpec candidate and the deterministic edit/generation operations. Explain the impacted pages, blocks and entities, while making clear that the Validator tool makes the final semantic check.',
    prompt,
    context: {
      mode: budget.mode,
      intent,
      operations,
      pages: candidate.pages.map((page) => ({ id: page.id, title: page.title, blocks: page.blocks.map((block) => block.type) })),
      entities: candidate.entities.map((entity) => ({ name: entity.name, fields: entity.fields.map((field) => field.name) })),
    },
    fallback: budget.mode === 'initial' ? 'Generated from prompt analysis and a battle-tested domain template, then checked against the shared Zod and semantic validators.' : 'Applied immutable semantic edits and produced a complete next AppSpec candidate for validation and diffing.',
    round: 1,
    topicKey: 'appspec-candidate',
    maxTokens: 360,
  });

  const alexProposal = await recordProposal({
    runId,
    round: 1,
    topicKey: 'appspec-candidate',
    authorAgent: 'alex',
    kind: 'app-spec',
    parentProposalId: architectureProposal.id,
    title: budget.mode === 'initial' ? 'Initial validated AppSpec candidate' : 'Patched AppSpec candidate',
    rationale: alexRationale,
    payload: { spec: candidate, operations },
    confidence: 0.9,
  });

  await recordAgentMessage({
    runId,
    fromAgent: 'validator',
    kind: 'tool_call',
    round: 1,
    topicKey: 'appspec-candidate',
    content: 'tool: validate_app_spec — running Zod schema, page/navigation references, entity/field consistency and security checks.',
    payload: { tool: 'validate_app_spec', proposalId: alexProposal.id },
  });
  const validation = validateAppSpec(candidate);
  await recordAgentMessage({
    runId,
    fromAgent: 'validator',
    kind: 'tool_result',
    round: 1,
    topicKey: 'appspec-candidate',
    proposalId: alexProposal.id,
    content: validation.valid ? `Validation passed with ${validation.warnings.length} warning(s).` : `Validation failed: ${validation.errors.map((issue) => issue.message).join('; ')}`,
    payload: validation,
  });

  if (!validation.valid) {
    await recordCritique({
      runId,
      proposalId: alexProposal.id,
      reviewerAgent: 'validator',
      verdict: 'blocking',
      round: 1,
      topicKey: 'appspec-candidate',
      content: 'The AppSpec candidate cannot create a version until all semantic errors are fixed.',
      issues: validation.errors.map((issue) => ({ path: issue.path, message: issue.message, severity: 'error' as const })),
    });
    await patchRun(runId, { status: 'failed', phase: 'validating', currentStep: 'AppSpec validation failed', error: validation.errors[0]?.message ?? 'Invalid AppSpec', finishedAt: new Date() });
    await appendEvent({ runId, type: 'done', payload: { status: 'failed', validation } });
    return;
  }

  const approvalContent = await brain.text({
    role: 'bob',
    stage: 'validated-approval',
    instruction: 'Act as Bob after the Validator tool passed. Give a concise approval that references the satisfied architecture constraints and notes the remaining demo/security boundaries. Do not invent test results that were not provided.',
    prompt,
    context: { validation, proposalId: alexProposal.id },
    fallback: 'Approved. The candidate respects entity references, route slugs, theme tokens and the immutable version boundary. No unresolved blocking critique remains.',
    round: 1,
    topicKey: 'appspec-candidate',
    maxTokens: 240,
  });

  await recordCritique({
    runId,
    proposalId: alexProposal.id,
    reviewerAgent: 'bob',
    verdict: 'approved',
    severity: 'info',
    round: 1,
    topicKey: 'appspec-candidate',
    content: approvalContent,
  });

  const decisionContent = await brain.text({
    role: 'mike',
    stage: 'consensus-decision',
    instruction: 'Act as Mike closing the run. State the consensus decision, what will be persisted as an immutable version, and what the reviewer can do next in Preview, History, Data and Publish. Keep it to 2-4 sentences.',
    prompt,
    context: { versionSource: source, validationWarnings: validation.warnings.length, proposalId: alexProposal.id },
    fallback: 'Consensus reached: Emma’s scope, Bob’s contract and Alex’s validated AppSpec are accepted. Creating an immutable version and refreshing the working canvas.',
    round: 1,
    topicKey: 'consensus',
    maxTokens: 260,
  });

  await recordAgentMessage({
    runId,
    fromAgent: 'mike',
    kind: 'decision',
    round: 1,
    topicKey: 'consensus',
    content: decisionContent,
    payload: { decision: 'accept_candidate', proposalId: alexProposal.id, modelBrain: brain.orchestrationMode === 'multi-agent-real' },
  });
  await appendEvent({ runId, type: 'consensus.reached', agent: 'mike', message: 'The bounded agent team reached consensus.', payload: { round: 1, proposalId: alexProposal.id } });
  await appendEvent({ runId, type: 'negotiation.round.completed', agent: 'mike', message: 'Negotiation completed with accepted AppSpec.', payload: { round: 1, status: 'consensus', blockingOpen: false } });

  const version = await createVersion({
    projectId,
    spec: candidate,
    source,
    intent,
    parentVersionId: project.currentVersionId,
    runId,
    creatorDisplayName: 'Alex · Engineer',
  });

  await prisma.project.update({
    where: { id: projectId },
    data: { name: candidate.name, workingSpecJson: JSON.stringify(candidate) },
  });

  if (env.aiVersionSummary && provider.apiKey && provider.kind !== 'deterministic') {
    await generateAiSummaryForVersion(version.id, provider, runId);
  }

  await patchRun(runId, {
    status: 'succeeded',
    phase: 'succeeded',
    currentStep: `${version.label} ready`,
    error: null,
    finishedAt: new Date(),
  }, 'Generation succeeded.');
  await appendEvent({ runId, type: 'done', message: 'succeeded', payload: { status: 'succeeded', versionId: version.id, versionNumber: version.versionNumber } });
}

export async function continueRunWithInteraction(interaction: AgentInteractionDTO): Promise<void> {
  if (!interaction.runId) throw new Error('Interaction is not attached to a run.');
  const run = await prisma.agentRun.findUnique({ where: { id: interaction.runId } });
  if (!run) throw new Error('Run not found for interaction.');
  if (run.status !== 'awaiting_approval') return;

  const budget = parseBudget(run.budgetJson);
  const resumedBudget: RunBudget = {
    ...budget,
    resumedAnswer: interaction.responseText ?? JSON.stringify(interaction.response ?? ''),
  };
  const claim = await prisma.agentRun.updateMany({
    where: { id: run.id, status: 'awaiting_approval', interactionId: interaction.id },
    data: {
      budgetJson: JSON.stringify(resumedBudget),
      status: 'queued',
      phase: 'planning',
      currentStep: 'Resuming after reviewer answer',
      interactionId: interaction.id,
      cancelRequested: false,
    },
  });
  if (claim.count === 0) return;

  await appendEvent({ runId: run.id, type: 'interaction.answered', agent: 'reviewer', message: interaction.responseText ?? 'Question answered', payload: interaction });
  await executeRun(run.id);
}

export function drainProjectQueue(projectId: string): Promise<void> {
  return withProjectRunLock(projectId, () => drainProjectQueueLocked(projectId));
}

async function drainProjectQueueLocked(projectId: string): Promise<void> {
  const active = await findActiveRun(projectId);
  if (active) return;
  const item = await claimNextQueueItem(projectId);
  if (!item) return;

  let providerOverride: ProviderOverride | undefined;
  try {
    const selection = item.selectionJson ? JSON.parse(item.selectionJson) as SelectionContext : undefined;
    const storedProviderOverride = item.providerOverrideJson
      ? JSON.parse(item.providerOverrideJson) as unknown
      : undefined;
    const storedCredentialReferencePresent = Boolean(
      storedProviderOverride
        && typeof storedProviderOverride === 'object'
        && typeof (storedProviderOverride as Record<string, unknown>).credentialId === 'string',
    );
    providerOverride = resolvePersistedProviderOverride(
      storedProviderOverride,
      `project:${projectId}`,
    );
    const message = await prisma.message.create({
      data: {
        projectId,
        role: 'user',
        content: item.content,
        clientMessageId: item.clientMessageId ?? undefined,
        metadataJson: JSON.stringify({ queueItemId: item.id, selection }),
      },
    });
    await markQueueItemSent(item.id, message.id);
    await startRunForNewMessageLocked({
      projectId,
      messageId: message.id,
      content: item.content,
      mode: 'edit',
      options: {
        selection,
        providerOverride,
        queueItemId: item.id,
        credentialReferencePresent: storedCredentialReferencePresent,
      },
    });
  } catch (error) {
    await failQueueItem(item.id, redactProviderError(error, [providerOverride?.apiKey])).catch(() => undefined);
  }
}
