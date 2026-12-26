import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, History } from 'lucide-react';
import { useAutomationRuns } from '../lib/queries';
import { Badge, Spinner } from './ui';
import { cn, formatDateTime } from '../lib/format';
import { useT } from '../i18n';

interface AutomationRunHistoryProps {
  automationId: string;
  active: boolean;
}

/**
 * Real execution history for one Automation. The rows come from
 * GET /api/automations/:id/runs (AutomationRun table) and link through to the
 * actual backend Agent Run / Project produced by the scheduler.
 */
export function AutomationRunHistory({ automationId, active }: AutomationRunHistoryProps) {
  const t = useT();
  const runsQuery = useAutomationRuns(automationId, active);

  if (!active) return null;

  const runs = runsQuery.data ?? [];

  return (
    <div className="automation-runs" data-testid={`automation-runs-${automationId}`}>
      <div className="automation-runs-heading">
        <History size={14} />
        <span>{t('运行历史')}</span>
      </div>
      {runsQuery.isLoading && (
        <div className="automation-runs-loading"><Spinner size={14} /> {t('正在加载…')}</div>
      )}
      {!runsQuery.isLoading && runs.length === 0 && (
        <div className="inline-empty">{t('暂无运行记录')}</div>
      )}
      <div className="automation-run-list">
        {runs.map((run) => (
          <div
            key={run.id}
            className={cn('automation-run-row', `automation-run-${run.status}`)}
            data-testid="automation-run-row"
            data-run-status={run.status}
          >
            <div className="automation-run-head">
              <Badge tone={run.status === 'succeeded' ? 'success' : run.status === 'failed' ? 'danger' : 'primary'}>
                {run.status === 'succeeded' ? t('运行成功') : run.status === 'failed' ? t('运行失败') : t('运行中')}
              </Badge>
              <Badge tone="neutral">{run.trigger === 'schedule' ? t('定时调度') : t('手动触发')}</Badge>
              <span className="automation-run-time">{formatDateTime(run.startedAt)}</span>
              {run.finishedAt && <span className="automation-run-finished">{t('完成于 {time}', { time: formatDateTime(run.finishedAt) })}</span>}
            </div>
            {run.detail && (
              <p className="automation-run-detail">
                <CheckCircle2 size={13} /> <span>{run.detail}</span>
              </p>
            )}
            {run.error && (
              <p className="automation-run-error" role="alert">
                <AlertTriangle size={13} /> <span>{run.error}</span>
              </p>
            )}
            {run.projectId && (
              <Link
                className="automation-run-link"
                to={`/projects/${run.projectId}${run.agentRunId ? `?run=${encodeURIComponent(run.agentRunId)}` : ''}`}
              >
                {t('查看真实 Agent Run')} <ArrowRight size={13} />
              </Link>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
