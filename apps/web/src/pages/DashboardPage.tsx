import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  ArrowRight,
  Sparkles,
  Users,
  Coffee,
  HelpCircle,
  Wand2,
  Bot,
  ShieldCheck,
  Cpu,
  FolderKanban,
  Compass,
  LayoutTemplate,
} from 'lucide-react';
import { useCreateProject, useDiscover, useProjects, useProviderStatus } from '../lib/queries';
import { STARTER_TEMPLATES, getTemplate, type StarterTemplate } from '../lib/templates';
import { useWorkspaceId } from '../lib/workspace-store';
import { useToast } from '../components/Toast';
import { Spinner } from '../components/ui';
import { cn, gradientFor } from '../lib/format';
import { providerEffectiveEngine, providerEffectiveLabel, providerUsesLocalAgents } from '../lib/provider';
import { useT } from '../i18n';

const EXAMPLE_CHIPS = [
  { label: '客户跟进 CRM', icon: Users, templateId: 'crm' },
  { label: '咖啡店官网 + 预订', icon: Coffee, templateId: 'cafe-booking' },
  { label: '引导式 Question 流程', icon: HelpCircle, templateId: 'guided-questions' },
];

const AGENT_ROLES = [
  { key: 'mike', name: 'Mike', role: '团队负责人', detail: '理解目标、控制预算、仲裁分歧并给出最终决策。' },
  { key: 'emma', name: 'Emma', role: '产品经理', detail: '梳理页面、用户故事、问题卡片和产品范围。' },
  { key: 'bob', name: 'Bob', role: '架构师', detail: '设计实体、字段、导航、数据流并提出技术批评。' },
  { key: 'alex', name: 'Alex', role: '工程师', detail: '生成 AppSpec 补丁、调用校验工具并创建版本。' },
];

/** Display-only Chinese labels for API enum values; raw values stay in requests. */
const DISCOVER_CATEGORY_LABELS: Record<string, string> = {
  Landing: '落地页',
  Tool: '工具',
  Website: '网站',
  Game: '游戏',
  Other: '其他',
  App: '应用',
};

const PROJECT_STATUS_LABELS: Record<string, string> = {
  draft: '草稿',
  active: '进行中',
  published: '已发布',
  archived: '已归档',
};

type BottomTab = 'templates' | 'discover' | 'projects';

