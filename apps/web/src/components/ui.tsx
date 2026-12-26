import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { cn } from '../lib/format';
import { useT } from '../i18n';

export function Spinner({ size = 18, className }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={cn('spinner', className)} aria-hidden="true" />;
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info'; className?: string }) {
  return <span className={cn('badge', `badge-${tone}`, className)}>{children}</span>;
}

interface StateViewProps {
  loading?: boolean;
  error?: unknown;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  onRetry?: () => void;
  children: ReactNode;
}

export function StateView({ loading, error, empty, emptyTitle, emptyDescription, onRetry, children }: StateViewProps) {
  const t = useT();
  if (loading) {
    return (
      <div className="state-view" role="status">
        <Spinner size={24} />
        <span>{t('正在加载…')}</span>
      </div>
    );
  }
  if (error) {
    const message = error instanceof Error ? error.message : t('加载失败，请稍后重试。');
    return (
      <div className="state-view state-error" role="alert">
        <AlertTriangle size={24} />
        <strong>{t('出现问题')}</strong>
        <p>{message}</p>
        {onRetry && <button type="button" className="btn btn-secondary" onClick={onRetry}>{t('重试')}</button>}
      </div>
    );
  }
  if (empty) {
    return (
      <div className="state-view state-empty">
        <strong>{emptyTitle ?? t('暂无内容')}</strong>
        {emptyDescription && <p>{emptyDescription}</p>}
      </div>
    );
  }
  return <>{children}</>;
}

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
}

export function Modal({ open, title, onClose, children, footer, width = 560 }: ModalProps) {
  const t = useT();
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  // Portal to <body>: a modal rendered inside a container with transform/filter
  // or backdrop-filter (e.g. the blurred AppShell rail) is otherwise constrained
  // by that ancestor's containing block and collapses to the ancestor's width.
  return createPortal(
    <div className="modal-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-label={title} style={{ width: `min(100%, ${width}px)`, maxWidth: width }}>
        <header className="modal-header">
          <h2>{title}</h2>
          <button type="button" className="icon-button" aria-label={t('关闭对话框')} onClick={onClose}><X size={18} /></button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </section>
    </div>,
    document.body,
  );
}

export function SkeletonLines({ rows = 4 }: { rows?: number }) {
  return (
    <div className="skeleton-lines" aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} style={{ width: `${88 - index * 13}%` }} />
      ))}
    </div>
  );
}

export function StatusDot({ tone = 'neutral', pulse = false }: { tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'primary'; pulse?: boolean }) {
  return <span className={cn('status-dot', `status-dot-${tone}`, pulse && 'status-dot-pulse')} aria-hidden="true" />;
}
