import { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Cpu, KeyRound, PlugZap, ShieldCheck, User, CheckCircle2, XCircle, Loader2, Languages, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { useAgentSkills, useProviderPresets, useProviderStatus } from '../lib/queries';
import { PROCESS_ROLE_LABELS } from '../studio/event-labels';
import { useToast } from '../components/Toast';
import { Badge, StateView } from '../components/ui';
import type { ProviderTestResult } from '../lib/types';
import { providerEffectiveEngine, providerEffectiveLabel } from '../lib/provider';
import { useI18n } from '../i18n';

const ENV_ROWS = [
  ['MODEL_PROVIDER', 'ark-agent-plan'],
  ['ARK_BASE_URL', 'https://ark.cn-beijing.volces.com/api/plan/v3'],
  ['ARK_MODEL', 'ark-code-latest'],
  ['ARK_API_KEY', '仅服务端环境变量；不要提交真实 Key'],
  ['MULTI_AGENT_MODE', 'auto | real | deterministic'],
  ['PROVIDER_ALLOW_BROWSER_KEY', 'true'],
  ['PROVIDER_CREDENTIAL_TTL_MS', '1800000'],
];

const BYOK_STORAGE_KEY = 'atomkit.byok.testKey';
const BROWSER_KEY_TTL_MS = 12 * 60 * 60 * 1000;

interface StoredBrowserKey {
  apiKey: string;
  savedAt: number;
  expiresAt: number;
}

function readStoredBrowserKey(): string {
  try {
    const raw = localStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return '';
    const stored = JSON.parse(raw) as Partial<StoredBrowserKey>;
    if (
      typeof stored.apiKey === 'string'
      && typeof stored.expiresAt === 'number'
      && stored.expiresAt > Date.now()
    ) {
      return stored.apiKey;
    }
    localStorage.removeItem(BYOK_STORAGE_KEY);
  } catch {
    localStorage.removeItem(BYOK_STORAGE_KEY);
  }
  return '';
}

export function SettingsPage() {
  const toast = useToast();
  const { t, language, setLanguage } = useI18n();
  const statusQuery = useProviderStatus();
  const presetsQuery = useProviderPresets();
  const skillsQuery = useAgentSkills();
  const provider = statusQuery.data;

  const [kind, setKind] = useState('ark-agent-plan');
  const [baseUrl, setBaseUrl] = useState('https://ark.cn-beijing.volces.com/api/plan/v3');
  const [model, setModel] = useState('ark-code-latest');
  const [apiKey, setApiKey] = useState('');
  const [remember, setRemember] = useState(false);
  const [displayName, setDisplayName] = useState('本地评审员');

  useEffect(() => {
    const savedKey = readStoredBrowserKey();
    if (savedKey) {
      setApiKey(savedKey);
      setRemember(true);
    }

    try {
      const savedProfile = localStorage.getItem('atomkit.profile');
      if (savedProfile) setDisplayName(JSON.parse(savedProfile).displayName ?? '本地评审员');
    } catch {
      // Browser storage is optional; invalid JSON is ignored.
    }
  }, []);

  useEffect(() => {
    if (!remember) {
      localStorage.removeItem(BYOK_STORAGE_KEY);
      return;
    }
    if (!apiKey) return;

    const record: StoredBrowserKey = {
      apiKey,
      savedAt: Date.now(),
      expiresAt: Date.now() + BROWSER_KEY_TTL_MS,
    };
    localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(record));
  }, [remember, apiKey]);

  const testMutation = useMutation<ProviderTestResult, Error, void>({
    mutationFn: () => api.testProvider({ kind, baseUrl, model, apiKey: apiKey || undefined }),
    onSuccess: (result) => toast[result.ok ? 'success' : 'error'](result.message),
    onError: (error) => toast.error(error.message),
  });

  function applyPreset(presetId: string): void {
    const preset = presetsQuery.data?.find((item) => item.id === presetId || item.kind === presetId);
    if (!preset) return;
    setKind(preset.kind);
    setBaseUrl(preset.baseUrl);
    setModel(preset.model ?? '');
  }

  function saveProfile(): void {
    localStorage.setItem('atomkit.profile', JSON.stringify({ displayName }));
    toast.success(t('本地显示名已保存'));
  }

  return (
    <div className="page-container settings-page">
      <header className="page-header">
        <div>
          <span className="page-eyebrow">{t('工作区设置 · Provider / 账号')}</span>
          <h1>{t('设置')}</h1>
          <p>{t('查看系统默认 Provider、配置一次性 BYOK 连通性测试，并了解服务端环境变量。浏览器 Key 默认只保留在内存中。')}</p>
        </div>
      </header>

      <div className="settings-grid">
        <section className="panel settings-panel language-settings-panel" data-testid="language-settings">
          <div className="panel-heading">
            <h2><Languages size={18} /> {t('语言')}</h2>
          </div>
          <p className="language-settings-desc">
            {t('切换整个工作台的显示语言，偏好会保存在当前浏览器（localStorage）。')}
          </p>
          <div className="segmented language-segmented" role="group" aria-label={t('界面语言')}>
            <button
              type="button"
              data-testid="language-option-zh-CN"
              aria-pressed={language === 'zh-CN'}
              className={language === 'zh-CN' ? 'active' : ''}
              onClick={() => setLanguage('zh-CN')}
            >
              中文
            </button>
            <button
              type="button"
              data-testid="language-option-en"
              aria-pressed={language === 'en'}
              className={language === 'en' ? 'active' : ''}
              onClick={() => setLanguage('en')}
            >
              English
            </button>
          </div>
        </section>

        <section className="panel settings-panel" data-testid="agent-skills-panel">
          <div className="panel-heading">
            <h2><Sparkles size={18} /> {t('Agent 技能挂载')}</h2>
            {skillsQuery.data?.source && <Badge tone="neutral">{skillsQuery.data.source}</Badge>}
          </div>
          <p className="security-note">{t('每个 Agent 在模型调用中预挂载对应技能指导；技能脚本不会在服务端执行。')}</p>
          <StateView loading={skillsQuery.isLoading} error={skillsQuery.error} onRetry={() => void skillsQuery.refetch()}>
            <div className="agent-skill-list">
              {(skillsQuery.data?.agents ?? []).map((entry) => (
                <div key={entry.agent} className="agent-skill-row">
                  <strong>{t(PROCESS_ROLE_LABELS[entry.agent] ?? entry.displayName)}</strong>
                  <div className="agent-skill-chips">
                    {entry.skills.map((skill) => (
                      <span key={skill.id} className={`agent-skill-chip${skill.installed ? '' : ' is-missing'}`} title={skill.description}>
                        <code>{skill.id}</code>
                        {!skill.installed && <em>{t('未安装')}</em>}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </StateView>
        </section>

        <section className="panel settings-panel provider-status-panel">
          <div className="panel-heading">
            <h2><Cpu size={18} /> {t('Provider 状态')}</h2>
            {provider && <Badge tone={provider.keyConfigured ? 'success' : 'warning'}>{provider.source}</Badge>}
          </div>
          <StateView loading={statusQuery.isLoading} error={statusQuery.error} onRetry={() => void statusQuery.refetch()}>
            {provider && (
              <dl className="definition-grid">
                <div><dt>{t('生效引擎')}</dt><dd><strong>{providerEffectiveLabel(provider)}</strong> · <span className="mono">{providerEffectiveEngine(provider)}</span></dd></div>
                <div><dt>{t('已配置的 Provider')}</dt><dd>{provider.label}</dd></div>
                <div><dt>{t('Provider 类型')}</dt><dd>{provider.kind}</dd></div>
                <div><dt>{t('协议')}</dt><dd>{provider.protocol}</dd></div>
                <div><dt>{t('接口地址（Base URL）')}</dt><dd className="mono">{provider.baseUrl}</dd></div>
                <div><dt>{t('模型')}</dt><dd>{provider.model ?? '—'}</dd></div>
                <div><dt>{t('API 密钥（API Key）')}</dt><dd>{provider.keyConfigured ? <>{t('已配置')}{provider.keyHint ? ` · ${provider.keyHint}` : ''}</> : t('未配置，使用离线规则 Agent')}</dd></div>
                <div><dt>{t('请求的多 Agent 模式')}</dt><dd>{provider.multiAgentMode}</dd></div>
                <div><dt>{t('协商引擎')}</dt><dd>{provider.negotiationEngine ?? '—'}</dd></div>
                <div><dt>{t('能力项')}</dt><dd>{Object.entries(provider.capabilities).filter(([, value]) => value).map(([key]) => key).join(' · ') || t('本地协议')}</dd></div>
              </dl>
            )}
          </StateView>
        </section>

        <section className="panel settings-panel">
          <div className="panel-heading">
            <h2><PlugZap size={18} /> {t('连通性测试 / BYOK')}</h2>
          </div>
          <div className="form-grid">
            <label className="form-field">
              <span>{t('预设')}</span>
              <select defaultValue="" onChange={(event) => applyPreset(event.target.value)}>
                <option value="" disabled>{t('选择 Provider 预设')}</option>
                {presetsQuery.data?.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
              </select>
            </label>
            <label className="form-field">
              <span>{t('Provider 类型')}</span>
              <select value={kind} onChange={(event) => setKind(event.target.value)}>
                <option value="ark-agent-plan">Volcengine Ark Agent Plan</option>
                <option value="openai-compatible">OpenAI Compatible</option>
                <option value="anthropic-compatible">Anthropic Compatible</option>
              </select>
            </label>
            <label className="form-field form-field-wide">
              <span>{t('接口地址（Base URL）')}</span>
              <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://..." />
            </label>
            <label className="form-field">
              <span>{t('模型')}</span>
              <input value={model} onChange={(event) => setModel(event.target.value)} placeholder="ark-code-latest" />
            </label>
            <label className="form-field">
              <span><KeyRound size={14} /> {t('临时 API Key（仅本次）')}</span>
              <input type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={t('仅用于本次测试')} autoComplete="off" />
            </label>
            <label className="checkbox-field form-field-wide">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
              <span>{t('显式记住 Key 到本机 localStorage，12 小时后自动过期（不推荐；服务端 30 分钟 TTL 不适用于此浏览器副本）')}</span>
            </label>
          </div>
          <div className="settings-actions">
            <button type="button" className="btn btn-primary" disabled={testMutation.isPending || !baseUrl} onClick={() => testMutation.mutate()}>
              {testMutation.isPending ? <><Loader2 size={16} className="spinner" /> {t('测试中')}</> : <><PlugZap size={16} /> {t('测试连接')}</>}
            </button>
            {testMutation.data && (
              <span className={testMutation.data.ok ? 'test-result ok' : 'test-result fail'}>
                {testMutation.data.ok ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                {testMutation.data.message}{typeof testMutation.data.latencyMs === 'number' ? ` · ${testMutation.data.latencyMs}ms` : ''}
              </span>
            )}
          </div>
          <p className="security-note"><ShieldCheck size={15} /> {t('真实 Key 不会写入源码、日志、AppSpec、版本快照或截图；自定义 Base URL 受服务端 SSRF 校验约束。')}</p>
        </section>

        <section className="panel settings-panel">
          <div className="panel-heading"><h2><User size={18} /> {t('本地评审员资料')}</h2></div>
          <label className="form-field">
            <span>{t('显示名称')}</span>
            <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={40} />
          </label>
          <div className="settings-actions"><button type="button" className="btn btn-secondary" onClick={saveProfile}>{t('保存本地资料')}</button></div>
          <p className="security-note">{t('Demo 不做注册登录；本地工作区只是演示数据分区，不是安全边界。任何拿到随机项目链接的人都可以操作，请勿输入敏感数据。')}</p>
        </section>

        <section className="panel settings-panel">
          <div className="panel-heading"><h2>{t('服务端环境变量参考')}</h2></div>
          <div className="env-table">
            {ENV_ROWS.map(([name, value]) => (
              <div key={name}>
                <code>{name}</code>
                <span>{t(value)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