export function DashboardPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const toast = useToast();
  const t = useT();
  const createProject = useCreateProject();
  const providerQuery = useProviderStatus();
  const discoverQuery = useDiscover();
  const workspaceId = useWorkspaceId();
  const projectsQuery = useProjects('all', '', workspaceId);

  const templateFromUrl = getTemplate(searchParams.get('template'));
  const [prompt, setPrompt] = useState(templateFromUrl?.prompt ?? '');
  const [templateId, setTemplateId] = useState<string | undefined>(templateFromUrl?.id);
  const [appKind, setAppKind] = useState<StarterTemplate['appKind']>(templateFromUrl?.appKind ?? 'mixed');
  const [inputMode, setInputMode] = useState<'build' | 'plan'>('build');
  const [teamMode, setTeamMode] = useState(true);
  const [tab, setTab] = useState<BottomTab>('templates');

  useEffect(() => {
    const template = getTemplate(searchParams.get('template'));
    if (template) {
      setPrompt(template.prompt);
      setTemplateId(template.id);
      setAppKind(template.appKind);
    }
  }, [searchParams]);

  const provider = providerQuery.data;
  const providerLocal = providerUsesLocalAgents(provider);
  const effectiveEngine = providerEffectiveEngine(provider);
  const effectiveProviderLabel = providerEffectiveLabel(provider);
  const configuredRemoteWhileLocal = providerLocal && provider?.kind !== 'deterministic';
  const busy = createProject.isPending;
  const canSubmit = prompt.trim().length >= 2 && !busy;

  const exampleTemplates = useMemo(() => STARTER_TEMPLATES.slice(0, 4), []);

  function applyTemplate(template: StarterTemplate): void {
    setPrompt(template.prompt);
    setTemplateId(template.id);
    setAppKind(template.appKind);
    setTab('templates');
    document.getElementById('dashboard-composer')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function handleSubmit(): Promise<void> {
    if (!canSubmit) return;
    const clientRequestId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `req-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try {
      const result = await createProject.mutateAsync({
        prompt: prompt.trim(),
        projectName: templateFromUrl?.name,
        templateId,
        appKind,
        inputMode,
        teamMode,
        workspaceId,
        clientRequestId,
      });
      const projectId = result.project?.id ?? result.projectId ?? result.id;
      if (!projectId) throw new Error(t('服务器没有返回项目 ID'));
      const runId = result.run?.id;
      navigate(runId ? `/projects/${projectId}?run=${runId}` : `/projects/${projectId}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('创建项目失败'));
    }
  }

  return (
    <div className="dashboard-page page-container">
      <section className="dashboard-hero">
        <div className="hero-copy">
          <span className="hero-pill"><Sparkles size={14} /> {t('AtomKit Studio · v1.2 Agent 工作台')}</span>
          <h1>
            <span className="hero-title-accent">{t('把一句业务想法，')}</span>
            {t('变成可运行、可保存、可发布的网页应用。')}
          </h1>
          <p>{t('后端 Mike / Emma / Bob / Alex 在受控 AppSpec 领域中真实提案、批评、返修与校验； 无 API Key 时自动使用同一协商协议的离线规则 Agent。')}</p>
        </div>

        <div id="dashboard-composer" className={cn('composer-card', busy && 'composer-busy')}>
          <textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder={t('描述你想做的应用，例如：一个带客户跟进、统计和新增表单的 CRM…')}
            maxLength={4000}
            rows={5}
            aria-label={t('应用需求描述')}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') void handleSubmit();
            }}
          />
          <div className="composer-toolbar">
            <div className="segmented" aria-label={t('开始模式')}>
              <button type="button" className={inputMode === 'build' ? 'active' : ''} onClick={() => setInputMode('build')}>{t('构建')}</button>
              <button type="button" className={inputMode === 'plan' ? 'active' : ''} onClick={() => setInputMode('plan')}>{t('规划')}</button>
            </div>
            <button
              type="button"
              className={cn('team-switch', teamMode && 'team-switch-on')}
              onClick={() => setTeamMode((value) => !value)}
              aria-pressed={teamMode}
              title={t('Team 模式运行后端多 Agent 协商；Solo 使用单 Agent 快速路径')}
            >
              <Bot size={15} /> {t('团队模式：{state}', { state: teamMode ? t('开') : t('关') })}
            </button>
            <div className="composer-spacer" />
            <span className="composer-hint">⌘/Ctrl + Enter</span>
            <button type="button" className="btn btn-primary btn-lg" disabled={!canSubmit} onClick={() => void handleSubmit()}>
              {busy ? <><Spinner size={16} /> {t('创建中')}</> : <>{t('生成应用')} <ArrowRight size={17} /></>}
            </button>
          </div>
        </div>

        <div className="example-chips" aria-label={t('示例需求')}>
          {EXAMPLE_CHIPS.map((chip) => {
            const Icon = chip.icon;
            return (
              <button key={chip.label} type="button" className="example-chip" onClick={() => {
                const template = getTemplate(chip.templateId);
                if (template) applyTemplate(template);
              }}>
                <Icon size={15} /> {t(chip.label)}
              </button>
            );
          })}
        </div>

        <div className="provider-line">
          <ShieldCheck size={15} />
          <span>
            {t('执行引擎：')}<strong>{teamMode ? effectiveProviderLabel : t('单 Agent')}</strong>
            {' · '}
            <strong>{teamMode ? effectiveEngine : t('单 Agent 模式')}</strong>
            {configuredRemoteWhileLocal && provider && (
              <> · {t('已配置 {label} / {model}，但当前强制使用离线 Rule Agents', { label: provider.label, model: provider.model ?? t('默认模型') })}</>
            )}
            {!configuredRemoteWhileLocal && provider?.model && <> · {provider.model}</>}
            {' · '}{t('请求模式')} <strong>{teamMode ? (provider?.multiAgentMode ?? 'auto') : t('单 Agent 模式')}</strong>
          </span>
          <Link to="/settings/account">{t('配置 Provider')}</Link>
        </div>
      </section>

      <section className="agent-strip" aria-label={t('Agent 角色')}>
        {AGENT_ROLES.map((agent) => (
          <article key={agent.key} className="agent-role-card">
            <span className={`agent-avatar agent-${agent.key}`}>{agent.name[0]}</span>
            <div>
              <header><strong>{agent.name}</strong><BadgeLite>{t(agent.role)}</BadgeLite></header>
              <p>{t(agent.detail)}</p>
            </div>
          </article>
        ))}
      </section>

      <section className="dashboard-bottom panel">
        <div className="tabs-bar">
          <button type="button" className={tab === 'templates' ? 'tab active' : 'tab'} onClick={() => setTab('templates')}><LayoutTemplate size={16} /> {t('模板')}</button>
          <button type="button" className={tab === 'discover' ? 'tab active' : 'tab'} onClick={() => setTab('discover')}><Compass size={16} /> {t('发现')}</button>
          <button type="button" className={tab === 'projects' ? 'tab active' : 'tab'} onClick={() => setTab('projects')}><FolderKanban size={16} /> {t('项目')}</button>
          <div className="tab-spacer" />
          <Link className="view-all" to={tab === 'templates' ? '/templates' : tab === 'discover' ? '/discover' : '/my-projects'}>
            {t('查看全部')} <ArrowRight size={14} />
          </Link>
        </div>

        {tab === 'templates' && (
          <div className="card-grid card-grid-4">
            {exampleTemplates.map((template) => (
              <button key={template.id} type="button" className="template-card" onClick={() => applyTemplate(template)}>
                <span className="template-cover" style={{ background: template.gradient }}>
                  <template.icon size={26} />
                </span>
                <strong>{t(template.name)}</strong>
                <p>{t(template.description)}</p>
                <span className="card-tags">{template.tags.slice(0, 2).map((tag) => <i key={tag}>{t(tag)}</i>)}</span>
              </button>
            ))}
          </div>
        )}

        {tab === 'discover' && (
          <div className="card-grid card-grid-3">
            {discoverQuery.isLoading && Array.from({ length: 3 }, (_, index) => <div key={index} className="resource-card skeleton-card"><Spinner /></div>)}
            {discoverQuery.data?.slice(0, 6).map((item) => (
              <Link key={item.slug} to={`/p/${item.slug}`} className="resource-card">
                <span className="resource-cover" style={{ background: item.coverGradient ?? gradientFor(item.slug) }}>
                  <Compass size={24} />
                </span>
                <strong>{item.title}</strong>
                <p>{item.description ?? t('可交互的公开发布应用')}</p>
                <span className="resource-meta">{t('{category} · {views} 次浏览 · Remix {remix} 次', {
                  category: t(DISCOVER_CATEGORY_LABELS[item.category ?? 'App'] ?? '应用'),
                  views: item.viewCount ?? 0,
                  remix: item.remixCount ?? 0,
                })}</span>
              </Link>
            ))}
            {!discoverQuery.isLoading && (discoverQuery.data?.length ?? 0) === 0 && (
              <div className="inline-empty">{t('还没有发现页应用。创建并发布一个应用，并在发布设置中勾选「在发现页展示」。')}</div>
            )}
          </div>
        )}

        {tab === 'projects' && (
          <div className="card-grid card-grid-3">
            {projectsQuery.isLoading && Array.from({ length: 3 }, (_, index) => <div key={index} className="resource-card skeleton-card"><Spinner /></div>)}
            {projectsQuery.data?.slice(0, 6).map((project) => (
              <Link key={project.id} to={`/projects/${project.id}`} className="resource-card">
                <span className="resource-cover" style={{ background: gradientFor(project.name) }}><FolderKanban size={24} /></span>
                <strong>{project.name}</strong>
                <p>{project.prompt ?? project.initialPrompt ?? t('继续编辑这个应用')}</p>
                <span className="resource-meta">{t('{status} · {publish}', {
                  status: t(PROJECT_STATUS_LABELS[project.status ?? 'draft'] ?? project.status ?? '草稿'),
                  publish: project.publish?.slug ? t('已发布 /p/{slug}', { slug: project.publish.slug }) : t('未发布'),
                })}</span>
              </Link>
            ))}
            {!projectsQuery.isLoading && (projectsQuery.data?.length ?? 0) === 0 && (
              <div className="inline-empty">{t('本地工作区还没有项目，从上方示例开始生成第一个应用。')}</div>
            )}
          </div>
        )}
      </section>

      <section className="dashboard-note">
        <Cpu size={15} />
        <span>{t('Demo 使用强类型 AppSpec 与通用 Runtime；Agent 不执行任意 shell、npm 或生成代码，以保证评审环境稳定与安全。')}</span>
      </section>
    </div>
  );
}

function BadgeLite({ children }: { children: ReactNode }) {
  return <span className="role-badge">{children}</span>;
}
