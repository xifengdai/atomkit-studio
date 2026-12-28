import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Plus, Star, FolderOpen, Copy, Pencil, Trash2, MoreHorizontal, FolderKanban } from 'lucide-react';
import { useDeleteProject, useProjects, useUpdateProject } from '../lib/queries';
import { useToast } from '../components/Toast';
import { Modal, StateView } from '../components/ui';
import { copyText, formatRelativeTime, gradientFor } from '../lib/format';
import type { Project } from '../lib/types';
import { useT } from '../i18n';

/** Presentation-only Chinese labels for persisted project status values. */
const PROJECT_STATUS_LABELS: Record<string, string> = {
  active: '进行中',
  draft: '草稿',
  archived: '已归档',
  generating: '生成中',
  ready: '就绪',
  failed: '失败',
};

function projectStatusLabel(status: string | null | undefined): string {
  const raw = status ?? 'draft';
  return PROJECT_STATUS_LABELS[raw] ?? raw;
}

export function ProjectsPage() {
  const [filter, setFilter] = useState<'all' | 'starred'>('all');
  const [query, setQuery] = useState('');
  const projectsQuery = useProjects(filter, query);
  const updateProject = useUpdateProject();
  const deleteProject = useDeleteProject();
  const toast = useToast();
  const t = useT();
  const [renameTarget, setRenameTarget] = useState<Project | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);

  const projects = useMemo(() => projectsQuery.data ?? [], [projectsQuery.data]);

  async function handleCopyLink(project: Project): Promise<void> {
    const url = `${window.location.origin}/projects/${project.id}`;
    const ok = await copyText(url);
    toast[ok ? 'success' : 'error'](ok ? t('Studio 链接已复制') : t('复制失败，请从地址栏复制'));
    setMenuFor(null);
  }

  async function toggleStar(project: Project): Promise<void> {
    try {
      await updateProject.mutateAsync({ id: project.id, starred: !project.starred } as Partial<Project>);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('更新收藏失败'));
    }
  }

  function requestDelete(project: Project): void {
    setMenuFor(null);
    setDeleteTarget(project);
  }

  async function confirmDelete(): Promise<void> {
    if (!deleteTarget) return;
    try {
      await deleteProject.mutateAsync(deleteTarget.id);
      toast.success(t('项目已删除'));
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('删除失败'));
    }
  }

  async function submitRename(): Promise<void> {
    if (!renameTarget || renameValue.trim().length < 1) return;
    try {
      await updateProject.mutateAsync({ id: renameTarget.id, name: renameValue.trim() } as Partial<Project>);
      toast.success(t('项目已重命名'));
      setRenameTarget(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('重命名失败'));
    }
  }

  return (
    <div className="page-container secondary-page">
      <header className="page-header">
        <div>
          <span className="page-eyebrow">{t('工作区 · 本地演示工作区')}</span>
          <h1>{t('我的项目')}</h1>
          <p>{t('继续编辑、发布、收藏或删除你的 AtomKit 应用。刷新后项目仍保留在服务端 SQLite 中。')}</p>
        </div>
        <Link to="/dashboard" className="btn btn-primary"><Plus size={17} /> {t('新建项目')}</Link>
      </header>

      <div className="resource-toolbar">
        <div className="segmented">
          <button type="button" className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>{t('全部')}</button>
          <button type="button" className={filter === 'starred' ? 'active' : ''} onClick={() => setFilter('starred')}><Star size={14} /> {t('已加星标')}</button>
        </div>
        <label className="search-input">
          <Search size={16} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('搜索项目名称或需求')} aria-label={t('搜索项目')} />
        </label>
      </div>

      <StateView
        loading={projectsQuery.isLoading}
        error={projectsQuery.error}
        empty={projects.length === 0}
        emptyTitle={query ? t('没有匹配的项目') : t('还没有项目')}
        emptyDescription={query ? t('尝试更换关键词。') : t('从首页选择一个示例，几分钟即可生成可交互应用。')}
        onRetry={() => void projectsQuery.refetch()}
      >
        <div className="project-grid">
          {projects.map((project) => (
            <article key={project.id} className="project-card resource-card">
              <Link to={`/projects/${project.id}`} className="project-open-link" aria-label={t('打开 {name}', { name: project.name })}>
                <span className="resource-cover project-cover" style={{ background: gradientFor(project.name) }}>
                  <FolderKanban size={28} />
                  <span className={`project-status status-pill status-${project.status ?? 'draft'}`}>{t(projectStatusLabel(project.status))}</span>
                </span>
              </Link>
              <div className="resource-card-body">
                <div className="resource-title-row">
                  <Link to={`/projects/${project.id}`}><h2>{project.name}</h2></Link>
                  <div className="card-menu-wrap">
                    <button type="button" className="icon-button" aria-label={t('项目操作')} aria-expanded={menuFor === project.id} onClick={() => setMenuFor(menuFor === project.id ? null : project.id)}>
                      <MoreHorizontal size={18} />
                    </button>
                    {menuFor === project.id && (
                      <div className="card-menu" role="menu">
                        <Link to={`/projects/${project.id}`} role="menuitem"><FolderOpen size={15} /> {t('打开')}</Link>
                        <button type="button" role="menuitem" onClick={() => void handleCopyLink(project)}><Copy size={15} /> {t('复制 Studio 链接')}</button>
                        <button type="button" role="menuitem" onClick={() => { setRenameTarget(project); setRenameValue(project.name); setMenuFor(null); }}><Pencil size={15} /> {t('重命名')}</button>
                        <button type="button" role="menuitem" onClick={() => void toggleStar(project)}><Star size={15} /> {project.starred ? t('取消星标') : t('加星标')}</button>
                        <button type="button" role="menuitem" className="danger" onClick={() => requestDelete(project)}><Trash2 size={15} /> {t('删除')}</button>
                      </div>
                    )}
                  </div>
                </div>
                <p>{project.prompt ?? project.initialPrompt ?? t('未记录初始需求')}</p>
                <div className="resource-meta-row">
                  <button type="button" className={`star-button ${project.starred ? 'starred' : ''}`} onClick={() => void toggleStar(project)} aria-label={project.starred ? t('取消收藏') : t('收藏')}>
                    <Star size={15} fill={project.starred ? 'currentColor' : 'none'} />
                  </button>
                  <span>{t('更新于 {time}', { time: formatRelativeTime(project.updatedAt) })}</span>
                  {project.publish?.slug && <Link className="live-link" to={`/p/${project.publish.slug}`}>{t('线上')} /p/{project.publish.slug}</Link>}
                  <button
                    type="button"
                    className="project-card-delete"
                    onClick={() => requestDelete(project)}
                    aria-label={t('删除项目 {name}', { name: project.name })}
                    title={t('删除项目')}
                  >
                    <Trash2 size={14} /> {t('删除')}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </StateView>

      <Modal open={Boolean(deleteTarget)} title={t('删除项目')} onClose={() => setDeleteTarget(null)} footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={() => setDeleteTarget(null)}>{t('取消')}</button>
          <button type="button" className="btn btn-danger" data-testid="confirm-delete-project" disabled={deleteProject.isPending} onClick={() => void confirmDelete()}>
            <Trash2 size={15} /> {deleteProject.isPending ? t('删除中…') : t('确认删除')}
          </button>
        </>
      }>
        <p className="confirm-delete-text">
          {t('确定删除项目 “{name}” 吗？其版本、记录与公开链接将一并删除，且不可恢复。', { name: deleteTarget?.name ?? '' })}
        </p>
      </Modal>

      <Modal open={Boolean(renameTarget)} title={t('重命名项目')} onClose={() => setRenameTarget(null)} footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={() => setRenameTarget(null)}>{t('取消')}</button>
          <button type="button" className="btn btn-primary" disabled={renameValue.trim().length < 1 || updateProject.isPending} onClick={() => void submitRename()}>{t('保存')}</button>
        </>
      }>
        <label className="form-field">
          <span>{t('项目名称')}</span>
          <input value={renameValue} onChange={(event) => setRenameValue(event.target.value)} maxLength={80} />
        </label>
      </Modal>
    </div>
  );
}
