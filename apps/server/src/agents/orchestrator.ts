import {
  generateInitialSpec,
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
import {
  createVersion,
  generateAiSummaryForVersion,
  parseCodeFiles,
  type CreateCodeArtifactInput,
} from '../services/version-service.js';
import {
  buildGeneratedCode,
  type CodeFileMap,
  type SandboxBuildResult,
} from '../services/code-sandbox-service.js';
import {
  verifyAppSpecPreview,
  verifyCodePreview,
  type PreviewVerification,
} from '../services/preview-verification-service.js';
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
import {
  generateEditedAppSpec,
  generateInitialAppSpec,
  type AppSpecGenerationOutcome,
} from './appspec-generator.js';
import {
  detectCodeRequest,
  generateCodeFiles,
  generateEditedCodeFiles,
  type CodeGenerationOutcome,
} from './code-generator.js';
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
  artifactKind?: 'appspec' | 'code';
}): Promise<void> {
  const artifactKind = input.artifactKind ?? 'appspec';
  const suffix = artifactKind === 'code'
    ? ' No generated code files or immutable version were changed for this request.'
    : ' No AppSpec or immutable version was changed for this request.';
  const content = `${input.edit.reply}${suffix}`;
  await recordAgentMessage({
    runId: input.runId,
    fromAgent: input.agent,
    kind: 'decision',
    round: 0,
    topicKey: 'unchanged-edit',
    content,
    payload: { changed: false, versionCreated: false, operations: input.edit.operations, artifactKind },
  });
  await patchRun(input.runId, {
    status: 'succeeded',
    phase: 'succeeded',
    currentStep: artifactKind === 'code' ? 'No generated code change needed' : 'No AppSpec change needed',
    error: null,
    finishedAt: new Date(),
  }, artifactKind === 'code' ? 'No generated code change detected.' : 'No semantic AppSpec change detected.');
  await appendEvent({
    runId: input.runId,
    type: 'done',
    message: 'succeeded-without-version',
    payload: { status: 'succeeded', changed: false, versionCreated: false, artifactKind },
  });
}

async function recordGenerationUsage(
  runId: string,
  usage: { promptTokens?: number; completionTokens?: number; totalTokens?: number } | undefined,
): Promise<void> {
  if (!usage) return;
  await prisma.agentRun.update({
    where: { id: runId },
    data: {
      promptTokens: { increment: usage.promptTokens ?? 0 },
      completionTokens: { increment: usage.completionTokens ?? 0 },
      totalTokens: { increment: usage.totalTokens ?? 0 },
    },
  }).catch(() => undefined);
}

async function recordAppSpecGenerationOutcome(
  runId: string,
  mode: 'initial' | 'edit',
  outcome: AppSpecGenerationOutcome,
): Promise<void> {
  await recordGenerationUsage(runId, outcome.usage);
  if (outcome.source === 'model') {
    await appendEvent({
      runId,
      type: 'spec.generated',
      agent: 'alex',
      message: 'Model generated a validated AppSpec from the requirement.',
      payload: {
        mode,
        source: 'model',
        model: outcome.model,
        changed: outcome.changed,
        name: outcome.spec.name,
        pages: outcome.spec.pages.length,
        blocks: outcome.spec.pages.reduce((total, page) => total + page.blocks.length, 0),
        entities: outcome.spec.entities.length,
      },
    });
  } else if (outcome.fallbackReason) {
    await appendEvent({
      runId,
      type: 'spec.generation.fallback',
      agent: 'system',
      message: 'Model AppSpec generation was unavailable or invalid; using the deterministic AppSpec fallback.',
      payload: { mode, source: 'deterministic', reason: outcome.fallbackReason },
    });
  }
}

