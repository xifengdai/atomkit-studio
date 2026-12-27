/**
 * Presentation-layer Chinese labels for server-persisted Studio data.
 *
 * The i18n source-keyed pipeline only translates canonical Chinese keys through
 * t(); AgentEvent titles/messages, run statuses and review verdicts are English
 * data produced by the deterministic server brain. This module provides a
 * zh-CN-only override for that read-only data: English mode and unknown strings
 * pass through untouched, so persisted records and API contracts never change.
 */
import { getLanguage } from '../i18n';

/** Humanized event type titles produced by lib/run-events.ts. */
const EVENT_TEXT_ZH: Record<string, string> = {
  'Run update': 'Run 更新',
  'Agent turn started': 'Agent 回合开始',
  'Agent turn completed': 'Agent 回合完成',
  'Agent message': 'Agent 消息',
  'Proposal created': '提案已创建',
  'Critique created': '批评已创建',
  'AppSpec generated': 'AppSpec 已生成',
  'AppSpec fallback': 'AppSpec 已回退确定性生成',
  'Generated code built': '生成代码已构建',
  'Code generation fallback': '代码生成已回退',
  'Code build failed': '代码构建失败',
  'Preview verified': '预览验证通过',
  'Preview verification failed': '预览验证未通过',
  'Negotiation round started': '协商轮次开始',
  'Negotiation round completed': '协商轮次完成',
  'Consensus reached': '已达成共识',
  'Question requested': '问题已发起',
  'Question answered': '问题已答复',
  'Queue updated': 'Queue 已更新',
  'Version created': '版本已创建',
  'Version summary updated': '版本摘要已更新',
  'Provider status': 'Provider 状态',
  'Provider credential unavailable': 'Provider 凭证不可用',
  'Project updated': '项目已更新',
  'Run finished': 'Run 已完成',

  // Fixed server event messages (apps/server/src/agents/orchestrator.ts).
  'The bounded agent team reached consensus.': '受限 Agent 团队已达成共识。',
  'Negotiation completed with accepted AppSpec.': '协商完成，AppSpec 已被接受。',
  'Round 0: product scope proposal': '第 0 轮：产品范围提案',
  'Round 0 reached a revised product/architecture contract.': '第 0 轮达成修订后的产品/架构契约。',
  'Round 1: AppSpec candidate and tool validation': '第 1 轮：AppSpec 候选与工具校验',
  'Consensus reached: Emma’s scope, Bob’s contract and Alex’s validated AppSpec are accepted. Creating an immutable version and refreshing the working canvas.':
    '已达成共识：Emma 的范围、Bob 的契约与 Alex 通过校验的 AppSpec 均被接受。正在创建不可变版本并刷新工作画布。',
  'Model generated a validated AppSpec from the requirement.': '模型已根据需求生成通过校验的 AppSpec。',
  'Model AppSpec generation was unavailable or invalid; using the deterministic AppSpec fallback.':
    '模型 AppSpec 生成不可用或无效，已回退到确定性 AppSpec。',
  'Generated React/HTML code built successfully in the npm sandbox.': '生成的 React/HTML 代码已在 npm 沙箱中构建成功。',
  'Model code generation was unavailable or invalid; using the deterministic code fallback where available.':
    '模型代码生成不可用或无效，已使用可用的确定性代码回退。',
  'Generated code failed to build in the npm sandbox; falling back.': '生成代码在 npm 沙箱中构建失败，正在回退。',
  'Model code edit failed; the current code artifact was kept.': '模型代码修改失败，保留当前代码产物。',
  'Updated generated code failed to build; the current version was kept.': '更新后的生成代码构建失败，保留当前版本。',
  'Updated React/HTML code built successfully in the npm sandbox.': '更新后的 React/HTML 代码已在 npm 沙箱中构建成功。',

  // Small enum-ish badges and tool statuses.
  message: '消息',
  completed: '已完成',
  running: '运行中',
  queued: '排队中',
  succeeded: '已成功',
  failed: '失败',
  stopped: '已停止',
  proposed: '已提案',
  approved: '已通过',
  rejected: '已拒绝',
  pending: '等待中',
  ready: '就绪',
  processing: '生成中',
};

