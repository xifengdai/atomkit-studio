import type { RunDetailDTO } from '@atomkit/shared';
import { prisma } from '../db.js';
import { AppError } from '../app-error.js';
import { runToDTO } from '../serializers.js';
import { findActiveRun } from './run-service.js';

export interface ProgressStatusReport {
  content: string;
  authorAgent: 'system' | 'mike' | 'alex';
  relatedRun: RunDetailDTO | null;
  metadata: Record<string, unknown>;
}

const RUN_STATUS_LABELS: Record<string, string> = {
  queued: '排队中',
  running: '生成中',
  awaiting_approval: '等待确认',
  succeeded: '已完成',
  failed: '失败',
  stopped: '已停止',
};

function orchestrationLabel(mode: string | undefined): string {
  if (mode === 'single-agent') return 'Solo 单 Agent 快速路径';
  if (mode === 'multi-agent-real') return '真实模型多 Agent 协商';
  return '离线确定性多 Agent 协商';
}

export async function buildProgressStatusReport(projectId: string): Promise<ProgressStatusReport> {
  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project) throw AppError.notFound('project_not_found', 'Project not found.');

  const activeRun = await findActiveRun(projectId);
  const latestRun = activeRun ?? await prisma.agentRun.findFirst({
    where: { projectId },
    orderBy: { createdAt: 'desc' },
  });

  const [versionCount, recordCount, messageCount, pendingInteractions, latestVersion] = await Promise.all([
    prisma.appVersion.count({ where: { projectId } }),
    prisma.entityRecord.count({ where: { projectId } }),
    prisma.message.count({ where: { projectId } }),
    prisma.agentInteraction.count({ where: { projectId, status: 'pending' } }),
    project.currentVersionId
      ? prisma.appVersion.findUnique({ where: { id: project.currentVersionId } })
      : prisma.appVersion.findFirst({ where: { projectId }, orderBy: { versionNumber: 'desc' } }),
  ]);
  const agentMessageCount = latestRun
    ? await prisma.agentMessage.count({ where: { runId: latestRun.id } })
    : 0;

  const runStatus = latestRun ? RUN_STATUS_LABELS[latestRun.status] ?? latestRun.status : '尚未启动';
  const lines = [
    '当前进度（只读状态查询；这条消息不会修改 AppSpec 或创建新版本）',
    `• 应用：${project.name}`,
    latestVersion
      ? `• 当前版本：v${latestVersion.versionNumber} · ${latestVersion.title}`
      : '• 当前版本：尚未创建',
    latestRun
      ? `• 最近 Run：${runStatus} · ${latestRun.currentStep ?? '暂无步骤'}（${orchestrationLabel(latestRun.orchestrationMode)}）`
      : '• 最近 Run：尚未启动',
    latestRun
      ? `• Agent 记录：${agentMessageCount} 条 AgentMessage；完整 Steps / Agents / Reviews 可在 Working Process 中查看。`
      : '',
    `• 持久化内容：${versionCount} 个不可变版本、${recordCount} 条业务记录、${messageCount} 条此前主对话消息；本次提问和只读回复会随后追加。`,
    pendingInteractions > 0 ? `• 待处理 Question Card：${pendingInteractions} 个。` : '',
    activeRun
      ? '• 当前仍有 Run 正在执行；完成后主对话会自动刷新出 Run 摘要。'
      : '• 当前没有进行中的 Run；可以继续发送修改需求。',
  ].filter((line): line is string => Boolean(line));

  return {
    content: lines.join('\n'),
    authorAgent: latestRun?.orchestrationMode === 'single-agent' ? 'alex' : 'system',
    relatedRun: latestRun ? runToDTO(latestRun) : null,
    metadata: {
      intent: 'progress-status',
      readOnly: true,
      runId: latestRun?.id ?? null,
      runStatus: latestRun?.status ?? null,
      versionId: latestVersion?.id ?? null,
      versionNumber: latestVersion?.versionNumber ?? null,
      counts: { versions: versionCount, records: recordCount, messages: messageCount, agentMessages: agentMessageCount },
      countBasis: 'before-progress-exchange',
      generatedAt: new Date().toISOString(),
    },
  };
}
