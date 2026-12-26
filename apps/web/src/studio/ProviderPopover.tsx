import { useEffect, useRef } from 'react';
import { Cpu, WifiOff, Coins, Settings } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useProviderStatus } from '../lib/queries';
import type { Run } from '../lib/types';
import {
  providerEffectiveEngine,
  providerEffectiveLabel,
  runEffectiveEngine,
  runEffectiveLabel,
  runIsSingleAgent,
  runUsesLocalAgents,
  runUsesOfflineEngine,
  providerUsesLocalAgents,
} from '../lib/provider';
import { useT } from '../i18n';
import { providerSourceLabel } from './event-labels';

interface ProviderPopoverProps {
  open: boolean;
  run?: Run | null;
  onClose: () => void;
}

export function ProviderPopover({ open, run, onClose }: ProviderPopoverProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const t = useT();
  const statusQuery = useProviderStatus();
  const provider = statusQuery.data;

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event: MouseEvent): void => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open, onClose]);

  if (!open) return null;
  const offline = run ? runUsesOfflineEngine(run, provider) : providerUsesLocalAgents(provider);
  const effectiveEngine = run ? runEffectiveEngine(run, provider) : providerEffectiveEngine(provider);
  const effectiveLabel = run ? runEffectiveLabel(run, provider) : providerEffectiveLabel(provider);
  const singleAgent = runIsSingleAgent(run);
  const runLocal = run ? runUsesLocalAgents(run) : false;

  return (
    <div className="provider-popover" ref={ref} role="dialog" aria-label={t('Provider 与用量')}>
      <header>
        <span className={`provider-popover-icon ${offline ? 'offline' : ''}`}>{offline ? <WifiOff size={18} /> : <Cpu size={18} />}</span>
        <div>
          <strong>{effectiveLabel}</strong>
          <p>{provider?.label ?? t('Provider 状态')} · {providerSourceLabel(provider?.source) || t('检测中')} · {effectiveEngine}</p>
        </div>
      </header>
      <dl>
        <div><dt>{t('执行方式')}</dt><dd>{effectiveEngine}{singleAgent ? t(' · Solo 快速路径') : runLocal ? t(' · 持久化协商') : ''}</dd></div>
        <div><dt>{t('协议')}</dt><dd>{provider?.protocol ?? '—'}</dd></div>
        <div><dt>{t('接口地址（Base URL）')}</dt><dd className="mono small">{provider?.baseUrl ?? '—'}</dd></div>
        <div><dt>{t('已配置模型')}</dt><dd>{provider?.model ?? 'deterministic-local'}</dd></div>
        <div><dt>{t('密钥')}</dt><dd>{provider?.keyConfigured ? `${t('已配置')}${provider.keyHint ? ` · ${provider.keyHint}` : ''}` : t('未配置')}</dd></div>
      </dl>
      {provider?.message && <p className="provider-status-message">{provider.message}</p>}
      <section className="usage-box">
        <div className="usage-title"><Coins size={15} /><strong>{t('本次 Run 用量（真实 Provider 返回时显示）')}</strong></div>
        <div className="usage-grid">
          <span>{t('提示 Token')}<strong>{run?.promptTokens ?? '—'}</strong></span>
          <span>{t('补全 Token')}<strong>{run?.completionTokens ?? '—'}</strong></span>
          <span>{t('合计 Token')}<strong>{run?.totalTokens ?? '—'}</strong></span>
        </div>
        <p>{t('Demo 不显示伪造的 Atoms Credits；离线规则 Agent 不产生模型 Token 费用。服务端可配置并发、每 IP 速率和单 Run Token 预算。')}</p>
      </section>
      <footer>
        <Link className="btn btn-secondary btn-sm" to="/settings/account"><Settings size={14} /> {t('Provider 设置')}</Link>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>{t('关闭')}</button>
      </footer>
    </div>
  );
}