async function recordCodeGenerationOutcome(
  runId: string,
  mode: 'initial' | 'edit',
  outcome: CodeGenerationOutcome,
  build: SandboxBuildResult | null,
): Promise<void> {
  await recordGenerationUsage(runId, outcome.usage);
  if (outcome.fallbackReason) {
    await appendEvent({
      runId,
      type: 'code.generation.fallback',
      agent: 'system',
      message: 'Model code generation was unavailable or invalid; using the deterministic code fallback where available.',
      payload: { mode, source: outcome.source, reason: outcome.fallbackReason },
    });
  }
  if (build?.ok && outcome.files) {
    await appendEvent({
      runId,
      type: 'code.generated',
      agent: 'alex',
      message: 'Generated React/HTML code built successfully in the npm sandbox.',
      payload: {
        mode,
        source: outcome.source,
        model: outcome.model,
        buildId: build.buildId,
        fileCount: Object.keys(outcome.files).length,
        files: Object.keys(outcome.files).sort(),
      },
    });
  } else if (build && !build.ok) {
    await appendEvent({
      runId,
      type: 'code.build.failed',
      agent: 'system',
      message: 'Generated code failed to build in the npm sandbox; falling back.',
      payload: {
        mode,
        source: outcome.source,
        model: outcome.model,
        error: (build.error ?? build.log).slice(0, 1200),
      },
    });
  }
}

interface PreparedCodeArtifact {
  kind: 'code';
  files: CodeFileMap;
  build: SandboxBuildResult;
  changedFiles?: string[];
  verification?: PreviewVerification;
}

function platformLimitationNote(prompt: string | undefined): string {
  if (!prompt) return '';
  const asksForNativeOr3d = /(3D|三维|iOS|Android|原生应用|原生\s*App|PWA|service\s*worker|小游戏引擎)/i.test(prompt);
  return asksForNativeOr3d
    ? '说明：当前预览为沙盒内 React Web 实现；原生 iOS/Android 应用、3D 引擎与 PWA 离线能力受预览环境限制未实现。'
    : '';
}

function verificationConclusion(
  verification: PreviewVerification,
  artifactKind: 'appspec' | 'code',
  options?: { changedFiles?: string[]; prompt?: string },
): string {
  if (!verification.ok) return `验证结论：问题尚未解决——${verification.summary}`;
  if (artifactKind === 'code') {
    const changed = options?.changedFiles && options.changedFiles.length > 0
      ? `更新文件：${options.changedFiles.join('、')}。`
      : '';
    const limitation = platformLimitationNote(options?.prompt);
    return `验证结论：本次需求已处理并通过服务端预览检查（npm 沙箱构建成功、产物自包含、未使用 sandbox 不兼容 API）。${changed}${limitation}已保存为新版本，请刷新预览确认交互效果。`;
  }
  return '验证结论：本次修改已通过服务端预览检查（AppSpec schema、语义与链接校验通过）。已保存为新版本，请在预览中确认。';
}

async function appendPreviewVerification(
  runId: string,
  mode: 'initial' | 'edit',
  artifactKind: 'appspec' | 'code',
  verification: PreviewVerification,
  options?: { changedFiles?: string[]; prompt?: string },
): Promise<string> {
  const conclusion = verificationConclusion(verification, artifactKind, options);
  await appendEvent({
    runId,
    type: verification.ok ? 'preview.verified' : 'preview.failed',
    agent: 'validator',
    message: conclusion,
    payload: {
      mode,
      artifactKind,
      ok: verification.ok,
      checks: verification.checks,
      issues: verification.issues,
      ...(options?.changedFiles ? { changedFiles: options.changedFiles } : {}),
    },
  });
  return conclusion;
}

function toCreateCodeArtifact(artifact: PreparedCodeArtifact | undefined): CreateCodeArtifactInput | undefined {
  if (!artifact) return undefined;
  return {
    kind: 'code',
    files: artifact.files,
    buildStatus: artifact.build.buildStatus,
    buildLog: artifact.build.log,
    buildId: artifact.build.buildId,
  };
}

interface PreparedRunCandidate {
  candidate: AppSpec;
  intent: string;
  operations: unknown[];
  source: VersionSource;
  specSource: 'model' | 'deterministic';
  specModel: string | null;
  artifact?: PreparedCodeArtifact;
}

interface UnchangedEditResult extends EditResult {
  artifactKind?: 'appspec' | 'code';
}

