import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppSpec } from '../lib/types';
import { useT } from '../i18n';
import { useRuntimeNavigation } from './context';

interface RuntimeGlobalNavProps {
  spec: AppSpec;
  currentPageId: string;
}

export function RuntimeGlobalNav({ spec, currentPageId }: RuntimeGlobalNavProps) {
  const t = useT();
  const navigate = useRuntimeNavigation();
  const [menuOpen, setMenuOpen] = useState(false);
  const items = spec.navigation?.items ?? [];

  if (items.length === 0) return null;

  const brand = spec.navigation?.brand ?? spec.app.name;
  const homePageId = spec.settings?.defaultPageId ?? spec.pages[0]?.id;

  function go(pageId: string): void {
    navigate(pageId);
    setMenuOpen(false);
  }

  return (
    <div className="runtime-navbar-shell runtime-global-navbar-shell">
      <nav className="runtime-navbar" aria-label={t('应用导航')}>
        <button type="button" className="runtime-brand" onClick={() => homePageId && go(homePageId)}>
          <span className="runtime-brand-dot" />
          <span>{brand}</span>
        </button>
        <div className={`runtime-nav-links ${menuOpen ? 'is-open' : ''}`}>
          {items.map((item) => {
            const active = item.pageId === currentPageId;
            return (
              <button
                key={item.pageId}
                type="button"
                aria-current={active ? 'page' : undefined}
                className={active ? 'is-active' : undefined}
                onClick={() => go(item.pageId)}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="runtime-nav-toggle"
          aria-label={t('切换导航菜单')}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((value) => !value)}
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>
      </nav>
    </div>
  );
}
