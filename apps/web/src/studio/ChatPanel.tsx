import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Send, Square, Sparkles, User, Bot, Crosshair, X, Zap, Users, Loader2 } from 'lucide-react';
import { useInteractions, useMessages, useRespondInteraction, useStopRun } from '../lib/queries';
import { isActiveRunStatus } from '../lib/run-status';
import { useToast } from '../components/Toast';
import { cn, formatDateTime } from '../lib/format';
import type { AgentEvent, CreatedMessageResponse, Interaction, Message, Run, SelectionContext } from '../lib/types';
import { WorkingProcess } from './WorkingProcess';
import { QuestionCard } from './QuestionCard';
import { QueueDock } from './QueueDock';
import { SHORT_ROLE_LABELS, runStatusLabel } from './event-labels';
import { useT } from '../i18n';

interface ChatPanelProps {
  projectId: string;
  runs: Run[];
  activeRun?: Run | null;
  liveRun?: Run | null;
  events: AgentEvent[];
  selection: SelectionContext | null;
  onClearSelection: () => void;
  onSend: (body: { content: string; selection?: SelectionContext }) => Promise<CreatedMessageResponse>;
  onSelectRun: (runId: string) => void;
  onReturnToLiveRun: () => void;
  sending: boolean;
}

const QUICK_PROMPTS = ['改成绿色主题', '增加搜索', '新增常见问题', '完善发布检查'];

const AGENT_NAMES: Record<string, string> = {
  mike: 'Mike',
  emma: 'Emma',
  bob: 'Bob',
  alex: 'Alex',
  system: 'AtomKit',
};