async function tryInitialCodeArtifact(input: {
  runId: string;
  prompt: string;
  appName?: string;
  provider: ResolvedProvider;
  remoteReady: boolean;
}): Promise<{
  outcome: CodeGenerationOutcome & { files: CodeFileMap };
  build: SandboxBuildResult & { ok: true };
  verification: PreviewVerification;
} | null> {
  const outcome = await generateCodeFiles({
    prompt: input.prompt,
    ...(input.appName ? { appName: input.appName } : {}),
    provider: input.provider,
    remoteReady: input.remoteReady,
  });
  if (!outcome.files) {
    await recordCodeGenerationOutcome(input.runId, 'initial', outcome, null);
    return null;
  }
  const build = await buildGeneratedCode({ files: outcome.files });
  if (!build.ok) {
    await recordCodeGenerationOutcome(input.runId, 'initial', outcome, build);
    return null;
  }
  const verification = await verifyCodePreview(outcome.files, build);
  if (!verification.ok) {
    await recordGenerationUsage(input.runId, outcome.usage);
    await appendPreviewVerification(input.runId, 'initial', 'code', verification);
    return null;
  }
  await recordCodeGenerationOutcome(input.runId, 'initial', outcome, build);
  return {
    outcome: outcome as CodeGenerationOutcome & { files: CodeFileMap },
    build: build as SandboxBuildResult & { ok: true },
    verification,
  };
}

