import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronsUpDown, Pencil, Plus, Settings2, Trash2, X } from 'lucide-react';
import { Modal, Spinner } from './ui';
import { useToast } from './Toast';
import {
  useCreateWorkspace,
  useDeleteWorkspace,
  useUpdateWorkspace,
  useWorkspaces,
} from '../lib/queries';
import { DEFAULT_WORKSPACE_ID, setWorkspaceId, useWorkspaceId } from '../lib/workspace-store';
import type { Workspace, WorkspaceAgentMode } from '../lib/types';
import { cn } from '../lib/format';
import { useT } from '../i18n';

const AGENT_OPTIONS = [
  { key: 'mike', label: 'Mike' },
  { key: 'emma', label: 'Emma' },
  { key: 'bob', label: 'Bob' },
  { key: 'alex', label: 'Alex' },
] as const;

function avatarLetter(name: string): string {
  return (name.trim().charAt(0) || 'W').toUpperCase();
}

function agentModeLabel(mode: WorkspaceAgentMode, t: ReturnType<typeof useT>): string {
  if (mode === 'solo') return t('Solo 单 Agent');
  if (mode === 'team') return t('Team 多 Agent 协商');
  return t('跟随系统默认');
}

/**
 * Display-only localization for the protected built-in workspace (seeded with
 * the English name "Local Demo"). User-created workspace names are user data and
 * must render verbatim; avatar initials keep deriving from the raw name.
 */
function workspaceDisplayName(workspace: Workspace, t: ReturnType<typeof useT>): string {
  if (workspace.isDefault || workspace.id === DEFAULT_WORKSPACE_ID) return t('本地演示工作区');
  return workspace.name;
}

interface WorkspaceSwitcherProps {
  /** chip = compact rail trigger (keeps .workspace-chip contract); full = wider dashboard trigger. */
  variant?: 'chip' | 'full';
}

