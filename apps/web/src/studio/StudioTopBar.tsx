import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  History,
  Eye,
  Code2,
  Database,
  Users,
  Share2,
  Rocket,
  Cpu,
  WifiOff,
  PanelLeft,
  ChevronDown,
  ExternalLink,
  Download,
  Link2,
  Check,
} from 'lucide-react';
import { useUpdateProject } from '../lib/queries';
import { useToast } from '../components/Toast';
import { copyText, cn } from '../lib/format';
import type { Project, Run } from '../lib/types';
import { PublishPopover } from './PublishPopover';
import { ProviderPopover } from './ProviderPopover';
import { useT } from '../i18n';

export type StudioPanel = 'preview' | 'code' | 'data';

interface StudioTopBarProps {
  project: Project;
  panel: StudioPanel;
  onPanelChange: (panel: StudioPanel) => void;
  onOpenHistory: () => void;
  historyOpen: boolean;
  follow: boolean;
  onToggleFollow: () => void;
  onToggleLeft: () => void;
  activeRun?: Run | null;
  providerLabel?: string;
  providerOffline?: boolean;
  onExport: () => void;
}

export function StudioTopBar({
  project,
  panel,
  onPanelChange,
  onOpenHistory,
  historyOpen,
  follow,
  onToggleFollow,
  onToggleLeft,
  activeRun,
  providerLabel,
  providerOffline,
  onExport,
}: StudioTopBarProps) {
  const toast = useToast();
  const t = useT();
  const updateProject = useUpdateProject(project.id);
  const [name, setName] = useState(project.name);
  const [publishOpen, setPublishOpen] = useState(false);
  const [providerOpen, setProviderOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const moreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => setName(project.name), [project.name]);
  useEffect(() => {
    if (!moreOpen) return undefined;
    const onDown = (event: MouseEvent): void => {
      if (moreRef.current && !moreRef.current.contains(event.target as Node)) setMoreOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [moreOpen]);

  async function commitName(): Promise<void> {
    const next = name.trim();
    if (!next || next === project.name) {
      setName(project.name);
      return;
    }
    try {
      await updateProject.mutateAsync({ name: next });
      toast.success(t('项目名称已保存'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('重命名失败'));
      setName(project.name);
    }
  }

  async function copyStudioLink(): Promise<void> {
    const url = `${window.location.origin}/projects/${project.id}`;
    const ok = await copyText(url);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
      toast.success(t('Studio 链接已复制'));
    } else {
      toast.error(t('复制失败'));
    }
  }

  const followLabel = t('跟随 Agent：自动滚动并突出 Agent 新进展');
  const shareLabel = copied ? t('已复制：Studio 链接已复制') : t('分享 — 复制 Studio 链接');
  const providerLabelParts = [
    providerLabel ?? t('服务商'),
    activeRun?.totalTokens ? `${activeRun.totalTokens} tokens` : null,
    t('Provider 状态与设置'),
  ].filter((part): part is string => Boolean(part));
  const providerAriaLabel = providerLabelParts.join(' — ');

  return (
    <header className="studio-topbar">
      <div className="topbar-left">
        <button type="button" className="icon-button topbar-collapse" aria-label={t('折叠聊天面板')} onClick={onToggleLeft}><PanelLeft size={17} /></button>
        <Link to="/dashboard" className="topbar-brand" aria-label={t('AtomKit — 返回首页')}><span className="brand-mark brand-mark-sm"><Sparkles size={16} /></span><span className="topbar-brand-text">AtomKit</span></Link>
        <div className="project-name-wrap">
          <input
            className="project-name-input"
            value={name}
            aria-label={t('项目名称')}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => void commitName()}
            onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
            maxLength={80}
          />
          <ChevronDown size={13} className="project-name-chevron" />
        </div>
        <button type="button" className={cn('topbar-icon-button', historyOpen && 'active')} onClick={onOpenHistory} aria-label={t('版本历史')}>
          <History size={17} /><span>{t('历史')}</span>
        </button>
      </div>

      <nav className="topbar-center segmented compact" aria-label={t('工作区模式')}>
        <button type="button" className={panel === 'preview' ? 'active' : ''} onClick={() => onPanelChange('preview')}><Eye size={15} /> {t('预览')}</button>
        <button type="button" className={panel === 'code' ? 'active' : ''} onClick={() => onPanelChange('code')}><Code2 size={15} /> {t('代码')}</button>
        <button type="button" className={panel === 'data' ? 'active' : ''} onClick={() => onPanelChange('data')}><Database size={15} /> {t('数据')}</button>
      </nav>

      <div className="topbar-right">
        <button
          type="button"
          className={cn('follow-button', follow && 'following')}
          onClick={onToggleFollow}
          aria-pressed={follow}
          aria-label={followLabel}
          title={followLabel}
        >
          <Users size={15} /><span>{follow ? t('跟随中') : t('未跟随')}</span>
        </button>
        <button
          type="button"
          className={cn('provider-trigger', providerOffline && 'offline')}
          onClick={() => { setProviderOpen((value) => !value); setPublishOpen(false); }}
          aria-label={providerAriaLabel}
          title={providerLabel ?? t('服务商')}
        >
          {providerOffline ? <WifiOff size={15} /> : <Cpu size={15} />}
          <span>{providerLabel ?? t('服务商')}</span>
          {activeRun?.totalTokens ? <em>{activeRun.totalTokens} tok</em> : null}
        </button>
        <button
          type="button"
          className="topbar-action"
          onClick={() => void copyStudioLink()}
          aria-label={shareLabel}
          title={copied ? t('已复制') : t('分享')}
        >
          {copied ? <Check size={15} /> : <Share2 size={15} />}<span>{copied ? t('已复制') : t('分享')}</span>
        </button>
        <button
          type="button"
          className="topbar-action upgrade"
          onClick={() => { setProviderOpen(true); setPublishOpen(false); }}
          aria-label={t('演示方案与 Provider 设置')}
          title={t('演示方案与 Provider 设置')}
        >
          <Rocket size={15} /><span>{t('演示方案')}</span>
        </button>
        <div className="more-wrap" ref={moreRef}>
          <button type="button" className="icon-button" aria-label={t('更多操作')} aria-expanded={moreOpen} onClick={() => setMoreOpen((value) => !value)}><ChevronDown size={17} /></button>
          {moreOpen && (
            <div className="topbar-menu" role="menu">
              <a role="menuitem" href={`/preview/${project.id}`} target="_blank" rel="noreferrer"><ExternalLink size={15} /> {t('打开完整预览')}</a>
              <button type="button" role="menuitem" onClick={onExport}><Download size={15} /> {t('导出 AppSpec JSON')}</button>
              <button type="button" role="menuitem" onClick={() => void copyStudioLink()}><Link2 size={15} /> {t('复制 Studio 链接')}</button>
              <Link role="menuitem" to="/settings/account"><Cpu size={15} /> {t('Provider 设置')}</Link>
            </div>
          )}
        </div>
        <button type="button" className="btn btn-primary btn-sm publish-trigger" onClick={() => { setPublishOpen((value) => !value); setProviderOpen(false); }}>
          <Rocket size={15} /> {t('发布')}
        </button>
      </div>

      <PublishPopover projectId={project.id} projectName={project.name} open={publishOpen} onClose={() => setPublishOpen(false)} />
      <ProviderPopover open={providerOpen} run={activeRun} onClose={() => setProviderOpen(false)} />
    </header>
  );
}
