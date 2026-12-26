import { useState } from 'react';
import { ChevronDown, Clock, Globe, Pencil, Play, Power, Trash2 } from 'lucide-react';
import type { Automation } from '../lib/types';
import { useDeleteAutomation, useRunAutomationNow, useUpdateAutomation } from '../lib/queries';
import { useToast } from './Toast';
import { Badge } from './ui';
import { AutomationRunHistory } from './AutomationRunHistory';
import { automationScopeLabel, automationStatusLabel, automationStatusTone, repeatUnitLabel } from '../lib/automation-view';
import { formatDateTime } from '../lib/format';
import { cn } from '../lib/format';
import { useT } from '../i18n';

interface AutomationRowProps {
  automation: Automation;
  onEdit: (automation: Automation) => void;
}

export function AutomationRow({ automation, onEdit }: AutomationRowProps) {
  const t = useT();
  const toast = useToast();
  const [historyOpen, setHistoryOpen] = useState(false);

  const updateMutation = useUpdateAutomation(automation.id);
  const deleteMutation = useDeleteAutomation();
  const runMutation = useRunAutomationNow();

  const running = automation.lastStatus === 'running' || runMutation.isPending;

  async function handleToggle(): Promise<void> {
    try {
      await updateMutation.mutateAsync({ enabled: !automation.enabled });
      toast.success(automation.enabled ? t('已停用自动化') : t('已启用自动化'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('操作失败，请稍后重试。'));
    }
  }

  async function handleDelete(): Promise<void> {
    const confirmed = window.confirm(t('确定删除 Automation “{name}” 吗？其运行历史会一并删除。', { name: automation.name }));
    if (!confirmed) return;
    try {
      await deleteMutation.mutateAsync(automation.id);
      toast.success(t('自动化已删除'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('删除失败'));
    }
  }

  async function handleRunNow(): Promise<void> {
    try {
      await runMutation.mutateAsync(automation.id);
      setHistoryOpen(true);
      toast.success(t('自动化已触发，正在真实执行。'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('触发运行失败'));
    }
  }

  return (
    <article className="automation-row-card" data-testid={`automation-row-${automation.id}`}>
      <div className="automation-row">
        <div className="automation-main">
          <header>
            <strong>{automation.name}</strong>
            <Badge tone={automation.enabled ? 'success' : 'neutral'}>
              {automation.enabled ? t('已启用') : t('已暂停')}
            </Badge>
            {automation.lastStatus && (
              <Badge tone={automationStatusTone(automation.lastStatus)}>
                {automationStatusLabel(automation.lastStatus, t)}
              </Badge>
            )}
            <Badge tone="info">{automationScopeLabel(automation, t)}</Badge>
          </header>
          <p className="automation-task-text" title={automation.task}>{automation.task}</p>
          <div className="automation-meta">
            <span className="automation-schedule-summary">
              <Clock size={14} />
              {repeatUnitLabel(automation.repeatUnit, automation.intervalValue, t)}
              {automation.timeOfDay && <em>{automation.timeOfDay}</em>}
              <Globe size={13} />
              <em>{automation.timezone}</em>
            </span>
            {automation.nextRunAt && (
              <span>{t('下次运行：{time}', { time: formatDateTime(automation.nextRunAt) })}</span>
            )}
            {automation.lastRunAt && (
              <span>{t('上次运行：{time}', { time: formatDateTime(automation.lastRunAt) })}</span>
            )}
          </div>
        </div>
        <div className="automation-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            data-testid={`run-automation-${automation.id}`}
            disabled={running}
            onClick={() => void handleRunNow()}
          >
            <Play size={15} /> {t('立即运行')}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            data-testid={`edit-automation-${automation.id}`}
            onClick={() => onEdit(automation)}
          >
            <Pencil size={15} /> {t('编辑')}
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={automation.enabled ? t('停用') : t('启用')}
            aria-pressed={!automation.enabled}
            data-testid={`toggle-automation-${automation.id}`}
            onClick={() => void handleToggle()}
          >
            <Power size={17} />
          </button>
          <button
            type="button"
            className="icon-button danger-icon"
            aria-label={t('删除')}
            data-testid={`delete-automation-${automation.id}`}
            onClick={() => void handleDelete()}
          >
            <Trash2 size={17} />
          </button>
          <button
            type="button"
            className={cn('icon-button', 'automation-history-toggle', historyOpen && 'is-open')}
            aria-label={t('运行历史')}
            aria-expanded={historyOpen}
            data-testid={`toggle-runs-${automation.id}`}
            onClick={() => setHistoryOpen((value) => !value)}
          >
            <ChevronDown size={17} />
          </button>
        </div>
      </div>
      <AutomationRunHistory automationId={automation.id} active={historyOpen} />
    </article>
  );
}