export function WorkspaceSwitcher({ variant = 'chip' }: WorkspaceSwitcherProps) {
  const t = useT();
  const workspaceId = useWorkspaceId();
  const workspacesQuery = useWorkspaces();
  const [menuOpen, setMenuOpen] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const workspaces = useMemo(() => workspacesQuery.data ?? [], [workspacesQuery.data]);
  const current = workspaces.find((item) => item.id === workspaceId) ?? null;

  // If the active workspace was deleted elsewhere, fall back to the protected
  // default. Wait for an in-flight refetch to settle first: immediately after
  // creating a workspace the store id already points at the new server row
  // while the cached list may still be the pre-create snapshot.
  useEffect(() => {
    if (!workspacesQuery.isSuccess || workspacesQuery.isFetching) return;
    if (!workspaces.some((item) => item.id === workspaceId)) {
      setWorkspaceId(DEFAULT_WORKSPACE_ID);
    }
  }, [workspacesQuery.isSuccess, workspacesQuery.isFetching, workspaces, workspaceId]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    function onPointerDown(event: MouseEvent): void {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [menuOpen]);

  const avatarName = current?.name ?? 'Local Demo';
  const displayName = current ? workspaceDisplayName(current, t) : t('本地演示工作区');

  return (
    <div className={cn('workspace-switcher', variant === 'full' && 'workspace-switcher-full')} ref={rootRef}>
      <button
        type="button"
        className={cn('workspace-chip', 'workspace-chip-button', variant === 'full' && 'workspace-chip-full')}
        aria-haspopup="listbox"
        aria-expanded={menuOpen}
        data-testid="workspace-chip"
        onClick={() => setMenuOpen((value) => !value)}
      >
        <span className="workspace-avatar" style={current?.avatarColor ? { background: current.avatarColor } : undefined}>
          {avatarLetter(avatarName)}
        </span>
        <div>
          <strong>{displayName}</strong>
          <small>{!current || current.isDefault ? t('免注册工作区') : agentModeLabel(current.agentMode, t)}</small>
        </div>
        <ChevronsUpDown size={13} className="workspace-chip-caret" aria-hidden="true" />
      </button>

      {menuOpen && (
        <div className="workspace-menu" role="listbox" data-testid="workspace-menu">
          <div className="workspace-menu-heading">{t('切换工作区')}</div>
          {workspacesQuery.isLoading && (
            <div className="workspace-menu-loading"><Spinner size={15} /> {t('正在加载…')}</div>
          )}
          {workspaces.map((workspace) => (
            <button
              key={workspace.id}
              type="button"
              role="option"
              aria-selected={workspace.id === workspaceId}
              data-testid={`workspace-option-${workspace.id}`}
              className={cn('workspace-menu-item', workspace.id === workspaceId && 'workspace-menu-item-active')}
              onClick={() => {
                setWorkspaceId(workspace.id);
                setMenuOpen(false);
              }}
            >
              <span className="workspace-menu-avatar" style={workspace.avatarColor ? { background: workspace.avatarColor } : undefined}>
                {avatarLetter(workspace.name)}
              </span>
              <span className="workspace-menu-text">
                <strong>{workspaceDisplayName(workspace, t)}</strong>
                <small>{workspace.isDefault ? t('默认工作区') : agentModeLabel(workspace.agentMode, t)}</small>
              </span>
              {workspace.id === workspaceId && <Check size={15} className="workspace-menu-check" />}
            </button>
          ))}
          <div className="workspace-menu-footer">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              data-testid="manage-workspaces-button"
              onClick={() => {
                setMenuOpen(false);
                setManagerOpen(true);
              }}
            >
              <Settings2 size={14} /> {t('管理工作区')}
            </button>
          </div>
        </div>
      )}

      <WorkspaceManagerModal open={managerOpen} onClose={() => setManagerOpen(false)} />
    </div>
  );
}

interface WorkspaceFormState {
  name: string;
  description: string;
  agentMode: WorkspaceAgentMode;
  model: string;
  enabledAgents: string[];
}

const EMPTY_FORM: WorkspaceFormState = {
  name: '',
  description: '',
  agentMode: 'system',
  model: '',
  enabledAgents: [],
};

function WorkspaceManagerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const toast = useToast();
  const workspaceId = useWorkspaceId();
  const workspacesQuery = useWorkspaces();
  const workspaces = useMemo(() => workspacesQuery.data ?? [], [workspacesQuery.data]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<WorkspaceFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const createMutation = useCreateWorkspace();
  const updateMutation = useUpdateWorkspace(editingId ?? '');
  const deleteMutation = useDeleteWorkspace();
  const pending = createMutation.isPending || updateMutation.isPending || deleteMutation.isPending;

  const editing: Workspace | null = useMemo(
    () => (editingId ? workspaces.find((item) => item.id === editingId) ?? null : null),
    [editingId, workspaces],
  );

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editing) {
      setForm({
        name: editing.name,
        description: editing.description ?? '',
        agentMode: editing.agentMode,
        model: editing.model ?? '',
        enabledAgents: [...editing.enabledAgents],
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [open, editing]);

  function startCreate(): void {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  }

  function startEdit(workspace: Workspace): void {
    setEditingId(workspace.id);
    setFormError(null);
  }

  function toggleAgent(key: string): void {
    setForm((current) => ({
      ...current,
      enabledAgents: current.enabledAgents.includes(key)
        ? current.enabledAgents.filter((item) => item !== key)
        : [...current.enabledAgents, key],
    }));
  }

  async function handleSave(): Promise<void> {
    const name = form.name.trim();
    if (name.length < 1) {
      setFormError(t('请填写工作区名称'));
      return;
    }
    const body = {
      name,
      description: form.description.trim() || null,
      agentMode: form.agentMode,
      model: form.model.trim() || null,
      enabledAgents: form.enabledAgents,
    };
    try {
      if (editing) {
        await updateMutation.mutateAsync(body);
        toast.success(t('工作区已更新'));
      } else {
        const created = await createMutation.mutateAsync(body);
        setWorkspaceId(created.id);
        toast.success(t('工作区已创建并切换'));
        setEditingId(created.id);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : t('工作区保存失败');
      setFormError(message);
      toast.error(message);
    }
  }

  async function handleDelete(workspace: Workspace): Promise<void> {
    if (workspace.isDefault || workspace.id === DEFAULT_WORKSPACE_ID) return;
    const confirmed = window.confirm(t('确定删除工作区 “{name}” 吗？其项目与 Automation 会保留，并回退到默认工作区语义。', { name: workspace.name }));
    if (!confirmed) return;
    try {
      await deleteMutation.mutateAsync(workspace.id);
      if (workspaceId === workspace.id) setWorkspaceId(DEFAULT_WORKSPACE_ID);
      if (editingId === workspace.id) startCreate();
      toast.success(t('工作区已删除'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('删除工作区失败'));
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      width={720}
      title={t('工作区管理')}
      footer={(
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={pending}>{t('关闭')}</button>
          <button type="button" className="btn btn-primary" data-testid="workspace-save-button" disabled={pending} onClick={() => void handleSave()}>
            {pending && <Spinner size={15} />}
            {editing ? t('保存修改') : t('新建工作区')}
          </button>
        </>
      )}
    >
      <div className="workspace-manager" data-testid="workspace-manager-modal">
        <div className="workspace-manager-list">
          <div className="workspace-manager-list-head">
            <span>{t('全部工作区')}</span>
            <button type="button" className="btn btn-secondary btn-sm" data-testid="workspace-create-new-button" onClick={startCreate}>
              <Plus size={14} /> {t('新建')}
            </button>
          </div>
          {workspacesQuery.isLoading && <div className="workspace-menu-loading"><Spinner size={15} /></div>}
          {workspaces.map((workspace) => (
            <div key={workspace.id} className={cn('workspace-manager-row', editingId === workspace.id && 'workspace-manager-row-active')}>
              <span className="workspace-menu-avatar" style={workspace.avatarColor ? { background: workspace.avatarColor } : undefined}>
                {avatarLetter(workspace.name)}
              </span>
              <div className="workspace-manager-row-text">
                <strong>
                  {workspaceDisplayName(workspace, t)}
                  {workspace.isDefault && <BadgeLite>{t('默认')}</BadgeLite>}
                </strong>
                <small>{agentModeLabel(workspace.agentMode, t)}{workspace.model ? ` · ${workspace.model}` : ''}</small>
              </div>
              <div className="workspace-manager-row-actions">
                <button type="button" className="icon-button" aria-label={t('编辑工作区')} data-testid={`workspace-edit-${workspace.id}`} onClick={() => startEdit(workspace)}>
                  <Pencil size={15} />
                </button>
                {!workspace.isDefault && workspace.id !== DEFAULT_WORKSPACE_ID && (
                  <button type="button" className="icon-button danger-icon" aria-label={t('删除工作区')} data-testid={`workspace-delete-${workspace.id}`} onClick={() => void handleDelete(workspace)}>
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="workspace-manager-form">
          <div className="workspace-manager-form-title">
            {editing ? <><Pencil size={15} /> {t('编辑工作区')}</> : <><Plus size={15} /> {t('新建工作区')}</>}
            {editing && (
              <button type="button" className="icon-button" aria-label={t('清空编辑')} onClick={startCreate}><X size={15} /></button>
            )}
          </div>

          <label className="am-field" htmlFor="workspace-name-input">
            <span className="am-label">{t('工作区名称')}</span>
            <input
              id="workspace-name-input"
              data-testid="workspace-name-input"
              value={form.name}
              maxLength={80}
              placeholder={t('例如：增长团队工作区')}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
            />
          </label>

          <label className="am-field" htmlFor="workspace-description-input">
            <span className="am-label">{t('描述（可选）')}</span>
            <textarea
              id="workspace-description-input"
              data-testid="workspace-description-input"
              value={form.description}
              maxLength={400}
              rows={2}
              placeholder={t('这个工作区的用途、团队或项目范围')}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
            />
          </label>

          <label className="am-field" htmlFor="workspace-agent-mode">
            <span className="am-label">{t('Agent 模式')}</span>
            <select
              id="workspace-agent-mode"
              data-testid="workspace-agent-mode"
              value={form.agentMode}
              onChange={(event) => setForm((current) => ({ ...current, agentMode: event.target.value as WorkspaceAgentMode }))}
            >
              <option value="system">{t('跟随系统默认（不覆盖）')}</option>
              <option value="solo">{t('Solo 单 Agent 快速路径')}</option>
              <option value="team">{t('Team 多 Agent 协商')}</option>
            </select>
          </label>

          <label className="am-field" htmlFor="workspace-model-input">
            <span className="am-label">{t('绑定模型（留空使用系统默认）')}</span>
            <input
              id="workspace-model-input"
              data-testid="workspace-model-input"
              value={form.model}
              maxLength={120}
              placeholder={t('例如：doubao-seed-1-6 或 gpt-4o-mini')}
              onChange={(event) => setForm((current) => ({ ...current, model: event.target.value }))}
            />
          </label>

          <fieldset className="agent-bind-fieldset">
            <legend>{t('绑定 Agent（不勾选则使用系统默认集合）')}</legend>
            <div className="agent-checkbox-grid">
              {AGENT_OPTIONS.map((agent) => (
                <label key={agent.key} className={cn('agent-checkbox', form.enabledAgents.includes(agent.key) && 'agent-checkbox-active')}>
                  <input
                    type="checkbox"
                    data-testid={`workspace-agent-${agent.key}`}
                    checked={form.enabledAgents.includes(agent.key)}
                    onChange={() => toggleAgent(agent.key)}
                  />
                  <span className={`agent-avatar agent-${agent.key}`}>{agent.label[0]}</span>
                  <span>{agent.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {formError && <p className="field-error" role="alert">{formError}</p>}
        </div>
      </div>
    </Modal>
  );
}

function BadgeLite({ children }: { children: ReactNode }) {
  return <span className="badge badge-neutral workspace-default-badge">{children}</span>;
}
