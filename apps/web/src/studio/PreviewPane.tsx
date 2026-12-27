import { useEffect, useMemo, useRef, useState } from 'react';
import { Monitor, Smartphone, RotateCw, Home, ExternalLink, MousePointer2, ChevronDown } from 'lucide-react';
import type { AppSpec, SelectionContext } from '../lib/types';
import type { SelectorPatch } from '../lib/spec';
import { updateSpecBySelector } from '../lib/spec';
import { AppRuntime } from '../runtime/AppRuntime';
import { VisualEditor } from './VisualEditor';
import { useT } from '../i18n';
import { GENERATED_CODE_IFRAME_SANDBOX } from '../lib/code-artifact';

interface PreviewPaneProps {
  projectId: string;
  spec: AppSpec;
  codePreviewUrl?: string;
  selection: SelectionContext | null;
  onSelectionChange: (selection: SelectionContext | null) => void;
  onPersistSpec: (spec: AppSpec) => void;
  onAsk: (prompt: string, selection: SelectionContext) => void;
}

export function PreviewPane({ projectId, spec, codePreviewUrl, selection, onSelectionChange, onPersistSpec, onAsk }: PreviewPaneProps) {
  const t = useT();
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [refreshKey, setRefreshKey] = useState(0);
  const [pageId, setPageId] = useState(spec.settings?.defaultPageId ?? spec.pages[0]?.id);
  const [visualEdit, setVisualEdit] = useState(false);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const persistTimer = useRef<number | null>(null);

  const pages = useMemo(() => spec.pages, [spec.pages]);
  const currentPage = pages.find((page) => page.id === pageId) ?? pages[0];
  const codeMode = Boolean(codePreviewUrl);

  useEffect(() => {
    setPageId(spec.settings?.defaultPageId ?? spec.pages[0]?.id);
  }, [spec.settings?.defaultPageId, spec.pages]);

  useEffect(() => () => {
    if (persistTimer.current) window.clearTimeout(persistTimer.current);
  }, []);

  function queuePersist(next: AppSpec): void {
    if (persistTimer.current) window.clearTimeout(persistTimer.current);
    persistTimer.current = window.setTimeout(() => onPersistSpec(next), 420);
  }

  function handlePatch(patch: SelectorPatch): void {
    if (!selection) return;
    const next = updateSpecBySelector(spec, selection, patch);
    queuePersist(next);
  }

  function refresh(): void {
    setRefreshKey((value) => value + 1);
  }

  function goHome(): void {
    setPageId(spec.settings?.defaultPageId ?? spec.pages[0]?.id);
    refresh();
  }

  return (
    <section className="preview-pane">
      <div className="preview-toolbar">
        <div className="preview-device-group segmented compact">
          <button type="button" aria-label={t('桌面预览')} className={device === 'desktop' ? 'active' : ''} onClick={() => setDevice('desktop')}><Monitor size={15} /></button>
          <button type="button" aria-label={t('手机预览')} className={device === 'mobile' ? 'active' : ''} onClick={() => setDevice('mobile')}><Smartphone size={15} /></button>
        </div>
        <button type="button" className="icon-button" aria-label={t('刷新预览')} onClick={refresh}><RotateCw size={15} /></button>
        <button type="button" className="icon-button" aria-label={t('回到首页')} onClick={goHome}><Home size={15} /></button>
        {!codeMode && (
          <label className="preview-page-select">
            <select value={currentPage?.id} onChange={(event) => { setPageId(event.target.value); refresh(); }} aria-label={t('选择页面')}>
              {pages.map((page) => <option key={page.id} value={page.id}>{page.name}</option>)}
            </select>
            <ChevronDown size={13} />
          </label>
        )}
        <div className="preview-address mono">{codeMode ? `/preview/${projectId} · React` : `/preview/${projectId}${currentPage && currentPage.path !== '/' ? currentPage.path : ''}`}</div>
        <div className="preview-toolbar-spacer" />
        {!codeMode && (
          <button
            type="button"
            className={visualEdit ? 'btn btn-primary btn-xs' : 'btn btn-secondary btn-xs'}
            onClick={() => setVisualEdit((value) => !value)}
            aria-pressed={visualEdit}
          >
            <MousePointer2 size={14} /> {t('可视化编辑')}
          </button>
        )}
        <a className="icon-button" href={`/preview/${projectId}`} target="_blank" rel="noreferrer" aria-label={t('在新标签打开预览')}><ExternalLink size={15} /></a>
      </div>

      <div className="preview-viewport" ref={viewportRef}>
        <div className={`preview-device-scroll preview-device-${device}`}>
          <div className={`preview-frame preview-frame-${device}`} ref={containerRef}>
            {codePreviewUrl ? (
              <iframe
                key={`${refreshKey}-${codePreviewUrl}`}
                className="generated-code-frame"
                data-testid="generated-code-frame"
                src={codePreviewUrl}
                title={t('生成代码预览')}
                sandbox={GENERATED_CODE_IFRAME_SANDBOX}
              />
            ) : (
              <AppRuntime
                key={`${refreshKey}-${currentPage?.id}`}
                spec={spec}
                scope={{ kind: 'project', projectId }}
                initialPageId={currentPage?.id}
                pageId={currentPage?.id}
                onNavigate={(nextPageId) => {
                  setPageId(nextPageId);
                  viewportRef.current?.scrollTo({ top: 0 });
                }}
                embedded
              />
            )}
          </div>
        </div>
        {visualEdit && !codeMode && (
          <VisualEditor
            viewportRef={viewportRef}
            containerRef={containerRef}
            spec={spec}
            selection={selection}
            onSelect={onSelectionChange}
            onPatch={handlePatch}
            onAsk={onAsk}
            onExit={() => setVisualEdit(false)}
          />
        )}
      </div>
    </section>
  );
}
