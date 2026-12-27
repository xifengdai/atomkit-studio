import type { Dictionary } from './types';

/**
 * English dictionary for the global app shell and Settings language panel.
 * Feature areas own their chunks (en-shell / en-studio / en-runtime); en.ts
 * merges every chunk into the single lookup used by `t`.
 *
 * Convention: always quote keys, because canonical zh-CN source strings contain
 * CJK punctuation that is not valid as a bare JS identifier.
 */
export const enCore: Dictionary = {
  // AppShell
  '主导航': 'Main navigation',
  '免注册工作区': 'No-signup workspace',

  // Settings — language panel
  '语言': 'Language',
  '切换整个工作台的显示语言，偏好会保存在当前浏览器（localStorage）。':
    'Switch the language of the entire workspace. Your preference is stored in this browser (localStorage).',
  '界面语言': 'Interface language',

  // Settings — page intro
  '查看系统默认 Provider、配置一次性 BYOK 连通性测试，并了解服务端环境变量。浏览器 Key 默认只保留在内存中。':
    'Inspect the default server Provider, run a one-off BYOK connection test, and review the server environment variables. Browser keys stay in memory by default.',

  // Settings — provider status
  '已配置': 'Configured',
  '未配置，使用离线规则 Agent': 'Not configured — using offline rule Agents',

  // Settings — BYOK / connection test
  '选择 Provider 预设': 'Choose a Provider preset',
  '仅用于本次测试': 'Used for this test only',
  '显式记住 Key 到本机 localStorage，12 小时后自动过期（不推荐；服务端 30 分钟 TTL 不适用于此浏览器副本）':
    'Explicitly remember the key in this browser’s localStorage; it expires automatically after 12 hours (not recommended; the server-side 30-minute TTL does not apply to this browser copy).',
  '测试中': 'Testing…',
  '真实 Key 不会写入源码、日志、AppSpec、版本快照或截图；自定义 Base URL 受服务端 SSRF 校验约束。':
    'Real keys are never written into source code, logs, AppSpec, version snapshots, or screenshots; custom Base URLs are subject to server-side SSRF validation.',

  // Settings — local profile
  '本地显示名已保存': 'Local display name saved',
  'Demo 不做注册登录；本地工作区只是演示数据分区，不是安全边界。任何拿到随机项目链接的人都可以操作，请勿输入敏感数据。':
    'This Demo has no sign-up or login; the Local Workspace is only a demo data partition, not a security boundary. Anyone with a random project link can operate it, so do not enter sensitive data.',

  // Settings — environment reference
  '仅服务端环境变量；不要提交真实 Key': 'Server environment variable only; never commit a real key',

  // ── 2026-12-26 full Chinese localization sweep: shell navigation ────────
  '首页': 'Home',
  '发现': 'Discover',
  '项目': 'Projects',
  '模板': 'Templates',
  '自动化': 'Automations',
  '设置': 'Settings',
  'AtomKit 首页': 'AtomKit Home',
  'Provider 状态': 'Provider status',
  'Agent 技能挂载': 'Agent skill mounts',
  '每个 Agent 在模型调用中预挂载对应技能指导；技能脚本不会在服务端执行。':
    'Each agent has pre-mounted skill guidance injected into its model calls; skill scripts are never executed by the server.',
  '未安装': 'Not installed',
  '检测中': 'checking',

  // Workspace switcher — display name of the protected built-in workspace
  '本地演示工作区': 'Local Demo',

  // Settings — page header and provider status definitions
  '工作区设置 · Provider / 账号': 'Workspace settings · Provider / Account',
  '生效引擎': 'Effective engine',
  '已配置的 Provider': 'Configured provider',
  'Provider 类型': 'Kind',
  '协议': 'Protocol',
  '接口地址（Base URL）': 'Base URL',
  '模型': 'Model',
  'API 密钥（API Key）': 'API Key',
  '请求的多 Agent 模式': 'Requested multi-agent mode',
  '协商引擎': 'Negotiation engine',
  '能力项': 'Capabilities',
  '本地协议': 'local protocol',

  // Settings — BYOK form, local profile and environment reference
  '连通性测试 / BYOK': 'Connection test / BYOK',
  '预设': 'Preset',
  '临时 API Key（仅本次）': 'Ephemeral API Key',
  '测试连接': 'Test connection',
  '本地评审员资料': 'Local reviewer profile',
  '显示名称': 'Display name',
  '保存本地资料': 'Save local profile',
  '服务端环境变量参考': 'Server environment reference',
  '本地评审员': 'Local Reviewer',

  // Dashboard — hero, composer mode switch and team toggle
  'AtomKit Studio · v1.2 Agent 工作台': 'AtomKit Studio · v1.2 Agent Workbench',
  '构建': 'Build',
  '规划': 'Plan',
  '团队模式：{state}': 'Team mode: {state}',
  '开': 'On',
  '关': 'Off',
  '单 Agent': 'Single Agent',
  '单 Agent 模式': 'single-agent',
  '默认模型': 'default model',

  // Dashboard — agent role badges
  '团队负责人': 'Team Leader',
  '产品经理': 'Product Manager',
  '架构师': 'Architect',
  '工程师': 'Engineer',

  // Dashboard — bottom tabs, card meta and enum labels
  '查看全部': 'View all',
  '应用': 'App',
  '落地页': 'Landing Page',
  '工具': 'Tool',
  '网站': 'Website',
  '游戏': 'Game',
  '其他': 'Other',
  '草稿': 'Draft',
  '进行中': 'Active',
  '已发布': 'Published',
  '已归档': 'Archived',
  '{category} · {views} 次浏览 · Remix {remix} 次': '{category} · {views} views · Remix {remix}',
  '{status} · {publish}': '{status} · {publish}',
  '已发布 /p/{slug}': 'Live /p/{slug}',
};
