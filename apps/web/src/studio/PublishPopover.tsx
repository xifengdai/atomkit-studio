import { useEffect, useRef, useState } from 'react';
import { Globe, CheckCircle2, AlertTriangle, XCircle, Loader2, Copy, ExternalLink, Settings2, Trash2 } from 'lucide-react';
import { usePublish, usePublishCheck, usePublishInfo, useUnpublish } from '../lib/queries';
import { useToast } from '../components/Toast';
import { copyText } from '../lib/format';
import type { PublishRequest } from '../lib/types';
import { useT } from '../i18n';

interface PublishPopoverProps {
  projectId: string;
  projectName: string;
  open: boolean;
  onClose: () => void;
}

export function PublishPopover({ projectId, projectName, open, onClose }: PublishPopoverProps) {
  const toast = useToast();
  const t = useT();
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const infoQuery = usePublishInfo(projectId);
  const checksQuery = usePublishCheck(projectId, open);
  const publishMutation = usePublish(projectId);
  const unpublishMutation = useUnpublish(projectId);
  const info = infoQuery.data;
  const publishResult = publishMutation.data;
  const publishedInfo = publishResult ?? info;

  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [title, setTitle] = useState(projectName);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('tool');
  const [visibility, setVisibility] = useState<'public' | 'private-link'>('public');
  const [showInDiscover, setShowInDiscover] = useState(true);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event: MouseEvent): void => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (open && info) {
      setSlug(info.slug ?? '');
      setSlugEdited(Boolean(info.slug));
      setTitle(info.title ?? projectName);
      setDescription(info.description ?? '');
      setCategory(info.category ?? 'tool');
      setVisibility((info.visibility as 'public' | 'private-link') ?? 'public');
      setShowInDiscover(info.showInDiscover ?? true);
    }
  }, [open, info, projectName]);

  useEffect(() => {
    if (open && !slugEdited && !slug && checksQuery.data?.slug) {
      setSlug(checksQuery.data.slug);
    }
  }, [open, slugEdited, slug, checksQuery.data?.slug]);

  if (!open) return null;

  const report = checksQuery.data;
  const checks = report?.checks ?? [];
  const effectiveSlug = slug.trim() || report?.slug || publishedInfo?.slug || '';
  const failed = report ? !report.canPublish : checks.some((check) => check.status === 'fail' || check.ok === false);
  const published = publishedInfo?.status === 'live' && Boolean(publishedInfo.slug ?? effectiveSlug);
  const publicUrl = effectiveSlug
    ? `${window.location.origin}/p/${effectiveSlug}`
    : publishedInfo?.publicUrl ?? publishedInfo?.url ?? '';

  async function handlePublish(): Promise<void> {
    const body: PublishRequest = {
      slug: slug.trim() || undefined,
      title: title.trim() || projectName,
      description: description.trim() || undefined,
      category,
      visibility,
      showInDiscover: visibility === 'public' ? showInDiscover : false,
    };
    try {
      const result = await publishMutation.mutateAsync(body);
      setSlug(result.slug ?? effectiveSlug);
      setSlugEdited(true);
      toast.success(published ? t('公开站点已更新') : t('应用已发布'));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('发布失败'));
    }
  }

  async function handleUnpublish(): Promise<void> {
    if (!window.confirm(t('下线公开站点？已有 Studio 项目和版本不会被删除。'))) return;
    try {
      await unpublishMutation.mutateAsync();
      toast.success(t('公开站点已下线'));
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('下线失败'));
    }
  }

  async function copyUrl(): Promise<void> {
    const ok = await copyText(publicUrl);
    toast[ok ? 'success' : 'error'](ok ? t('公开链接已复制') : t('复制失败'));
  }

  return (
    <div className="publish-popover" ref={popoverRef} role="dialog" aria-label={t('发布应用')}>
      <header className="publish-header">
        <span className={`publish-status-dot ${published ? 'live' : ''}`} />
        <div>
          <strong>{published ? t('已上线') : t('尚未发布')}</strong>
          <p>{published ? t('当前线上版本独立于工作稿，更新后才会改变。') : t('运行真实发布检查并创建公开 /p/:slug 链接。')}</p>
        </div>
      </header>

      {published && publicUrl && (
        <div className="publish-url-row">
          <Globe size={15} />
          <input readOnly value={publicUrl} aria-label={t('公开访问地址')} onFocus={(event) => event.target.select()} />
          <button type="button" className="icon-button" aria-label={t('复制公开链接')} onClick={() => void copyUrl()}><Copy size={15} /></button>
          <a className="icon-button" href={publicUrl} target="_blank" rel="noreferrer" aria-label={t('打开公开站点')}><ExternalLink size={15} /></a>
        </div>
      )}

      <div className="publish-form">
        <label className="form-field">
          <span>{t('Slug（/p/ 路径）')}</span>
          <input
            value={slug}
            onChange={(event) => {
              setSlug(event.target.value.toLowerCase());
              setSlugEdited(true);
            }}
            placeholder="my-demo-app"
            maxLength={30}
          />
        </label>
        <label className="form-field">
          <span>{t('标题')}</span>
          <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={80} />
        </label>
        <label className="form-field">
          <span>{t('描述')}</span>
          <textarea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={240} />
        </label>
        <div className="publish-form-grid">
          <label className="form-field">
            <span>{t('分类')}</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="tool">{t('工具 / 看板')}</option>
              <option value="landing">{t('落地页')}</option>
              <option value="website">{t('网站')}</option>
              <option value="game">{t('游戏')}</option>
              <option value="other">{t('其他')}</option>
            </select>
          </label>
          <label className="form-field">
            <span>{t('可见性')}</span>
            <select value={visibility} onChange={(event) => setVisibility(event.target.value as 'public' | 'private-link')}>
              <option value="public">{t('公开')}</option>
              <option value="private-link">{t('凭链接访问')}</option>
            </select>
          </label>
        </div>
        <label className="checkbox-field">
          <input type="checkbox" checked={showInDiscover && visibility === 'public'} disabled={visibility !== 'public'} onChange={(event) => setShowInDiscover(event.target.checked)} />
          <span>{t('在发现页展示（与公开链接访问相互独立）')}</span>
        </label>
        <label className="form-field domain-field">
          <span>{t('自定义域名')}</span>
          <input value="" disabled placeholder={t('Demo 未提供域名/SSL 管理')} />
          <small>{t('考试 Demo 固定使用同主机 /p/:slug；自定义域名属于生产化 P2 能力。')}</small>
        </label>
      </div>

      <div className="publish-checks">
        <div className="publish-checks-head"><Settings2 size={14} /><strong>{t('发布检查')}</strong>{checksQuery.isLoading && <Loader2 size={13} className="spinner" />}</div>
        {checks.length === 0 && !checksQuery.isLoading && <p className="publish-check-empty">{t('暂无检查结果，发布时服务端会再次校验。')}</p>}
        {checks.map((check) => {
          const tone = check.status === 'pass' || check.ok === true
            ? 'pass'
            : check.status === 'warn' || check.status === 'warning'
              ? 'warning'
              : 'fail';
          return (
            <div key={check.id} className={`publish-check publish-check-${tone}`}>
              {tone === 'pass' ? <CheckCircle2 size={15} /> : tone === 'warning' ? <AlertTriangle size={15} /> : <XCircle size={15} />}
              <span>{check.message}</span>
            </div>
          );
        })}
      </div>

      <footer className="publish-footer">
        {published && <button type="button" className="btn btn-danger-ghost btn-sm" disabled={unpublishMutation.isPending} onClick={() => void handleUnpublish()}><Trash2 size={14} /> {t('下线')}</button>}
        <div className="publish-footer-spacer" />
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>{t('关闭')}</button>
        <button type="button" className="btn btn-primary btn-sm" disabled={publishMutation.isPending || failed} onClick={() => void handlePublish()}>
          {publishMutation.isPending ? <Loader2 size={15} className="spinner" /> : <Globe size={15} />}
          {published ? t('更新站点') : t('发布')}
        </button>
      </footer>
      {failed && <p className="publish-failed-note">{t('存在失败检查，请先按提示修复；警告不会阻止发布。')}</p>}
    </div>
  );
}