async function prepareRunCandidate(input: {
  runId: string;
  project: { id: string; name: string; workingSpecJson: string; currentVersionId: string | null };
  prompt: string;
  budget: RunBudget;
  provider: ResolvedProvider;
  brain: NegotiationBrain;
}): Promise<{ unchanged: UnchangedEditResult } | ({ unchanged?: undefined } & PreparedRunCandidate)> {
  const currentSpec = JSON.parse(input.project.workingSpecJson) as AppSpec;
  const remoteReady = input.brain.orchestrationMode === 'multi-agent-real';
  const instruction = input.budget.resumedAnswer
    ? `${input.prompt}\n\nReviewer guidance: ${input.budget.resumedAnswer}`
    : input.prompt;

  if (input.budget.mode === 'edit') {
    if (input.project.currentVersionId) {
      const currentVersion = await prisma.appVersion.findUnique({ where: { id: input.project.currentVersionId } });
      if (currentVersion?.artifactKind === 'code' && currentVersion.codeBuildStatus === 'built') {
        const currentFiles = parseCodeFiles(currentVersion.codeFilesJson);
        const outcome = await generateEditedCodeFiles({
          instruction,
          currentFiles,
          appName: input.project.name,
          provider: input.provider,
          remoteReady,
        });
        await recordGenerationUsage(input.runId, outcome.usage);
        if (outcome.fallbackReason) {
          await appendEvent({
            runId: input.runId,
            type: 'code.generation.fallback',
            agent: 'system',
            message: 'Model code edit failed; the current code artifact was kept.',
            payload: { mode: 'edit', source: outcome.source, reason: outcome.fallbackReason },
          });
        }
        if (!outcome.changed || !outcome.files) {
          const reply = outcome.fallbackReason
            ? `${outcome.reply}\n验证结论：问题尚未解决——${outcome.fallbackReason}`
            : outcome.reply;
          return {
            unchanged: {
              spec: currentSpec,
              changed: false,
              intent: input.prompt,
              reply,
              operations: [],
              artifactKind: 'code',
            },
          };
        }
        const build = await buildGeneratedCode({ files: outcome.files });
        if (!build.ok) {
          await appendEvent({
            runId: input.runId,
            type: 'code.build.failed',
            agent: 'system',
            message: 'Updated generated code failed to build; the current version was kept.',
            payload: { mode: 'edit', source: outcome.source, error: (build.error ?? build.log).slice(0, 1200) },
          });
          const conclusion = await appendPreviewVerification(input.runId, 'edit', 'code', {
            ok: false,
            checks: [{ id: 'build', status: 'fail', message: build.error ?? build.log }],
            issues: [build.error ?? 'npm sandbox build failed'],
            summary: '预览检查未通过：npm 沙箱构建失败。',
          });
          return {
            unchanged: {
              spec: currentSpec,
              changed: false,
              intent: input.prompt,
              reply: `模型更新了源码但 npm 沙箱构建失败，当前版本保持不变。\n${conclusion}`,
              operations: [],
              artifactKind: 'code',
            },
          };
        }
        const verification = await verifyCodePreview(outcome.files, build);
        if (!verification.ok) {
          const conclusion = await appendPreviewVerification(input.runId, 'edit', 'code', verification);
          return {
            unchanged: {
              spec: currentSpec,
              changed: false,
              intent: input.prompt,
              reply: `模型更新了源码，但服务端预览检查未通过，当前版本保持不变。\n${conclusion}`,
              operations: [],
              artifactKind: 'code',
            },
          };
        }
        await appendEvent({
          runId: input.runId,
          type: 'code.generated',
          agent: 'alex',
          message: 'Updated React/HTML code built successfully in the npm sandbox.',
          payload: {
            mode: 'edit',
            source: outcome.source,
            model: outcome.model,
            buildId: build.buildId,
            fileCount: Object.keys(outcome.files).length,
            files: Object.keys(outcome.files).sort(),
            ...(outcome.changedFiles ? { changedFiles: outcome.changedFiles } : {}),
          },
        });
        return {
          candidate: ensureValidCodeArtifactSpec(currentSpec, instruction),
          intent: input.prompt,
          operations: [{ type: 'code-build', detail: `Rebuilt ${Object.keys(outcome.files).length} generated source file(s) in the npm sandbox.` }],
          source: 'chat',
          specSource: outcome.source,
          specModel: outcome.model,
          artifact: {
            kind: 'code',
            files: outcome.files,
            build,
            verification,
            changedFiles: outcome.changedFiles ?? Object.keys(outcome.files).sort(),
          },
        };
      }
    }

    // An existing AppSpec project can be promoted to a generated React/HTML
    // code artifact when the new requirement explicitly asks for React/HTML
    // code or a game that the AppSpec block catalog cannot express (for
    // example Sudoku). The new version replaces the AppSpec artifact while
    // older versions remain restorable.
    if (detectCodeRequest(input.prompt)) {
      const outcome = await generateCodeFiles({
        prompt: instruction,
        appName: input.project.name,
        provider: input.provider,
        remoteReady,
      });
      if (outcome.files) {
        const build = await buildGeneratedCode({ files: outcome.files });
        if (!build.ok) {
          await recordCodeGenerationOutcome(input.runId, 'edit', outcome, build);
        } else {
          const verification = await verifyCodePreview(outcome.files, build);
          if (!verification.ok) {
            await recordGenerationUsage(input.runId, outcome.usage);
            const conclusion = await appendPreviewVerification(input.runId, 'edit', 'code', verification);
            return {
              unchanged: {
                spec: currentSpec,
                changed: false,
                intent: input.prompt,
                reply: `生成的代码未通过服务端预览检查，当前版本保持不变。\n${conclusion}`,
                operations: [],
                artifactKind: 'appspec',
              },
            };
          }
          await recordCodeGenerationOutcome(input.runId, 'edit', outcome, build);
          const appName = outcome.appName?.trim();
          const baseCandidate: AppSpec = appName
            ? { ...currentSpec, name: appName, navigation: { ...currentSpec.navigation, brand: appName } }
            : currentSpec;
          return {
            candidate: ensureValidCodeArtifactSpec(baseCandidate, instruction),
            intent: input.prompt,
            operations: [{
              type: 'code-build',
              detail: `Built ${Object.keys(outcome.files).length} generated source file(s) in the npm sandbox.`,
            }],
            source: 'chat',
            specSource: outcome.source,
            specModel: outcome.model,
            artifact: {
              kind: 'code',
              files: outcome.files,
              build,
              verification,
              changedFiles: outcome.changedFiles ?? Object.keys(outcome.files).sort(),
            },
          };
        }
      } else {
        await recordCodeGenerationOutcome(input.runId, 'edit', outcome, null);
      }
    }

    const outcome = await generateEditedAppSpec({
      currentSpec,
      instruction,
      selection: input.budget.selection,
      provider: input.provider,
      remoteReady,
    });
    await recordAppSpecGenerationOutcome(input.runId, 'edit', outcome);
    if (!outcome.changed) {
      return {
        unchanged: {
          spec: outcome.spec,
          changed: false,
          intent: input.prompt,
          reply: outcome.reply,
          operations: outcome.operations as EditResult['operations'],
          artifactKind: 'appspec',
        },
      };
    }
    const source: VersionSource = outcome.source === 'model'
      ? 'chat'
      : outcome.operations.some((op) => {
          const type = (op as { type?: string }).type;
          return type === 'theme' || type === 'selection-patch';
        })
        ? 'theme'
        : 'chat';
    return {
      candidate: outcome.spec,
      intent: input.prompt,
      operations: outcome.operations,
      source,
      specSource: outcome.source,
      specModel: outcome.model,
    };
  }

  if (detectCodeRequest(input.prompt)) {
    const codeResult = await tryInitialCodeArtifact({
      runId: input.runId,
      prompt: instruction,
      appName: input.project.name,
      provider: input.provider,
      remoteReady,
    });
    if (codeResult) {
      const appName = codeResult.outcome.appName?.trim();
      const baseCandidate: AppSpec = appName
        ? { ...currentSpec, name: appName, navigation: { ...currentSpec.navigation, brand: appName } }
        : currentSpec;
      return {
        candidate: ensureValidCodeArtifactSpec(baseCandidate, instruction),
        intent: input.prompt,
        operations: [{
          type: 'code-build',
          detail: `Built ${Object.keys(codeResult.outcome.files).length} generated source file(s) in the npm sandbox.`,
        }],
        source: 'initial',
        specSource: codeResult.outcome.source,
        specModel: codeResult.outcome.model,
        artifact: {
          kind: 'code',
          files: codeResult.outcome.files,
          build: codeResult.build,
          verification: codeResult.verification,
          changedFiles: codeResult.outcome.changedFiles ?? Object.keys(codeResult.outcome.files).sort(),
        },
      };
    }
  }

  const outcome = await generateInitialAppSpec({
    prompt: instruction,
    baseSpec: currentSpec,
    provider: input.provider,
    remoteReady,
  });
  await recordAppSpecGenerationOutcome(input.runId, 'initial', outcome);
  return {
    candidate: outcome.spec,
    intent: input.prompt,
    operations: outcome.operations,
    source: 'initial',
    specSource: outcome.source,
    specModel: outcome.model,
  };
}

