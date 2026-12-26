import { useState } from 'react';
import { ListOrdered, ChevronDown, ChevronUp, Trash2, Send, Pause, Play, X, Pencil, Check } from 'lucide-react';
import { useProject, useQueue, useQueueAction } from '../lib/queries';
import { useToast } from '../components/Toast';
import { cn } from '../lib/format';
import type { QueueItem } from '../lib/types';
import { useT } from '../i18n';

interface QueueDockProps {
  projectId: string;
}

export function QueueDock({ projectId }: QueueDockProps) {
  const queueQuery = useQueue(projectId);
  const projectQuery = useProject(projectId);
  const actions = useQueueAction(projectId);
  const toast = useToast();
  const t = useT();
  const [collapsed, setCollapsed] = useState(false);
  const [pausedOverride, setPausedOverride] = useState<boolean | null>(null);
  const serverPaused = projectQuery.data?.queuePaused ?? false;
  const paused = pausedOverride ?? serverPaused;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const items = queueQuery.data ?? [];
  const activeItems = items.filter((item) => item.status === 'queued' || item.status === 'paused' || item.status === 'failed');

  if (items.length === 0) return null;

  async function clearAll(): Promise<void> {
    await Promise.all(items.map((item) => actions.remove.mutateAsync(item.id).catch(() => undefined)));
    toast.success(t('Queue 已清空'));
  }

  async function togglePause(): Promise<void> {
    try {
      if (paused) {
        await actions.resume.mutateAsync();
        setPausedOverride(false);
        toast.success(t('Queue 已恢复自动处理'));
      } else {
        await actions.pause.mutateAsync();
        setPausedOverride(true);
        toast.success(t('Queue 已暂停'));
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('Queue 操作失败'));
    }
  }

  function startEdit(item: QueueItem): void {
    setEditingId(item.id);
    setDraft(item.content);
  }

  async function saveEdit(item: QueueItem): Promise<void> {
    if (draft.trim().length < 1) return;
    try {
      await actions.update.mutateAsync({ id: item.id, body: { content: draft.trim() } });
      setEditingId(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('编辑失败'));
    }
  }

  return (
    <section className={cn('queue-dock', collapsed && 'collapsed')} aria-label={t('提示词队列')}>
      <header className="queue-header">
        <button type="button" className="queue-title" onClick={() => setCollapsed((value) => !value)}>
          <ListOrdered size={16} />
          <strong>{t('队列（{count}）', { count: activeItems.length })}</strong>
          {paused && <span className="queue-paused-label">{t('已暂停')}</span>}
          {collapsed ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>
        {!collapsed && (
          <div className="queue-header-actions">
            <button type="button" className="icon-button" aria-label={paused ? t('恢复队列') : t('暂停队列')} onClick={() => void togglePause()}>
              {paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
            <button type="button" className="icon-button" aria-label={t('清空队列')} onClick={() => void clearAll()}><Trash2 size={14} /></button>
          </div>
        )}
      </header>
      {!collapsed && (
        <div className="queue-list">
          {items.map((item) => (
            <article key={item.id} className={`queue-item queue-item-${item.status}`}>
              <span className="queue-position">{item.position + 1}</span>
              {editingId === item.id ? (
                <div className="queue-edit">
                  <textarea value={draft} rows={2} onChange={(event) => setDraft(event.target.value)} />
                  <div>
                    <button type="button" className="icon-button primary" aria-label={t('保存')} onClick={() => void saveEdit(item)}><Check size={14} /></button>
                    <button type="button" className="icon-button" aria-label={t('取消')} onClick={() => setEditingId(null)}><X size={14} /></button>
                  </div>
                </div>
              ) : (
                <>
                  <p title={item.content}>{item.content}</p>
                  <div className="queue-item-actions">
                    <button type="button" className="icon-button" aria-label={t('立即发送')} title={t('立即发送')} onClick={() => actions.send.mutate(item.id)}><Send size={13} /></button>
                    <button type="button" className="icon-button" aria-label={t('编辑队列项')} onClick={() => startEdit(item)}><Pencil size={13} /></button>
                    <button type="button" className="icon-button danger-icon" aria-label={t('删除队列项')} onClick={() => actions.remove.mutate(item.id)}><X size={14} /></button>
                  </div>
                </>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