const EVENT_PATTERNS_ZH: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
  [/^(\w+) started a bounded turn$/, (m) => `${m[1]} 开始一个受限回合`],
  [/^(\w+) completed turn$/, (m) => `${m[1]} 完成回合`],
  [/^Validation passed with (\d+) warning\(s\)\.$/, (m) => `校验通过，共 ${m[1]} 条警告。`],
  [/^Validation failed: (.+)$/, (m) => `校验失败：${m[1]}`],
];

/** Localize a persisted event title/message for zh-CN display; identity otherwise. */
export function localizeEventText(text: string | null | undefined): string {
  if (!text) return '';
  if (getLanguage() !== 'zh-CN') return text;
  const exact = EVENT_TEXT_ZH[text];
  if (exact) return exact;
  for (const [pattern, render] of EVENT_PATTERNS_ZH) {
    const match = text.match(pattern);
    if (match) return render(match);
  }
  return text;
}

/** Canonical Chinese run-status keys; render through t() so English mode localizes too. */
export const RUN_STATUS_LABELS: Record<string, string> = {
  queued: '排队中',
  running: '运行中',
  succeeded: '已成功',
  failed: '失败',
  stopped: '已停止',
  awaiting_approval: '待审批',
};

export function runStatusLabel(status: string | null | undefined): string {
  if (!status) return '';
  return RUN_STATUS_LABELS[status] ?? status;
}

export const ORCHESTRATION_MODE_LABELS: Record<string, string> = {
  deterministic: '确定性协商',
  'multi-agent-local': '本地多 Agent',
  'multi-agent-real': '远程多 Agent',
  'single-agent': '单 Agent',
};

export function orchestrationModeLabel(mode: string | null | undefined): string {
  if (!mode) return '';
  return ORCHESTRATION_MODE_LABELS[mode] ?? mode;
}

export const REVIEW_VERDICT_LABELS: Record<string, string> = {
  approve: '通过',
  approval: '通过',
  block: '阻断',
  reject: '驳回',
  request_changes: '修改后通过',
  comment: '评论',
};

export function reviewVerdictLabel(verdict: string | null | undefined): string {
  if (!verdict) return '';
  return REVIEW_VERDICT_LABELS[verdict] ?? verdict;
}

export const PROPOSAL_STATUS_LABELS: Record<string, string> = {
  proposed: '已提案',
  accepted: '已接受',
  rejected: '已拒绝',
  revised: '已修订',
};

export function proposalStatusLabel(status: string | null | undefined): string {
  if (!status) return '';
  return PROPOSAL_STATUS_LABELS[status] ?? status;
}

/** Full role labels for timeline/review headers (canonical Chinese keys). */
export const PROCESS_ROLE_LABELS: Record<string, string> = {
  mike: 'Mike · 负责人',
  emma: 'Emma · 产品经理',
  bob: 'Bob · 架构师',
  alex: 'Alex · 工程师',
  system: '校验器',
  validator: '校验器',
};

/** Short role tags for compact chat/review badges. */
export const SHORT_ROLE_LABELS: Record<string, string> = {
  mike: 'Mike · 负责人',
  emma: 'Emma · 产品经理',
  bob: 'Bob · 架构师',
  alex: 'Alex · 工程师',
  system: '系统',
  user: '你',
};

export const VERSION_SOURCE_LABELS: Record<string, string> = {
  deterministic: '确定性生成',
  ai: 'AI 摘要',
  manual: '手动保存',
};

export function versionSourceLabel(source: string | null | undefined): string {
  if (!source) return '';
  return VERSION_SOURCE_LABELS[source] ?? source;
}

export const SUMMARY_STATUS_LABELS: Record<string, string> = {
  ready: '摘要就绪',
  pending: '摘要生成中',
  processing: '摘要生成中',
  failed: '摘要失败',
};

export function summaryStatusLabel(status: string | null | undefined): string {
  if (!status) return '';
  return SUMMARY_STATUS_LABELS[status] ?? status;
}

export const PROVIDER_SOURCE_LABELS: Record<string, string> = {
  fallback: '降级预设',
  env: '环境变量',
  database: '数据库',
  byok: '临时 Key',
};

export function providerSourceLabel(source: string | null | undefined): string {
  if (!source) return '';
  if (getLanguage() !== 'zh-CN') return source;
  return PROVIDER_SOURCE_LABELS[source] ?? source;
}
