import { useEffect } from 'react';
import { X, History, RotateCcw, Sparkles, FileDiff, RefreshCw, CheckCircle2, AlertTriangle, Clock } from 'lucide-react';
import { useRestoreVersion, useSummarizeVersion, useVersions } from '../lib/queries';
import { useToast } from '../components/Toast';
import { Badge, Spinner } from '../components/ui';
import { formatDateTime, formatRelativeTime } from '../lib/format';
import type { VersionSummary } from '../lib/types';
import { useT } from '../i18n';
import {
  SHORT_ROLE_LABELS,
  summaryStatusLabel,
  versionSourceLabel,
} from './event-labels';

interface HistoryDrawerProps {
  projectId: string;
  open: boolean;
  currentVersionId?: string | null;
  onClose: () => void;
  onRestored?: () => void;
}

export function HistoryDrawer({ projectId, open, currentVersionId, onClose, onRestored }: HistoryDrawerProps) {
  const versionsQuery = useVersions(open ? projectId : undefined);
  const restoreMutation = useRestoreVersion(projectId);
  const summarizeMutation = useSummarizeVersion(projectId);
  const toast = useToast();
  const t = useT();
  const versions = versionsQuery.data ?? [];

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  async function restore(version: VersionSummary): Promise<void> {
    if (!window.confirm(t('恢复到 v{version}？会复制该版本 Spec 创建一个新的恢复版本，不会删除现有历史。', { version: version.versionNumber }))) return;
    try {
      const restored = await restoreMutation.mutateAsync(version.id);
      toast.success(t('已创建恢复版本 v{version}', { version: restored.versionNumber }));
      onRestored?.();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('恢复失败'));
    }
  }

  async function summarize(version: VersionSummary): Promise<void> {
    try {
      await summarizeMutation.mutateAsync(version.id);
      toast.success(t('AI 摘要任务已完成或已刷新'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('摘要生成失败，确定性描述仍可用'));
    }
  }

  return (
    <div className={`history-drawer-layer ${open ? 'open' : ''}`} aria-hidden={!open}>
      <div className="history-drawer-backdrop" onClick={onClose} />
      <aside className="history-drawer" role="dialog" aria-label={t('版本历史')}>
        <header className="history-header">
          <div><History size={18} /><strong>{t('历史')}</strong><Badge tone="neutral">{versions.length}</Badge></div>
          <button type="button" className="icon-button" aria-label={t('关闭历史面板')} onClick={onClose}><X size={18} /></button>
        </header>

        <div className="history-content">
          {versionsQuery.isLoading && <div className="history-loading"><Spinner /><span>{t('加载版本历史…')}</span></div>}
          {versionsQuery.isError && <div className="history-error"><AlertTriangle size={20} />{versionsQuery.error instanceof Error ? versionsQuery.error.message : t('版本加载失败')}</div>}
          {!versionsQuery.isLoading && versions.length === 0 && <div className="inline-empty">{t('Agent 完成首次生成后，这里会出现不可变版本、Diff 摘要和恢复操作。')}</div>}

          {versions.map((version) => {
            const isCurrent = version.id === currentVersionId || version.versionNumber === Math.max(...versions.map((item) => item.versionNumber));
            const highlights = version.changeSummary?.highlights ?? [];
            return (
              <article key={version.id} className={`version-card ${isCurrent ? 'current' : ''}`}>
                <div className="version-thumb" style={{ background: version.thumbnail?.value?.startsWith('linear-gradient') ? version.thumbnail.value : `linear-gradient(135deg, hsl(${version.versionNumber * 47 % 360} 65% 52%), hsl(${(version.versionNumber * 47 + 40) % 360} 70% 42%))` }}>
                  <span>v{version.versionNumber}</span>
                </div>
                <div className="version-body">
                  <div className="version-title-row">
                    <h3>{version.title ?? version.label}</h3>
                    {isCurrent ? <Badge tone="success"><CheckCircle2 size={12} /> {t('当前版本')}</Badge> : <Badge tone="neutral">{t(versionSourceLabel(version.source))}</Badge>}
                  </div>
                  {version.description && <p className="version-description">{version.description}</p>}
                  {(version.aiSummary || version.summary) && (
                    <div className="version-ai-summary">
                      <Sparkles size={14} />
                      <p>{version.aiSummary ?? version.summary}</p>
                    </div>
                  )}
                  {highlights.length > 0 && (
                    <ul className="version-highlights">
                      {highlights.slice(0, 5).map((highlight, index) => <li key={`${version.id}-h-${index}`}>{highlight}</li>)}
                    </ul>
                  )}
                  {version.changeSummary?.filesChanged && version.changeSummary.filesChanged.length > 0 && (
                    <div className="version-files"><FileDiff size={13} /> {version.changeSummary.filesChanged.slice(0, 4).join(' · ')}</div>
                  )}
                  <div className="version-meta">
                    <span title={formatDateTime(version.createdAt)}><Clock size={13} /> {formatRelativeTime(version.createdAt)}</span>
                    <span>{version.creator.agentRole ? t(SHORT_ROLE_LABELS[version.creator.agentRole] ?? version.creator.agentRole) : version.creator.displayName}</span>
                    <Badge tone={version.summaryStatus === 'ready' ? 'success' : version.summaryStatus === 'pending' ? 'primary' : 'warning'}>
                      {t(summaryStatusLabel(version.summaryStatus))}
                    </Badge>
                  </div>
                  <div className="version-actions">
                    <button type="button" className="btn btn-secondary btn-xs" disabled={isCurrent || restoreMutation.isPending} onClick={() => void restore(version)}>
                      <RotateCcw size={13} /> {t('恢复此版本')}
                    </button>
                    <button type="button" className="btn btn-ghost btn-xs" disabled={summarizeMutation.isPending} onClick={() => void summarize(version)}>
                      <RefreshCw size={13} /> {t('重新生成摘要')}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
