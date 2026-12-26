import type { AgentRun } from '@prisma/client';
import { prisma } from '../db.js';
import { messageToDTO, type MessageDTO } from '../serializers.js';
import { redactFilesystemPaths } from './error-redaction.js';

interface VersionEventPayload {
  versionId?: string;
  versionNumber?: number;
  label?: string;
}

type TranscriptMessage = MessageDTO;

function parsePayload(raw: string | null): VersionEventPayload {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? parsed as VersionEventPayload : {};
  } catch {
    return {};
  }
}

function runAuthor(run: AgentRun): 'mike' | 'alex' {
  return run.orchestrationMode === 'single-agent' ? 'alex' : 'mike';
}

function runStatusLabel(run: AgentRun): string {
  const labels: Record<string, string> = {
    queued: '排队中',
    running: '正在执行',
    awaiting_approval: '等待你的确认',
    succeeded: '已完成',
    failed: '未完成',
    stopped: '已停止',
  };
  return labels[run.status] ?? run.status;
}

function safeRunError(run: AgentRun): string {
  return redactFilesystemPaths(run.error ?? run.currentStep ?? '未知错误').slice(0, 500);
}

function buildRunSummary(run: AgentRun, agentMessageCount: number, version: VersionEventPayload | undefined): string {
  const processHint = `本次运行已持久化 ${agentMessageCount} 条 Agent 消息；点击“查看该 Run 的 Agent 过程”可切换到对应运行的步骤、Agent 消息与评审记录标签页。`;
  if (run.status === 'succeeded') {
    if (version?.versionNumber) {
      return `Agent 团队已完成本次处理，并保存不可变版本 v${version.versionNumber}。\n${processHint}`;
    }
    if (run.currentStep && /v\d+\s+ready/i.test(run.currentStep)) {
      return `Agent 团队已完成本次处理：${run.currentStep}。\n${processHint}`;
    }
    return `本次对话已处理完成，未检测到需要写入 AppSpec 的语义修改，因此没有创建新版本。\n${processHint}`;
  }
  if (run.status === 'failed') {
    return `这次 Agent Run 未成功完成：${safeRunError(run)}。\n此前保存的版本和业务数据仍然保留；你可以调整描述后重新发送。`;
  }
  if (run.status === 'stopped') {
    return `这次 Agent Run 已在安全边界停止。\n已有版本和业务数据保持不变；可重新发送消息继续。`;
  }
  if (run.status === 'awaiting_approval') {
    return `Agent 团队正在等待你完成 Question Card 选择；提交答案后会继续该 Run。`;
  }
  return `Agent 团队${runStatusLabel(run)}：${run.currentStep ?? '正在协调 Agent 流程'}。\n工作过程面板会实时显示步骤、Agent 消息与评审记录；完成后这里会保留本次运行摘要。`;
}

function runToTranscriptMessage(
  run: AgentRun,
  agentMessageCount: number,
  version: VersionEventPayload | undefined,
): TranscriptMessage {
  const author = runAuthor(run);
  return {
    id: `run-summary:${run.id}`,
    projectId: run.projectId,
    role: 'assistant',
    authorAgent: author,
    agentRole: author,
    clientMessageId: null,
    kind: 'run-summary',
    content: buildRunSummary(run, agentMessageCount, version),
    metadata: {
      kind: 'run-summary',
      runId: run.id,
      status: run.status,
      orchestrationMode: run.orchestrationMode,
      generatorMode: run.generatorMode,
      agentMessageCount,
      version: version ?? null,
      processAvailable: true,
    },
    feedback: null,
    createdAt: (run.finishedAt ?? run.startedAt ?? run.createdAt).toISOString(),
  };
}

function compareTranscriptMessages(left: TranscriptMessage, right: TranscriptMessage): number {
  const timeDifference = Date.parse(left.createdAt) - Date.parse(right.createdAt);
  if (timeDifference !== 0) return timeDifference;

  const leftIsRunSummary = left.id.startsWith('run-summary:');
  const rightIsRunSummary = right.id.startsWith('run-summary:');
  if (leftIsRunSummary !== rightIsRunSummary) return leftIsRunSummary ? 1 : -1;
  return left.id.localeCompare(right.id);
}

export async function listProjectTranscript(projectId: string): Promise<TranscriptMessage[]> {
  const [messageRowsDesc, runRowsDesc, agentCounts] = await Promise.all([
    prisma.message.findMany({ where: { projectId }, orderBy: { createdAt: 'desc' }, take: 200 }),
    prisma.agentRun.findMany({ where: { projectId }, orderBy: { createdAt: 'desc' }, take: 100 }),
    prisma.agentMessage.groupBy({ by: ['runId'], where: { run: { projectId } }, _count: { _all: true } }),
  ]);

  const messageRows = [...messageRowsDesc].reverse();
  const runs = [...runRowsDesc].reverse();
  const runIds = runs.map((run) => run.id);
  const versionEvents = runIds.length > 0
    ? await prisma.agentEvent.findMany({
      where: { runId: { in: runIds }, type: 'version.created' },
      orderBy: { sequence: 'desc' },
      take: 500,
    })
    : [];

  const countsByRun = new Map(agentCounts.map((row) => [row.runId, row._count._all]));
  const versionByRun = new Map<string, VersionEventPayload>();
  for (const event of versionEvents) {
    if (!versionByRun.has(event.runId)) versionByRun.set(event.runId, parsePayload(event.payloadJson));
  }

  const rawMessages = messageRows.map(messageToDTO);
  const runSummaries = runs.map((run) => runToTranscriptMessage(
    run,
    countsByRun.get(run.id) ?? 0,
    versionByRun.get(run.id),
  ));

  return [...rawMessages, ...runSummaries].sort(compareTranscriptMessages);
}
