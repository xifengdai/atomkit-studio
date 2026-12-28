import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Bot,
  Wrench,
  FileCheck2,
  Users,
  Gavel,
  MessageSquareText,
  CircleCheck,
  Loader2,
  Ban,
} from 'lucide-react';
import { useAgentMessages, useCritiques, useProposals } from '../lib/queries';
import { isActiveRunStatus, isTerminalRunStatus } from '../lib/run-status';
import { cn, formatDateTime, formatDuration } from '../lib/format';
import type { AgentEvent, Run } from '../lib/types';
import {
  runEffectiveLabel,
  runHasConfiguredRemoteProvider,
  runIsSingleAgent,
  runUsesLocalAgents,
} from '../lib/provider';
import { Badge, StatusDot } from '../components/ui';
import { useT } from '../i18n';
import {
  localizeEventText,
  orchestrationModeLabel,
  proposalStatusLabel,
  reviewVerdictLabel,
  runStatusLabel,
  PROCESS_ROLE_LABELS,
} from './event-labels';

interface WorkingProcessProps {
  run?: Run | null;
  events: AgentEvent[];
  /** Bumped when a chat card's "view Agent process" link is clicked. */
  focusSignal?: number;
}

function roleLabel(role: string | null | undefined): string {
  if (!role) return '';
  return PROCESS_ROLE_LABELS[role] ?? role;
}

function eventIcon(type: string) {
  if (type.includes('tool')) return Wrench;
  if (type.includes('valid') || type.includes('consensus') || type.includes('version')) return FileCheck2;
  if (type.includes('proposal')) return Gavel;
  if (type.includes('agent.turn')) return Bot;
  return MessageSquareText;
}

function statusTone(status?: string): 'neutral' | 'success' | 'warning' | 'danger' | 'primary' {
  if (status === 'succeeded') return 'success';
  if (status === 'failed' || status === 'stopped') return 'danger';
  if (status === 'awaiting_approval') return 'warning';
  return 'primary';
}