export function ChatPanel({
  projectId,
  runs,
  activeRun,
  liveRun,
  events,
  selection,
  onClearSelection,
  onSend,
  onSelectRun,
  onReturnToLiveRun,
  sending,
}: ChatPanelProps) {
  const toast = useToast();
  const t = useT();
  const inspectedRunIsLive = isActiveRunStatus(activeRun?.status);
  const liveRunIsActive = isActiveRunStatus(liveRun?.status);
  const operationalRun = liveRun ?? (inspectedRunIsLive ? activeRun : null);
  const busy = liveRun ? liveRunIsActive : inspectedRunIsLive;
  const stopRunId = operationalRun?.id ?? '';
  const messagesQuery = useMessages(projectId, busy ? 1_500 : false);
  const interactionsQuery = useInteractions(projectId);
  const respondMutation = useRespondInteraction(projectId);
  const stopMutation = useStopRun(stopRunId);
  const [draft, setDraft] = useState('');
  const [processFocusSignal, setProcessFocusSignal] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const messages = useMemo<Message[]>(() => {
    const fromQuery = messagesQuery.data;
    if (Array.isArray(fromQuery) && fromQuery.length > 0) return fromQuery;
    return [];
  }, [messagesQuery.data]);
  const interactions = interactionsQuery.data ?? [];

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
  }, [messages.length, events.length, interactions.length, activeRun?.currentStep]);

  async function send(contentOverride?: string): Promise<void> {
    const content = (contentOverride ?? draft).trim();
    if (content.length < 1 || sending) return;
    try {
      const response = await onSend({ content, selection: selection ?? undefined });
      setDraft('');
      onClearSelection();
      if (response.queued || response.queueItemId || response.queueItem || response.item) {
        toast.notify(t('当前 Run 正在执行，消息已加入持久化 Queue'));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('发送失败'));
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send();
    }
  }

  async function respond(interactionId: string, answers: Parameters<typeof respondMutation.mutateAsync>[0]['answers']): Promise<void> {
    try {
      await respondMutation.mutateAsync({ interactionId, answers });
      toast.success(t('答案已提交并恢复 Agent Run'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('提交答案失败'));
    }
  }

  async function stop(): Promise<void> {
    if (!stopRunId) return;
    try {
      await stopMutation.mutateAsync();
      toast.success(t('已请求 Stop，Run 将在安全边界停止'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('停止失败'));
    }
  }

  return (
    <div className="chat-panel">
      <div className="chat-panel-head">
        <div><Sparkles size={16} /><strong>{t('Agent 对话')}</strong></div>
        <span className="chat-run-count">{t('{count} 个 Run', { count: runs.length })}</span>
      </div>

      <div className="chat-scroll" ref={scrollRef}>
        {liveRun && activeRun?.id !== liveRun.id && (
          <div className="chat-live-run-banner" role="status">
            <span>
              <Loader2 size={13} className="spinner" />
              {t('另一个 Run 正在执行：{status}', { status: t(runStatusLabel(liveRun.status)) })}
            </span>
            <button type="button" onClick={onReturnToLiveRun}>{t('返回正在执行的 Run')}</button>
          </div>
        )}

        <WorkingProcess key={activeRun?.id ?? 'no-run'} run={activeRun} events={events} focusSignal={processFocusSignal} />

        <div className="message-list">
          {messages.length === 0 && !messagesQuery.isLoading && (
            <div className="chat-welcome">
              <span className="chat-welcome-icon"><Bot size={22} /></span>
              <strong>{t('Agent 团队已准备好')}</strong>
              <p>{t('输入业务想法，Mike、Emma、Bob、Alex 会通过后端协商生成可运行的 AppSpec。')}</p>
            </div>
          )}
          {messages.map((message) => {
            const isUser = message.role === 'user';
            const agentRole = message.authorAgent ?? message.agentRole ?? (isUser ? null : 'system');
            const agentName = agentRole ? AGENT_NAMES[agentRole] ?? agentRole : 'AtomKit';
            const transcriptRunId = typeof message.metadata?.runId === 'string' ? message.metadata.runId : null;
            return (
              <article key={message.id} className={cn('chat-message', isUser ? 'user-message' : 'agent-chat-message')}>
                <span className={cn('message-avatar', isUser ? 'user-avatar' : `agent-avatar agent-${agentRole ?? 'system'}`)}>
                  {isUser ? <User size={15} /> : (agentName[0] ?? <Bot size={15} />)}
                </span>
                <div className="message-bubble">
                  <header>
                    <strong>{isUser ? t('你') : agentName}</strong>
                    {agentRole && <span className="message-role">{t(SHORT_ROLE_LABELS[agentRole] ?? agentRole)}</span>}
                    <time>{formatDateTime(message.createdAt)}</time>
                  </header>
                  <p>{message.content}</p>
                  {!isUser && transcriptRunId && (
                    <button
                      type="button"
                      className="chat-process-link"
                      onClick={() => {
                        onSelectRun(transcriptRunId);
                        setProcessFocusSignal((value) => value + 1);
                        scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                    >
                      <Users size={12} />
                      {t('查看该 Run 的 Agent 过程')}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <div className="interaction-list">
          {interactions.map((interaction: Interaction) => (
            <QuestionCard key={interaction.id} interaction={interaction} onSubmit={respond} busy={respondMutation.isPending} />
          ))}
        </div>
      </div>

      <QueueDock projectId={projectId} />

      <div className="chat-composer-wrap">
        {selection && (
          <div className="selection-chip">
            <Crosshair size={14} />
            <span>{t('已选择：{label}', { label: selection.selectorLabel ?? selection.fieldPath ?? selection.blockId ?? '' })}</span>
            <button type="button" aria-label={t('清除选中上下文')} onClick={onClearSelection}><X size={13} /></button>
          </div>
        )}
        <div className="quick-prompts">
          {QUICK_PROMPTS.map((prompt) => <button key={prompt} type="button" onClick={() => void send(prompt)} disabled={sending}><Zap size={12} /> {t(prompt)}</button>)}
        </div>
        <div className="chat-composer">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={busy ? t('Run 进行中；发送后会进入持久化 Queue…') : t('继续描述修改，Enter 发送，Shift+Enter 换行')}
            rows={3}
            maxLength={4000}
            aria-label={t('向 Agent 发送消息')}
          />
          <div className="composer-actions">
            <span className="composer-mode-note">{busy ? <><span className="status-dot status-dot-primary status-dot-pulse" /> {t('Agent 工作中')}</> : t('Agent 团队已准备好')}</span>
            {busy && (
              <button type="button" className="btn btn-danger btn-sm" onClick={() => void stop()} disabled={stopMutation.isPending}><Square size={13} /> {t('停止')}</button>
            )}
            <button type="button" className="btn btn-primary btn-sm" disabled={draft.trim().length < 1 || sending} onClick={() => void send()}>
              <Send size={14} /> {t('发送')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
