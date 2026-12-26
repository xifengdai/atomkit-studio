import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type RefObject } from 'react';
import { MousePointer2, X, Send, Palette } from 'lucide-react';
import type { AppSpec, SelectionContext, VisualBlockStyle } from '../lib/types';
import { selectorLabelFromElement, type SelectorPatch } from '../lib/spec';
import { useT } from '../i18n';

interface RectState {
  top: number;
  left: number;
  width: number;
  height: number;
  label: string;
}

interface VisualEditorProps {
  viewportRef: RefObject<HTMLDivElement | null>;
  containerRef: RefObject<HTMLDivElement | null>;
  spec: AppSpec;
  selection: SelectionContext | null;
  onSelect: (selection: SelectionContext | null) => void;
  onPatch: (patch: SelectorPatch) => void;
  onAsk: (prompt: string, selection: SelectionContext) => void;
  onExit: () => void;
}

const SHADOWS = ['none', 'sm', 'md', 'lg'] as const;

const SHADOW_LABELS: Record<string, string> = {
  none: '无阴影',
  sm: '小阴影',
  md: '中阴影',
  lg: '大阴影',
};

const FLOW_LABELS: Record<string, string> = {
  horizontal: '水平排列',
  vertical: '垂直排列',
};

export function VisualEditor({ viewportRef, containerRef, selection, onSelect, onPatch, onAsk, onExit }: VisualEditorProps) {
  const t = useT();
  const [hoverRect, setHoverRect] = useState<RectState | null>(null);
  const [selectedRect, setSelectedRect] = useState<RectState | null>(null);
  const [ask, setAsk] = useState('');
  const [, setTick] = useState(0);
  const askRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const viewport = viewportRef.current;
    if (!container || !viewport) return undefined;

    const toRect = (element: Element): RectState => {
      const rect = element.getBoundingClientRect();
      const base = viewport.getBoundingClientRect();
      return {
        top: rect.top - base.top + viewport.scrollTop,
        left: rect.left - base.left + viewport.scrollLeft,
        width: rect.width,
        height: rect.height,
        label: element.getAttribute('data-field-path') ?? element.getAttribute('data-block-type') ?? element.getAttribute('data-block-id') ?? 'element',
      };
    };

    const onMouseOver = (event: MouseEvent): void => {
      const target = event.target as Element | null;
      const matched = target?.closest?.('[data-block-id]') as HTMLElement | null;
      if (matched && container.contains(matched)) setHoverRect(toRect(matched));
    };
    const onMouseLeave = (): void => setHoverRect(null);
    const onClick = (event: MouseEvent): void => {
      const target = event.target as Element | null;
      const matched = target?.closest?.('[data-field-path],[data-block-id]') as HTMLElement | null;
      if (!matched || !container.contains(matched)) return;
      event.preventDefault();
      event.stopPropagation();
      onSelect(selectorLabelFromElement(matched));
      setSelectedRect(toRect(matched.closest('[data-block-id]') as HTMLElement));
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onExit();
    };
    const onReposition = (): void => {
      setTick((value) => value + 1);
      if (selection?.blockId) {
        const element = container.querySelector(`[data-block-id="${CSS.escape(selection.blockId)}"]`);
        if (element) setSelectedRect(toRect(element));
      }
    };

    container.addEventListener('mouseover', onMouseOver, true);
    container.addEventListener('mouseleave', onMouseLeave, true);
    container.addEventListener('click', onClick, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onReposition);
    const scrollContainer = viewport.querySelector('.preview-device-scroll');
    scrollContainer?.addEventListener('scroll', onReposition, { passive: true });
    return () => {
      container.removeEventListener('mouseover', onMouseOver, true);
      container.removeEventListener('mouseleave', onMouseLeave, true);
      container.removeEventListener('click', onClick, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onReposition);
      scrollContainer?.removeEventListener('scroll', onReposition);
    };
  }, [containerRef, viewportRef, onSelect, onExit, selection?.blockId]);

  useEffect(() => {
    if (!selection?.blockId || !containerRef.current || !viewportRef.current) {
      setSelectedRect(null);
      return;
    }
    const element = containerRef.current.querySelector(`[data-block-id="${CSS.escape(selection.blockId)}"]`);
    const viewport = viewportRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const base = viewport.getBoundingClientRect();
    setSelectedRect({
      top: rect.top - base.top + viewport.scrollTop,
      left: rect.left - base.left + viewport.scrollLeft,
      width: rect.width,
      height: rect.height,
      label: selection.selectorLabel ?? selection.fieldPath ?? selection.blockId,
    });
  }, [selection, containerRef, viewportRef]);

  function submitAsk(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (!ask.trim() || !selection) return;
    onAsk(ask.trim(), selection);
    setAsk('');
    askRef.current?.blur();
  }

  function patchVisual(patch: Partial<VisualBlockStyle>): void {
    if (!selection?.blockId) return;
    onPatch({ visual: patch });
  }

  const popoverStyle = selectedRect ? {
    top: Math.min(Math.max(12, selectedRect.top + selectedRect.height + 10), 9999),
    left: Math.min(Math.max(12, selectedRect.left), Math.max(12, (viewportRef.current?.clientWidth ?? 360) - 300)),
    width: 286,
  } : undefined;

  return (
    <div className="visual-editor-layer" aria-label={t('可视化编辑器')}>
      {hoverRect && (!selectedRect || hoverRect.label !== selectedRect.label) && (
        <div className="visual-outline visual-outline-hover" style={rectStyle(hoverRect)}>
          <span>{hoverRect.label}</span>
        </div>
      )}
      {selectedRect && (
        <div className="visual-outline visual-outline-selected" style={rectStyle(selectedRect)}>
          <span><MousePointer2 size={12} /> {selectedRect.label}</span>
        </div>
      )}

      {selection && selectedRect && (
        <div className="visual-popover" style={popoverStyle} role="dialog" aria-label={t('元素样式')}>
          <header>
            <Palette size={15} />
            <strong>{selection.selectorLabel ?? selection.blockId}</strong>
            <button type="button" className="icon-button" aria-label={t('关闭样式面板')} onClick={() => onSelect(null)}><X size={14} /></button>
          </header>
          <form className="visual-ask" onSubmit={submitAsk}>
            <input ref={askRef} value={ask} onChange={(event) => setAsk(event.target.value)} placeholder={t('让 AtomKit 修改…')} />
            <button type="submit" className="icon-button primary" aria-label={t('发送修改请求')} disabled={!ask.trim()}><Send size={14} /></button>
          </form>
          <label className="visual-control">
            <span>{t('圆角')}</span>
            <select defaultValue="12" onChange={(event) => patchVisual({ radius: Number(event.target.value) })}>
              <option value="0">0</option><option value="8">8</option><option value="12">12</option><option value="16">16</option><option value="24">24</option>
            </select>
          </label>
          <label className="visual-control">
            <span>{t('排列方向')}</span>
            <select defaultValue="horizontal" onChange={(event) => patchVisual({ flow: event.target.value as VisualBlockStyle['flow'] })}>
              <option value="horizontal">{t(FLOW_LABELS.horizontal)}</option>
              <option value="vertical">{t(FLOW_LABELS.vertical)}</option>
            </select>
          </label>
          <div className="visual-control">
            <span>{t('背景')}</span>
            <div className="color-row">
              <input type="color" aria-label={t('背景颜色')} defaultValue="#ffffff" onChange={(event) => patchVisual({ background: event.target.value })} />
              <button type="button" className="btn btn-secondary btn-xs" onClick={() => patchVisual({ background: 'transparent' })}>{t('透明')}</button>
            </div>
          </div>
          <label className="visual-control">
            <span>{t('阴影')}</span>
            <select defaultValue="md" onChange={(event) => patchVisual({ shadow: event.target.value as VisualBlockStyle['shadow'] })}>
              {SHADOWS.map((shadow) => <option key={shadow} value={shadow}>{t(SHADOW_LABELS[shadow])}</option>)}
            </select>
          </label>
          <p className="visual-hint">{t('控件通过不可变 AppSpec Patch 保存；复杂改动会携带 Selector 交给 Agent。')}</p>
        </div>
      )}

      <div className="visual-bottom-bar">
        <MousePointer2 size={15} />
        <span>{t('点击选择区块或字段 · Esc 退出')}</span>
        <button type="button" className="btn btn-secondary btn-xs" onClick={onExit}><X size={13} /> {t('退出')}</button>
      </div>
    </div>
  );
}

function rectStyle(rect: RectState): CSSProperties {
  return { top: rect.top, left: rect.left, width: rect.width, height: rect.height };
}