export function WorkingProcess({ run, events, focusSignal = 0 }: WorkingProcessProps) {
  const t = useT();
  // Entering a project (or switching runs) keeps the process panel collapsed;
  // chat process links or the header toggle can expand it on demand.
  const [collapsed, setCollapsed] = useState(true);

  useEffect(() => {
    if (focusSignal > 0) setCollapsed(false);
  }, [focusSignal]);
  const [tab, setTab] = useState<'activity' | 'messages' | 'reviews'>('activity');
  const runId = run?.id;
  const runIsLive = isActiveRunStatus(run?.status);
  const runIsTerminal = isTerminalRunStatus(run?.status);
  const messagesQuery = useAgentMessages(runId, Boolean(runId), runIsLive ? 3_000 : false);
  const proposalsQuery = useProposals(runId, Boolean(runId), runIsLive ? 4_000 : false);
  const critiquesQuery = useCritiques(runId, Boolean(runId), runIsLive ? 4_000 : false);
  const previousStatusRef = useRef(run?.status);

  useEffect(() => {
    const previousStatus = previousStatusRef.current;
    previousStatusRef.current = run?.status;
    const enteredTerminal = runIsTerminal && !isTerminalRunStatus(previousStatus);
    if (!runId || !enteredTerminal) return;
    void messagesQuery.refetch();
    void proposalsQuery.refetch();
    void critiquesQuery.refetch();
    // Refetch only on the active-to-terminal transition, not on initial terminal mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId, run?.status, runIsTerminal]);

  const meaningfulEvents = useMemo(() => events
    .filter((event) => !event.type.startsWith('run.snapshot') && event.type !== 'heartbeat')
    .slice(-30), [events]);
  const agentMessages = messagesQuery.data ?? [];
  const proposals = proposalsQuery.data ?? [];
  const critiques = critiquesQuery.data ?? [];
  const active = run?.status === 'running' || run?.status === 'queued';
  const durationLive = runIsLive;
  const durationEnd = durationLive ? undefined : run?.finishedAt ?? run?.createdAt;
  const singleAgent = runIsSingleAgent(run);
  const effectiveLocal = runUsesLocalAgents(run);
  const configuredRemoteProvider = runHasConfiguredRemoteProvider(run);
  const engineLabel = runEffectiveLabel(run);
  const engineDetail = singleAgent
    ? (configuredRemoteProvider
      ? t('{model} · Alex + 校验器快速路径', { model: run?.model ?? t('远程模型') })
      : t('Alex + 校验器确定性快速路径 · 不调用远程模型'))
    : effectiveLocal
      ? t('持久化协商协议 · 不调用远程模型')
      : (run?.model ?? run?.generatorMode ?? t('模型 Agent'));

  if (!run && meaningfulEvents.length === 0 && agentMessages.length === 0) return null;

  return (
    <section className={cn('working-process', collapsed && 'collapsed')}>
      <header className="process-header">
        <button type="button" onClick={() => setCollapsed((value) => !value)} aria-expanded={!collapsed}>
          {active ? <Loader2 size={16} className="spinner" /> : run?.status === 'succeeded' ? <CircleCheck size={16} /> : run?.status === 'stopped' ? <Ban size={16} /> : <Users size={16} />}
          <strong>{t('工作过程')}</strong>
          {run && <Badge tone={statusTone(run.status)}>{t(runStatusLabel(run.status))}</Badge>}
          {run?.orchestrationMode && <span className="process-mode">{t(orchestrationModeLabel(run.orchestrationMode))}</span>}
          <ChevronDown size={15} className={collapsed ? 'rotate' : ''} />
        </button>
        {run && <span className="process-duration" title={formatDateTime(run.createdAt)}>{formatDuration(run.createdAt, durationEnd)}</span>}
      </header>

      {!collapsed && (
        <div className="process-body">
          {run && (
            <div className="process-summary">
              <StatusDot tone={statusTone(run.status)} pulse={active} />
              <div>
                <strong>{run.currentStep ? localizeEventText(run.currentStep) : (active ? t('Agent 团队正在协商…') : t('Run {status}', { status: t(runStatusLabel(run.status)) }))}</strong>
                <p>{engineLabel} · {engineDetail}{run.totalTokens ? ` · ${run.totalTokens} tokens` : ''}</p>
                {effectiveLocal && configuredRemoteProvider && (
                  <p className="process-engine-note">
                    {t('已配置 Provider {provider} / {model} 仅记录用于审计；本次 Run 实际使用离线规则 Agent，未调用远程模型。', { provider: run.provider ?? t('服务商'), model: run.model ?? t('默认模型') })}
                  </p>
                )}
                {(run.errorMessage ?? run.error) && <p className="process-error">{run.errorMessage ?? run.error}</p>}
              </div>
            </div>
          )}

          <div className="process-tabs">
            <button type="button" className={tab === 'activity' ? 'active' : ''} onClick={() => setTab('activity')}>{t('处理步骤（{count}）', { count: meaningfulEvents.length })}</button>
            <button type="button" className={tab === 'messages' ? 'active' : ''} onClick={() => setTab('messages')}>{t('Agent 消息（{count}）', { count: agentMessages.length })}</button>
            <button type="button" className={tab === 'reviews' ? 'active' : ''} onClick={() => setTab('reviews')}>{t('评审记录（{count}）', { count: proposals.length + critiques.length })}</button>
          </div>

          {tab === 'activity' && (
            <ol className="process-timeline">
              {meaningfulEvents.length === 0 && (
                <li className="process-empty">
                  {runIsTerminal
                    ? t('该运行暂无可回放的处理步骤；可切换到「Agent 消息」或「评审记录」标签查看持久化内容。')
                    : t('等待事件流或轮询恢复…')}
                </li>
              )}
              {meaningfulEvents.map((event) => {
                const Icon = eventIcon(event.type);
                const payload = event.payload ?? event.data ?? {};
                const detail = event.message ?? (typeof payload.message === 'string' ? payload.message : '');
                const eventTitle = localizeEventText(event.title ?? event.type);
                const eventDetail = localizeEventText(detail);
                const toolStatus = payload.status ? localizeEventText(String(payload.status)) : '';
                return (
                  <li key={`${runId ?? 'run'}-evt-${event.sequence}-${event.type}`} className="process-event">
                    <span className={`process-event-icon role-${event.agentRole ?? 'system'}`}><Icon size={14} /></span>
                    <div>
                      <header><strong>{eventTitle}</strong>{event.agentRole && <Badge tone="neutral">{t(roleLabel(event.agentRole))}</Badge>}</header>
                      {eventDetail && <p>{eventDetail}</p>}
                      {typeof payload.tool === 'string' && <span className="tool-card"><Wrench size={12} /> {payload.tool}{toolStatus ? ` · ${toolStatus}` : ''}</span>}
                      <time>{formatDateTime(event.createdAt)}</time>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {tab === 'messages' && (
            <div className="agent-message-list">
              {agentMessages.length === 0 && <p className="process-empty">{t('协商消息会持久化到 AgentMessage，并在刷新后通过 REST 恢复。')}</p>}
              {agentMessages.map((message) => (
                <article key={message.id} className={`agent-message agent-message-${message.fromAgent}`}>
                  <span className={`agent-avatar agent-${message.fromAgent}`}>{message.fromAgent[0]?.toUpperCase()}</span>
                  <div>
                    <header><strong>{t(roleLabel(message.fromAgent))}</strong><span>R{message.round ?? 1} · {localizeEventText(message.kind ?? 'message')}</span></header>
                    <p>{message.content}</p>
                  </div>
                </article>
              ))}
            </div>
          )}

          {tab === 'reviews' && (
            <div className="review-list">
              {proposals.map((proposal) => (
                <article key={proposal.id} className="proposal-card">
                  <header><Gavel size={14} /><strong>{proposal.title}</strong><Badge tone="primary">{t(roleLabel(proposal.authorAgent))}</Badge><Badge tone="neutral">{t(proposalStatusLabel(proposal.status ?? 'proposed'))}</Badge></header>
                  {proposal.rationale && <p>{proposal.rationale}</p>}
                </article>
              ))}
              {critiques.map((critique) => (
                <article key={critique.id} className={`critique-card critique-${critique.verdict}`}>
                  <header><FileCheck2 size={14} /><strong>{t(roleLabel(critique.reviewerAgent))}</strong><Badge tone={critique.verdict === 'approve' ? 'success' : critique.verdict === 'block' ? 'danger' : 'warning'}>{t(reviewVerdictLabel(critique.verdict))}</Badge></header>
                  <p>{critique.content}</p>
                </article>
              ))}
              {proposals.length + critiques.length === 0 && <p className="process-empty">{t('尚未产生提案与批评记录。')}</p>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
