import type { Dictionary } from './types';

/**
 * English dictionary for the 2026-12 feature round:
 * real Automations scheduling/execution, multi-workspace switching & binding,
 * and the directly accessible Template preview route.
 *
 * Keys are the canonical zh-CN strings; values contain no Han characters and
 * preserve every {token}. Dynamic keys (preset task drafts, interval units)
 * are listed here as well even though the static call scanner cannot see them.
 */
export const enFeatures: Dictionary = {
  // ── Automation create/edit modal: validation ────────────────────────────
  '请填写任务描述（至少 2 个字符）。': 'Please describe the task (at least 2 characters).',
  '任务描述太短，请补充具体内容。': 'Task description is too short — please add more detail.',
  '使用已有会话时必须选择一个项目。': 'Choose a project when using an existing chat.',
  '间隔需为 1–365 的整数。': 'Interval must be a whole number from 1 to 365.',
  '时间格式应为 HH:MM。': 'Time must use the HH:MM format.',
  '时区无效，请重新选择。': 'That timezone is invalid — please choose another.',
  '表单内容有误，请检查后重试。': 'Some fields are invalid — please review and try again.',

  // ── Automation modal: shell ─────────────────────────────────────────────
  '自动化已保存': 'Automation changes saved',
  '自动化已创建，调度器将按计划真实执行': 'Automation created — the scheduler will run it for real on schedule',
  '保存自动化失败': 'Failed to save automation',
  '编辑自动化': 'Edit automation',
  '新建自动化': 'Create automation',
  '保存修改': 'Save changes',
  '创建': 'Create',

  // ── Automation modal: task + run scope ──────────────────────────────────
  '任务': 'Task',
  '描述要运行的任务。': 'Describe the task to run.',
  '运行位置': 'Runs in',
  '创建新会话': 'Create a new chat',
  '在独立的新聊天中开始。': 'Start in a separate chat.',
  '使用已有会话': 'Use an existing chat',
  '使用此聊天的上下文。': "Use this chat's context.",
  '聊天': 'Chat',
  '正在加载项目…': 'Loading projects…',
  '选择一个已有项目（聊天）…': 'Select an existing project (chat)…',
  '当前工作区还没有项目，请先在首页创建一个聊天。':
    'This workspace has no projects yet — create a chat from the Dashboard first.',

  // ── Automation modal: schedule panel ────────────────────────────────────
  '计划': 'Schedule',
  '频率': 'Frequency',
  '自定义': 'Custom',
  '每小时': 'Hourly',
  '每天': 'Daily',
  '每周': 'Weekly',
  '每月': 'Monthly',
  '重复': 'Repeat',
  '每隔': 'Repeat every',
  '减少间隔': 'Decrease interval',
  '重复间隔数值': 'Repeat interval value',
  '增加间隔': 'Increase interval',
  '时间': 'Time',
  '时区': 'Timezone',
  '通知': 'Notifications',
  '重要更新': 'Important updates',
  '所有运行结果': 'All run results',
  '不发送通知': 'No notifications',

  // Interval unit suffixes (selected dynamically via t(unitKey)).
  '小时': 'hours',
  '天': 'days',
  '周': 'weeks',
  '个月': 'months',

  // ── Automation row actions / status ─────────────────────────────────────
  '已停用自动化': 'Automation paused',
  '已启用自动化': 'Automation enabled',
  '操作失败，请稍后重试。': 'Action failed. Please try again later.',
  '确定删除 Automation “{name}” 吗？其运行历史会一并删除。':
    'Delete automation “{name}”? Its run history will be deleted as well.',
  '自动化已删除': 'Automation deleted',
  '自动化已触发，正在真实执行。': 'Automation run triggered — executing for real now.',
  '触发运行失败': 'Failed to trigger run',
  '已启用': 'Enabled',
  '已暂停': 'Paused',
  '下次运行：{time}': 'Next run: {time}',
  '上次运行：{time}': 'Last run: {time}',
  '立即运行': 'Run now',
  '运行历史': 'Run history',

  // ── Automation run history ──────────────────────────────────────────────
  '暂无运行记录': 'No runs yet',
  '运行成功': 'Succeeded',
  '运行失败': 'Failed',
  '运行中': 'Running',
  '定时调度': 'Scheduled',
  '手动触发': 'Manual',
  '完成于 {time}': 'Finished {time}',
  '查看真实 Agent Run': 'Open the real Agent Run',

  // ── Workspace switcher + manager ────────────────────────────────────────
  'Solo 单 Agent': 'Solo · single Agent',
  'Team 多 Agent 协商': 'Team · multi-Agent',
  '跟随系统默认': 'System default',
  '切换工作区': 'Switch workspace',
  '默认工作区': 'Default workspace',
  '管理工作区': 'Manage workspaces',
  '请填写工作区名称': 'Please enter a workspace name',
  '工作区已更新': 'Workspace updated',
  '工作区已创建并切换': 'Workspace created and switched',
  '工作区保存失败': 'Failed to save workspace',
  '确定删除工作区 “{name}” 吗？其项目与 Automation 会保留，并回退到默认工作区语义。':
    'Delete workspace “{name}”? Its projects and Automations are kept and fall back to default-workspace semantics.',
  '工作区已删除': 'Workspace deleted',
  '删除工作区失败': 'Failed to delete workspace',
  '工作区管理': 'Manage workspaces',
  '新建工作区': 'New workspace',
  '全部工作区': 'All workspaces',
  '新建': 'New',
  '默认': 'Default',
  '编辑工作区': 'Edit workspace',
  '删除工作区': 'Delete workspace',
  '清空编辑': 'Clear editing',
  '工作区名称': 'Workspace name',
  '例如：增长团队工作区': 'e.g. Growth team workspace',
  '描述（可选）': 'Description (optional)',
  '这个工作区的用途、团队或项目范围': 'What this workspace is for — team or project scope',
  'Agent 模式': 'Agent mode',
  '跟随系统默认（不覆盖）': 'Follow system default (no override)',
  'Solo 单 Agent 快速路径': 'Solo single-Agent fast path',
  '绑定模型（留空使用系统默认）': 'Bound model (leave empty for system default)',
  '例如：doubao-seed-1-6 或 gpt-4o-mini': 'e.g. doubao-seed-1-6 or gpt-4o-mini',
  '绑定 Agent（不勾选则使用系统默认集合）': 'Bound Agents (empty uses the system default set)',

  // ── Client-side schedule summary ────────────────────────────────────────
  '每 {n} 小时': 'Every {n} hours',
  '每 {n} 周': 'Every {n} weeks',
  '每 {n} 个月': 'Every {n} months',
  '每 {n} 天': 'Every {n} days',
  '未命名会话': 'Untitled chat',
  '在会话 “{name}” 中运行': 'Runs in chat “{name}”',
  '每次在独立的新会话中运行': 'Runs in a separate new chat each time',
  '上次成功': 'Last run succeeded',
  '上次失败': 'Last run failed',
  '尚未运行': 'Not run yet',

  // ── Automations page ────────────────────────────────────────────────────
  '自动化 · 真实调度与执行': 'Automations · Real scheduling & execution',
  '手动创建定时任务：后端按计划真实调度，每次执行都会创建真实的会话与 Agent Run；支持立即运行、编辑、启停以及查看完整运行历史。':
    'Create scheduled tasks manually: the backend schedules and executes them for real, creating genuine chats and Agent Runs. Run now, edit, enable/disable, and inspect the full run history.',
  '当前工作区': 'Current workspace',
  '列表仅包含该工作区的自动化任务；可通过左下角工作区卡片切换、新建或绑定模型与 Agent。':
    'The list shows Automations for this workspace only. Use the workspace card at the bottom-left to switch, create, or bind models and Agents.',
  '场景预设': 'Scenario presets',
  '用作预设': 'Use as preset',
  '已创建的自动化任务': 'Created automations',
  '还没有自动化任务。点击“新建自动化”手动创建，或选择上方场景预设预填任务草稿。':
    'No automations yet. Click “Create automation” to build one manually, or pick a scenario preset above to prefill the task draft.',

  // ── Template preview route ───────────────────────────────────────────────
  '没有找到这个模板': 'Template not found',
  '模板链接可能有误，或该示例已下线。': 'The template link may be wrong, or this sample has been removed.',
  '返回模板库': 'Back to Templates',
  '模板实时预览': 'Live template preview',
  '新标签页打开': 'Open in new tab',
  '使用此模板': 'Use this template',
  '选择一个起点，先打开真实可交互预览，或把模板提示词填入首页创作框；随后由后端 Agent 生成真实 AppSpec、版本和可交互运行时。':
    'Choose a starting point: open a real interactive preview first, or fill the Dashboard Composer with the template prompt; backend Agents then generate a real AppSpec, versions, and an interactive runtime.',
  '预览模板': 'Preview template',
  '点击预览': 'Click to preview',
  '预览': 'Preview',
  '使用模板': 'Use template',

  // ── Scenario preset task drafts (dynamic t(preset.taskKey) at runtime) ──
  '请汇总当前工作区所有项目今天的运行状态：列出每个项目最近一次 Agent Run 的结果、失败原因和待处理的用户提问，并按紧急程度给出今日处理建议。':
    "Summarize today's run status across every project in the current workspace: list each project's latest Agent Run result, failure causes, and pending user questions, then suggest today's priorities by urgency.",
  '检查 CRM 与预约类应用最近 24 小时新增的记录，汇总新增客户、预约时间和需要跟进的事项；如果存在高优先级线索，请明确标出并给出跟进顺序。':
    'Review records added in the last 24 hours across CRM and booking apps; summarize new customers, appointment times, and follow-ups. Flag high-priority leads and suggest a follow-up order.',
  '检查工作区中所有项目的发布状态：列出存在未发布新版本或发布检查未通过的应用，并给出发布前需要完成的检查清单。':
    'Check the publish status of every project in the workspace: list apps with unpublished versions or failed publish checks, and provide the pre-publish checklist to complete.',
};
