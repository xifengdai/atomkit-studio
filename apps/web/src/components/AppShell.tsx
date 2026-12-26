import { NavLink, Link, Outlet, useLocation } from 'react-router-dom';
import {
  Home,
  Compass,
  FolderKanban,
  LayoutTemplate,
  Workflow,
  Settings,
  Sparkles,
  WifiOff,
  Cpu,
} from 'lucide-react';
import { useProviderStatus } from '../lib/queries';
import { cn } from '../lib/format';
import { providerEffectiveEngine, providerEffectiveLabel, providerUsesLocalAgents } from '../lib/provider';
import { useT } from '../i18n';
import { StatusDot } from './ui';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';

const NAV_ITEMS = [
  { to: '/dashboard', label: '首页', icon: Home },
  { to: '/discover', label: '发现', icon: Compass },
  { to: '/my-projects', label: '项目', icon: FolderKanban },
  { to: '/templates', label: '模板', icon: LayoutTemplate },
  { to: '/automations', label: '自动化', icon: Workflow },
  { to: '/settings/account', label: '设置', icon: Settings },
];

export function AppShell() {
  const location = useLocation();
  const providerQuery = useProviderStatus();
  const provider = providerQuery.data;
  const offline = providerUsesLocalAgents(provider);
  const t = useT();

  return (
    <div className="app-shell">
      <aside className="shell-rail" aria-label={t('主导航')}>
        <Link to="/dashboard" className="rail-brand" aria-label={t('AtomKit 首页')}>
          <span className="brand-mark"><Sparkles size={19} /></span>
          <span className="rail-brand-text">AtomKit</span>
        </Link>

        <nav className="rail-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => cn('rail-link', isActive && 'rail-link-active')}
                title={t(item.label)}
              >
                <Icon size={19} />
                <span>{t(item.label)}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="rail-bottom">
          <Link to="/settings/account" className="provider-mini" title={provider?.message ?? provider?.label ?? t('Provider 状态')}>
            <span className="provider-mini-icon">
              {offline ? <WifiOff size={15} /> : <Cpu size={15} />}
            </span>
            <span className="provider-mini-text">
              <strong>{providerEffectiveLabel(provider)}</strong>
              <small>{providerEffectiveEngine(provider)} · {provider?.model ?? t('检测中')}</small>
            </span>
            <StatusDot tone={providerQuery.isError ? 'danger' : offline ? 'warning' : 'success'} pulse={providerQuery.isLoading} />
          </Link>
          <WorkspaceSwitcher />
        </div>
      </aside>

      <main className="shell-main" key={location.pathname}>
        <Outlet />
      </main>
    </div>
  );
}
