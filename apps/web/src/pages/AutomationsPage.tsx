import { useState } from 'react';
import { Briefcase, Plus, Workflow } from 'lucide-react';
import type { Automation } from '../lib/types';
import { useAutomations, useWorkspaces } from '../lib/queries';
import { DEFAULT_WORKSPACE_ID, useWorkspaceId } from '../lib/workspace-store';
import { AutomationCreateModal } from '../components/AutomationCreateModal';
import { AutomationRow } from '../components/AutomationRow';
import { Badge, StateView } from '../components/ui';
import { useT } from '../i18n';

interface AutomationPreset {
  id: string;
  emoji: string;
  nameKey: string;
  descriptionKey: string;
  taskKey: string;
}

/**
 * Scenario presets only prefill the create modal with a real task draft.
 * They never create rows directly and never simulate execution: creation goes
 * through POST /api/automations and every run is executed by the backend
 * scheduler/run-now pipeline against real Agent Runs.
 */
const AUTOMATION_PRESETS: readonly AutomationPreset[] = [
  {
    id: 'daily-summary',
    emoji: '📊',
    nameKey: '每日项目摘要',
    descriptionKey: '每天 09:00 汇总项目状态、新版本和待处理提问。',
    taskKey: '请汇总当前工作区所有项目今天的运行状态：列出每个项目最近一次 Agent Run 的结果、失败原因和待处理的用户提问，并按紧急程度给出今日处理建议。',
  },
  {
    id: 'new-record',
    emoji: '🔔',
    nameKey: '新记录通知',
    descriptionKey: '当 CRM 或预约表新增记录时，自动汇总新增客户、预约与待跟进事项，并发起真实 Run。',
    taskKey: '检查 CRM 与预约类应用最近 24 小时新增的记录，汇总新增客户、预约时间和需要跟进的事项；如果存在高优先级线索，请明确标出并给出跟进顺序。',
  },
  {
    id: 'publish-reminder',
    emoji: '🚀',
    nameKey: '发布前检查提醒',
    descriptionKey: '工作稿存在未发布版本超过 24 小时，提示运行 Publish Check。',
    taskKey: '检查工作区中所有项目的发布状态：列出存在未发布新版本或发布检查未通过的应用，并给出发布前需要完成的检查清单。',
  },
];

interface ModalState {
  open: boolean;
  editing: Automation | null;
  presetTask?: string;
}

const CLOSED_MODAL: ModalState = { open: false, editing: null, presetTask: undefined };

export function AutomationsPage() {
  const t = useT();
  const workspaceId = useWorkspaceId();
  const automationsQuery = useAutomations(workspaceId);
  const workspacesQuery = useWorkspaces();
  const [modal, setModal] = useState<ModalState>(CLOSED_MODAL);

  const automations = automationsQuery.data ?? [];
  const currentWorkspace = (workspacesQuery.data ?? []).find((item) => item.id === workspaceId);
  // The protected built-in workspace is seeded with the English name
  // "Local Demo"; localize only its presentation so user-created names stay
  // literal and the server/API fixtures keep their stable data.
  const workspaceDisplayName = currentWorkspace
    ? (currentWorkspace.isDefault || currentWorkspace.id === DEFAULT_WORKSPACE_ID
      ? t('本地演示工作区')
      : currentWorkspace.name)
    : (workspaceId === DEFAULT_WORKSPACE_ID ? t('本地演示工作区') : t('正在加载…'));

  function openCreate(presetTask?: string): void {
    setModal({ open: true, editing: null, presetTask });
  }

  function openEdit(automation: Automation): void {
    setModal({ open: true, editing: automation, presetTask: undefined });
  }

  return (
    <div className="page-container secondary-page automations-page">
      <header className="page-header automations-header">
        <div>
          <span className="page-eyebrow">{t('自动化 · 真实调度与执行')}</span>
          <h1>{t('自动化')}</h1>
          <p>{t('手动创建定时任务：后端按计划真实调度，每次执行都会创建真实的会话与 Agent Run；支持立即运行、编辑、启停以及查看完整运行历史。')}</p>
        </div>
        <button type="button" className="btn btn-primary" data-testid="create-automation-button" onClick={() => openCreate()}>
          <Plus size={16} /> {t('新建自动化')}
        </button>
      </header>

      <div className="automations-workspace-hint" data-testid="automations-workspace-hint">
        <Briefcase size={14} />
        <span>{t('当前工作区')}：<strong>{workspaceDisplayName}</strong></span>
        <span className="automations-workspace-hint-muted">
          {t('列表仅包含该工作区的自动化任务；可通过左下角工作区卡片切换、新建或绑定模型与 Agent。')}
        </span>
      </div>

      <section className="automation-template-grid" aria-label={t('场景预设')}>
        {AUTOMATION_PRESETS.map((preset) => (
          <article key={preset.id} className="automation-template-card">
            <span className="automation-icon" aria-hidden="true">{preset.emoji}</span>
            <h2>{t(preset.nameKey)}</h2>
            <p>{t(preset.descriptionKey)}</p>
            <button
              type="button"
              className="btn btn-secondary"
              data-testid={`automation-preset-${preset.id}`}
              onClick={() => openCreate(t(preset.taskKey))}
            >
              <Plus size={16} /> {t('用作预设')}
            </button>
          </article>
        ))}
      </section>

      <section className="panel automation-list-panel">
        <div className="panel-heading">
          <h2><Workflow size={18} /> {t('已创建的自动化任务')}</h2>
          <Badge tone="neutral">{automations.length}</Badge>
        </div>
        <StateView
          loading={automationsQuery.isLoading}
          error={automationsQuery.error}
          onRetry={() => void automationsQuery.refetch()}
        >
          {automations.length === 0 ? (
            <div className="automation-empty" data-testid="automation-empty">
              <p>{t('还没有自动化任务。点击“新建自动化”手动创建，或选择上方场景预设预填任务草稿。')}</p>
              <button type="button" className="btn btn-primary" onClick={() => openCreate()}>
                <Plus size={16} /> {t('新建自动化')}
              </button>
            </div>
          ) : (
            <div className="automation-list">
              {automations.map((automation) => (
                <AutomationRow key={automation.id} automation={automation} onEdit={openEdit} />
              ))}
            </div>
          )}
        </StateView>
      </section>

      <AutomationCreateModal
        open={modal.open}
        onClose={() => setModal(CLOSED_MODAL)}
        initial={modal.editing}
        presetTask={modal.presetTask}
        workspaceId={workspaceId}
      />
    </div>
  );
}