/**
 * Code artifacts carry an AppSpec baseline for navigation/publish metadata.
 * Older AppSpec rows can contain links that the stricter validator now rejects;
 * replace an invalid baseline with a clean deterministic spec so the generated
 * code artifact can still be versioned and published.
 */
function ensureValidCodeArtifactSpec(candidate: AppSpec, prompt: string): AppSpec {
  if (validateAppSpec(candidate).valid) return candidate;
  const { spec } = generateInitialSpec({ prompt, name: candidate.name });
  return spec;
}

async function removeOrphanSeedRecords(projectId: string, spec: AppSpec): Promise<void> {
  const keep = spec.entities.map((entity) => entity.name);
  await prisma.entityRecord.deleteMany({
    where: { projectId, entityName: { notIn: keep } },
  }).catch(() => undefined);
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
  const prepared = await prepareRunCandidate({ runId, project, prompt, budget, provider, brain });
  if (prepared.unchanged) {
    await completeUnchangedEditRun({
      runId,
      agent: 'alex',
      edit: prepared.unchanged,
      artifactKind: prepared.unchanged.artifactKind ?? 'appspec',
    });
    return;
  }
  const candidate = prepared.candidate;
  let intent = prepared.intent;
  const operations = prepared.operations;
  const source = prepared.source;

  if (budget.resumedAnswer) intent = `${intent}\nReviewer guidance: ${budget.resumedAnswer}`;

  await patchRun(runId, {
    phase: 'generating',
    currentStep: prepared.artifact
      ? 'Alex built the generated React/HTML code in the npm sandbox and is preparing validation'
      : prepared.specSource === 'model'
        ? 'Alex is applying the model-generated AppSpec and preparing validation'
        : 'Alex is applying the request and preparing validation',
  }, 'Single-agent fast path started.');

  const summary = await brain.text({
    role: 'alex',
    stage: 'single-agent-build',
    instruction: prepared.artifact
      ? 'Act as Alex in the Solo/Single-Agent fast path. Summarize the concrete generated React/HTML code changes using ONLY the provided code artifact facts (changedFiles, build, verification). Do NOT mention AppSpec pages/entities. Do not claim features beyond the changed code and verification; note platform limitations when the requirement asks for native/3D capabilities.'
      : 'Act as Alex in the Solo/Single-Agent fast path. Explain the concrete AppSpec change, impacted pages/entities, and that the deterministic Validator and immutable version boundary remain mandatory. Do not claim arbitrary generated code was executed outside the npm build sandbox.',
    prompt,
    context: prepared.artifact
      ? {
          mode: budget.mode,
          intent,
          specSource: prepared.specSource,
          artifactKind: 'code',
          operations,
          codeFiles: Object.keys(prepared.artifact.files).sort(),
          changedFiles: prepared.artifact.changedFiles ?? [],
          codeBuildId: prepared.artifact.build.buildId,
          previewVerified: prepared.artifact.verification?.ok ?? false,
          verificationSummary: prepared.artifact.verification?.summary,
        }
      : {
          mode: budget.mode,
          intent,
          operations,
          specSource: prepared.specSource,
          artifactKind: 'appspec',
          pageCount: candidate.pages.length,
          entityCount: candidate.entities.length,
        },
    fallback: prepared.artifact
      ? `Updated the generated React/HTML code (${(prepared.artifact.changedFiles ?? []).join(', ') || 'no file changed'}) and rebuilt it in the npm sandbox. ${prepared.artifact.verification?.summary ?? ''}`.trim()
      : budget.mode === 'initial'
        ? (prepared.specSource === 'model'
          ? 'Applied the model-generated AppSpec from the requirement and prepared it for deterministic semantic validation, versioning and publish boundaries.'
          : 'Applied the prompt to a validated starter AppSpec and prepared the runtime, records, version and publish boundaries for review.')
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
      specSource: prepared.specSource,
      specModel: prepared.specModel,
      artifactKind: prepared.artifact ? 'code' : 'appspec',
      ...(prepared.artifact ? { codeBuildId: prepared.artifact.build.buildId, codeFiles: Object.keys(prepared.artifact.files), changedFiles: prepared.artifact.changedFiles ?? [] } : {}),
      modelBrain: brain.orchestrationMode === 'multi-agent-real',
    },
  });
  await delay(env.agentTurnDelayMs);
  if (await isStopRequested(runId)) return finishStopped(runId);

  if (prepared.artifact) {
    await recordAgentMessage({
      runId,
      fromAgent: 'validator',
      kind: 'tool_result',
      round: 0,
      topicKey: 'single-agent-build',
      content: `Generated code build passed in the npm sandbox (${Object.keys(prepared.artifact.files).length} source files, build ${prepared.artifact.build.buildId}).`,
      payload: {
        tool: 'build_generated_code',
        ok: true,
        buildId: prepared.artifact.build.buildId,
        files: Object.keys(prepared.artifact.files).sort(),
        singleAgent: true,
      },
    });
  }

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

  const artifactKind = prepared.artifact ? 'code' : 'appspec';
  const previewVerification = prepared.artifact?.verification ?? verifyAppSpecPreview(candidate);
  const verificationSummary = await appendPreviewVerification(runId, budget.mode, artifactKind, previewVerification, {
    prompt,
    ...(prepared.artifact?.changedFiles ? { changedFiles: prepared.artifact.changedFiles } : {}),
  });
  await recordAgentMessage({
    runId,
    fromAgent: 'alex',
    kind: 'decision',
    round: 0,
    topicKey: 'single-agent-build',
    content: `${prepared.artifact
      ? 'Single-agent candidate and generated code build passed validation. Creating an immutable version and refreshing the working canvas.'
      : 'Single-agent candidate passed validation. Creating an immutable version and refreshing the working canvas.'}\n${verificationSummary}`,
    payload: {
      decision: 'accept_validated_candidate',
      singleAgent: true,
      artifactKind,
      ...(prepared.artifact ? { codeBuildId: prepared.artifact.build.buildId } : {}),
      previewVerification: { ok: previewVerification.ok, summary: verificationSummary },
    },
  });
  await appendEvent({ runId, type: 'consensus.reached', agent: 'alex', message: 'Single-agent run produced a validated artifact.', payload: { singleAgent: true, artifactKind, previewVerified: previewVerification.ok } });

  const codeArtifact = toCreateCodeArtifact(prepared.artifact);
  const version = await createVersion({
    projectId,
    spec: candidate,
    source,
    intent,
    parentVersionId: project.currentVersionId,
    runId,
    creatorDisplayName: 'Alex · Engineer',
    ...(codeArtifact ? { artifact: codeArtifact } : {}),
  });

  await prisma.project.update({
    where: { id: projectId },
    data: { name: candidate.name, workingSpecJson: JSON.stringify(candidate) },
  });
  if (budget.mode === 'initial' && prepared.specSource === 'model' && !prepared.artifact) {
    await removeOrphanSeedRecords(projectId, candidate);
  }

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
  const prepared = await prepareRunCandidate({ runId, project, prompt, budget, provider, brain });
  if (prepared.unchanged) {
    await completeUnchangedEditRun({
      runId,
      agent: 'mike',
      edit: prepared.unchanged,
      artifactKind: prepared.unchanged.artifactKind ?? 'appspec',
    });
    return;
  }
  const candidate = prepared.candidate;
  let intent = prepared.intent;
  const operations = prepared.operations;
  const source = prepared.source;

  if (budget.resumedAnswer) intent = `${intent}\nReviewer guidance: ${budget.resumedAnswer}`;

  await appendEvent({ runId, type: 'negotiation.round.started', agent: 'mike', message: 'Round 0: product scope proposal', payload: { round: 0, topicKey: 'product-scope' } });

  const emmaRationale = await brain.text({
    role: 'emma',
    stage: 'product-scope-proposal',
    instruction: 'Act as Emma, product/UX lead. Propose a crisp scope and reviewer journey, identify the key screens and data needs, and explain why this is testable in a no-registration demo. Do not claim implementation has finished.',
    prompt,
    context: prepared.artifact
      ? {
          mode: budget.mode,
          intent,
          reviewerGuidance: budget.resumedAnswer ?? null,
          artifactKind: 'code',
          codeFiles: Object.keys(prepared.artifact.files).sort(),
          changedFiles: prepared.artifact.changedFiles ?? [],
          codeBuildId: prepared.artifact.build.buildId,
          verificationSummary: prepared.artifact.verification?.summary,
        }
      : {
          mode: budget.mode,
          intent,
          reviewerGuidance: budget.resumedAnswer ?? null,
          artifactKind: 'appspec',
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
      specSource: prepared.specSource,
      specModel: prepared.specModel,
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
      specSource: prepared.specSource,
      artifactKind: prepared.artifact ? 'code' : 'appspec',
      ...(prepared.artifact ? { codeFiles: Object.keys(prepared.artifact.files), codeBuildId: prepared.artifact.build.buildId } : {}),
      pages: candidate.pages.map((page) => ({ id: page.id, title: page.title, blocks: page.blocks.map((block) => block.type) })),
      entities: candidate.entities.map((entity) => ({ name: entity.name, fields: entity.fields.map((field) => field.name) })),
    },
    fallback: prepared.artifact
      ? 'Built the requirement as React/HTML source files in the npm sandbox, then checked the generated artifact and AppSpec metadata with the deterministic validators.'
      : budget.mode === 'initial'
        ? (prepared.specSource === 'model'
          ? 'Model generated the AppSpec candidate from the requirement, then checked it against the shared Zod and semantic validators.'
          : 'Generated from prompt analysis and a battle-tested domain template, then checked against the shared Zod and semantic validators.')
        : 'Applied immutable semantic edits and produced a complete next AppSpec candidate for validation and diffing.',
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
    payload: {
      spec: candidate,
      operations,
      specSource: prepared.specSource,
      specModel: prepared.specModel,
      artifactKind: prepared.artifact ? 'code' : 'appspec',
      ...(prepared.artifact
        ? { codeFiles: Object.keys(prepared.artifact.files).sort(), codeBuildId: prepared.artifact.build.buildId }
        : {}),
    },
    confidence: prepared.artifact ? 0.86 : 0.9,
  });

  if (prepared.artifact) {
    await recordAgentMessage({
      runId,
      fromAgent: 'validator',
      kind: 'tool_result',
      round: 1,
      topicKey: 'appspec-candidate',
      proposalId: alexProposal.id,
      content: `Generated code build passed in the npm sandbox (${Object.keys(prepared.artifact.files).length} source files, build ${prepared.artifact.build.buildId}).`,
      payload: {
        tool: 'build_generated_code',
        ok: true,
        buildId: prepared.artifact.build.buildId,
        files: Object.keys(prepared.artifact.files).sort(),
      },
    });
  }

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

  const artifactKind = prepared.artifact ? 'code' : 'appspec';
  const previewVerification = prepared.artifact?.verification ?? verifyAppSpecPreview(candidate);
  const verificationSummary = await appendPreviewVerification(runId, budget.mode, artifactKind, previewVerification, {
    prompt,
    ...(prepared.artifact?.changedFiles ? { changedFiles: prepared.artifact.changedFiles } : {}),
  });

  const approvalContent = await brain.text({
    role: 'bob',
    stage: 'validated-approval',
    instruction: 'Act as Bob after the Validator tool passed. Give a concise approval that references the satisfied architecture constraints and notes the remaining demo/security boundaries. Do not invent test results that were not provided.',
    prompt,
    context: {
      validation,
      proposalId: alexProposal.id,
      artifactKind,
      previewVerification: { ok: previewVerification.ok, summary: previewVerification.summary, checks: previewVerification.checks },
    },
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
    context: {
      versionSource: source,
      validationWarnings: validation.warnings.length,
      proposalId: alexProposal.id,
      previewVerification: { ok: previewVerification.ok, summary: previewVerification.summary },
    },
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
    content: `${decisionContent}\n${verificationSummary}`,
    payload: {
      decision: 'accept_candidate',
      proposalId: alexProposal.id,
      artifactKind,
      ...(prepared.artifact ? { codeBuildId: prepared.artifact.build.buildId } : {}),
      previewVerification: { ok: previewVerification.ok, summary: verificationSummary },
      modelBrain: brain.orchestrationMode === 'multi-agent-real',
    },
  });
  await appendEvent({ runId, type: 'consensus.reached', agent: 'mike', message: 'The bounded agent team reached consensus.', payload: { round: 1, proposalId: alexProposal.id, artifactKind, previewVerified: previewVerification.ok } });
  await appendEvent({ runId, type: 'negotiation.round.completed', agent: 'mike', message: 'Negotiation completed with accepted AppSpec.', payload: { round: 1, status: 'consensus', blockingOpen: false } });

  const codeArtifact = toCreateCodeArtifact(prepared.artifact);
  const version = await createVersion({
    projectId,
    spec: candidate,
    source,
    intent,
    parentVersionId: project.currentVersionId,
    runId,
    creatorDisplayName: 'Alex · Engineer',
    ...(codeArtifact ? { artifact: codeArtifact } : {}),
  });

  await prisma.project.update({
    where: { id: projectId },
    data: { name: candidate.name, workingSpecJson: JSON.stringify(candidate) },
  });
  if (budget.mode === 'initial' && prepared.specSource === 'model' && !prepared.artifact) {
    await removeOrphanSeedRecords(projectId, candidate);
  }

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
