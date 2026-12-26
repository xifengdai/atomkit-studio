import { useCallback, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { AppSpec } from '../lib/types';
import { getPage } from '../lib/spec';
import type { DataScope } from '../lib/queries';
import { useT } from '../i18n';
import { DataScopeProvider } from './DataControls';
import { RuntimeNavigationContext } from './context';
import { BlockRenderer } from './Blocks';
import { RuntimeGlobalNav } from './RuntimeGlobalNav';
import { AiAssistantDrawer } from './AiControls';

interface AppRuntimeProps {
  spec: AppSpec;
  scope: DataScope;
  initialPageId?: string;
  pageId?: string;
  onNavigate?: (pageId: string) => void;
  embedded?: boolean;
}

function radiusValue(radius?: number | string): string {
  if (typeof radius === 'number' && Number.isFinite(radius)) return `${radius}px`;
  switch (radius) {
    case 'none': return '0px';
    case 'sm': return '8px';
    case 'md': return '12px';
    case 'lg': return '16px';
    case 'xl': return '24px';
    default: return '18px';
  }
}

function fontValue(preset?: string): string {
  if (preset === 'serif') return 'Georgia, "Songti SC", serif';
  if (preset === 'mono') return 'ui-monospace, SFMono-Regular, Menlo, monospace';
  if (preset === 'rounded') return '"Avenir Next", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  return 'Inter, "PingFang SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif';
}

export function AppRuntime({
  spec,
  scope,
  initialPageId,
  pageId: controlledPageId,
  onNavigate,
  embedded = false,
}: AppRuntimeProps) {
  const t = useT();
  const [internalPageId, setInternalPageId] = useState<string>(
    initialPageId ?? spec.settings?.defaultPageId ?? spec.pages[0].id,
  );
  const isControlled = controlledPageId !== undefined;
  const activePageId = isControlled ? controlledPageId : internalPageId;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const page = useMemo(() => getPage(spec, activePageId), [spec, activePageId]);
  const hasNavbarBlock = page.blocks.some((block) => block.type === 'navbar');

  const navigate = useCallback((nextPageId: string) => {
    if (!spec.pages.some((item) => item.id === nextPageId)) return;

    if (!isControlled) setInternalPageId(nextPageId);
    onNavigate?.(nextPageId);

    requestAnimationFrame(() => {
      scrollRef.current?.closest('.preview-viewport')?.scrollTo({ top: 0, behavior: 'smooth' });
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      if (!embedded) window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }, [embedded, isControlled, onNavigate, spec.pages]);

  const themeStyle = {
    '--runtime-primary': spec.theme.colors.primary,
    '--runtime-accent': spec.theme.colors.accent ?? spec.theme.colors.primary,
    '--runtime-bg': spec.theme.colors.background ?? '#f8fafc',
    '--runtime-surface': spec.theme.colors.surface ?? '#ffffff',
    '--runtime-text': spec.theme.colors.text ?? '#0f172a',
    '--runtime-radius': radiusValue(spec.theme.radius),
    '--runtime-font': fontValue(spec.theme.fontPreset),
    fontFamily: 'var(--runtime-font)',
  } as CSSProperties;

  return (
    <DataScopeProvider scope={scope}>
      <RuntimeNavigationContext.Provider value={navigate}>
        <div ref={scrollRef} className={`app-runtime theme-${spec.theme.mode ?? 'light'} ${embedded ? 'app-runtime-embedded' : ''}`} style={themeStyle}>
          {!hasNavbarBlock && <RuntimeGlobalNav spec={spec} currentPageId={page.id} />}
          <div className="runtime-page" data-page-id={page.id} data-page-path={page.path}>
            {page.blocks.map((block) => <BlockRenderer key={block.id} block={block} spec={spec} />)}
          </div>
          {spec.settings?.showAttribution !== false && (
            <div className="runtime-attribution">{t('AtomKit Demo Runtime · 数据保存在当前演示数据库')}</div>
          )}
        </div>
        <AiAssistantDrawer spec={spec} embedded={embedded} />
      </RuntimeNavigationContext.Provider>
    </DataScopeProvider>
  );
}
