import type { Dictionary } from './types';

/**
 * English dictionary for shell pages and common components:
 * Dashboard, My Projects, Discover, Templates, Automations, 404, ui/Toast, format.
 *
 * Every quoted key is the canonical zh-CN source string (some keys are rendered
 * dynamically from module constants such as template/chip/automation data, which
 * the static t('...') scan cannot enumerate). Values contain no Han characters and
 * preserve the same {tokens} as their keys.
 */
export const enShell: Dictionary = {
  // ── lib/format.ts relative time / dates ───────────────────────────────
  '刚刚': 'Just now',
  '{count} 分钟前': '{count} min ago',
  '{count} 小时前': '{count} h ago',
  '{count} 天前': '{count} d ago',

  // ── components/ui.tsx ─────────────────────────────────────────────────
  '正在加载…': 'Loading…',
  '加载失败，请稍后重试。': 'Loading failed. Please try again later.',
  '出现问题': 'Something went wrong',
  '重试': 'Retry',
  '暂无内容': 'Nothing here yet',
  '关闭对话框': 'Close dialog',

  // ── components/Toast.tsx ───────────────────────────────────────────────
  '关闭提示': 'Close notification',

  // ── pages/ProjectsPage.tsx ────────────────────────────────────────────
  'Studio 链接已复制': 'Studio link copied',
  '复制失败，请从地址栏复制': 'Copy failed — please copy it from the address bar',
  '更新收藏失败': 'Failed to update star',
  '确定删除 “{name}” 吗？该操作会删除本地 Demo 数据库中的项目记录。':
    'Delete “{name}”? This removes the project record from the local Demo database.',
  '删除项目': 'Delete project',
  '确认删除': 'Delete',
  '删除中…': 'Deleting…',
  '删除项目 {name}': 'Delete project {name}',
  '确定删除项目 “{name}” 吗？其版本、记录与公开链接将一并删除，且不可恢复。':
    'Delete project “{name}”? Its versions, records and published link will be removed permanently.',
  '项目已删除': 'Project deleted',
  '删除失败': 'Delete failed',
  '项目已重命名': 'Project renamed',
  '重命名失败': 'Rename failed',
  '继续编辑、发布、收藏或删除你的 AtomKit 应用。刷新后项目仍保留在服务端 SQLite 中。':
    'Continue editing, publish, star, or delete your AtomKit apps. Projects stay in the server-side SQLite database after refresh.',
  '搜索项目名称或需求': 'Search project names or prompts',
  '搜索项目': 'Search projects',
  '没有匹配的项目': 'No matching projects',
  '还没有项目': 'No projects yet',
  '尝试更换关键词。': 'Try different keywords.',
  '从首页选择一个示例，几分钟即可生成可交互应用。':
    'Pick an example from the Dashboard and an interactive app is generated in minutes.',
  '打开 {name}': 'Open {name}',
  '项目操作': 'Project actions',
  '未记录初始需求': 'No initial prompt recorded',
  '取消收藏': 'Unstar',
  '收藏': 'Star',
  '更新于 {time}': 'Updated {time}',
  '重命名项目': 'Rename project',
  '取消': 'Cancel',
  '保存': 'Save',
  '项目名称': 'Project name',

  // ── pages/DiscoverPage.tsx ─────────────────────────────────────────────
  '公开画廊 · 只读公开投影': 'Public Gallery · Read-only public projection',
  '浏览已发布且允许出现在发现页中的示例应用。打开应用即可体验真实数据流程，也可以二次创作为自己的项目。':
    'Browse published sample apps that are allowed to appear in Discover. Open an app to use its real data flows, or Remix it into your own project.',
  '搜索公开应用': 'Search public apps',
  '搜索发现页应用': 'Search Discover apps',
  '还没有公开应用': 'No public apps yet',
  '在 Studio 中完成一个应用，点击「发布」，并勾选「在发现页展示」。':
    'Finish an app in Studio, click Publish, and tick “Show in Discover”.',
  '一个由 AtomKit Agent 生成并发布的可交互应用。':
    'An interactive app generated and published by AtomKit Agents.',

  // ── pages/TemplatesPage.tsx ────────────────────────────────────────────
  '起步模板 · 原创示例夹具': 'Starting Points · Original sample fixtures',
  '选择一个起点，模板 Prompt 会填入 Dashboard Composer；随后由后端 Agent 生成真实 AppSpec、版本和可交互运行时。':
    'Choose a starting point and the template prompt fills the Dashboard Composer; backend Agents then generate a real AppSpec, versions, and an interactive runtime.',
  '搜索模板': 'Search templates',
  '没有匹配模板，试试其他关键词。': 'No matching templates. Try other keywords.',

  // ── pages/AutomationsPage.tsx ──────────────────────────────────────────
  '已创建本地模拟 Automation': 'Local simulated Automation created',
  '模拟执行完成': 'Simulated run finished',
  'Automations · 本地演示模拟器': 'Automations · Local demo simulator',
  '这是前端状态驱动的自动化演示：可创建、启停、立即模拟运行并保留最近运行历史；不会伪装成真实定时调度或外部集成。':
    'This is a front-end state-driven automation demo: create, enable/disable, run a simulation now, and keep recent run history. It does not pretend to be a real scheduler or external integration.',
  '尚未新建自动化。选择上方模板体验本地 Run 历史。':
    'No Automation yet. Pick a template above to explore local Run history.',
  '停用': 'Disable',
  '启用': 'Enable',
  '删除': 'Delete',
  // Automation template data (rendered dynamically)
  '每日项目摘要': 'Daily project summary',
  '每天 09:00 汇总项目状态、新版本和待处理提问。':
    'Summarize project status, new versions, and pending questions every day at 09:00.',
  '新记录通知': 'New record notification',
  '当 CRM 或预约表新增记录时，自动汇总新增客户、预约与待跟进事项，并发起真实 Run。':
    'When records are added to the CRM or booking tables, summarize new customers, appointments, and follow-ups, and start a real Run.',
  '发布前检查提醒': 'Pre-publish check reminder',
  '工作稿存在未发布版本超过 24 小时，提示运行 Publish Check。':
    'If the working draft has unpublished changes for over 24 hours, remind to run Publish Check.',
  '本地模拟器已检查项目状态；未连接真实外部调度器。':
    'The local simulator checked project status; no real external scheduler is connected.',

  // ── pages/NotFoundPage.tsx ─────────────────────────────────────────────
  '这个页面不存在': 'This page does not exist',
  '项目链接可能有误，或者公开应用已经下线。':
    'The project link may be wrong, or the public app has been taken offline.',
  '返回首页': 'Back to Dashboard',
  '浏览发现页': 'Browse Discover',

  // ── pages/DashboardPage.tsx ────────────────────────────────────────────
  '服务器没有返回项目 ID': 'The server did not return a project ID',
  '创建项目失败': 'Failed to create project',
  '把一句业务想法，': 'Turn one business idea',
  '变成可运行、可保存、可发布的网页应用。': 'into a runnable, savable, publishable Web App.',
  '后端 Mike / Emma / Bob / Alex 在受控 AppSpec 领域中真实提案、批评、返修与校验； 无 API Key 时自动使用同一协商协议的离线规则 Agent。':
    'Backend Mike / Emma / Bob / Alex genuinely propose, critique, revise, and validate within the constrained AppSpec domain; without an API key, offline rule Agents using the same negotiation protocol are used automatically.',
  '描述你想做的应用，例如：一个带客户跟进、统计和新增表单的 CRM…':
    'Describe the app you want, e.g. a CRM with customer follow-up, stats, and a create form…',
  '应用需求描述': 'Application requirement description',
  '开始模式': 'Start mode',
  'Team 模式运行后端多 Agent 协商；Solo 使用单 Agent 快速路径':
    'Team mode runs backend multi-Agent negotiation; Solo uses the single-Agent fast path',
  '创建中': 'Creating…',
  '生成应用': 'Generate app',
  '示例需求': 'Example requirements',
  '执行引擎：': 'Engine: ',
  '已配置 {label} / {model}，但当前强制使用离线 Rule Agents':
    '{label} / {model} is configured, but offline Rule Agents are currently forced',
  '请求模式': 'Request mode',
  '配置 Provider': 'Configure Provider',
  'Agent 角色': 'Agent roles',
  '可交互的公开发布应用': 'An interactive publicly published app',
  '还没有发现页应用。创建并发布一个应用，并在发布设置中勾选「在发现页展示」。':
    'No Discover apps yet. Create and Publish an app, and tick “Show in Discover” in the publish settings.',
  '继续编辑这个应用': 'Continue editing this app',
  '未发布': 'Unpublished',
  '本地工作区还没有项目，从上方示例开始生成第一个应用。':
    'The local workspace has no projects yet — start from an example above to generate your first app.',
  'Demo 使用强类型 AppSpec 与通用 Runtime；Agent 不执行任意 shell、npm 或生成代码，以保证评审环境稳定与安全。':
    'The Demo uses a strongly typed AppSpec and a generic Runtime; Agents do not execute arbitrary shell, npm, or generated code, keeping the review environment stable and safe.',

  // Dashboard example chips (module constants, translated at render)
  '客户跟进 CRM': 'Customer Follow-up CRM',
  '咖啡店官网 + 预订': 'Cafe Website + Booking',
  '引导式 Question 流程': 'Guided Question Flow',

  // Dashboard Agent role details (module constants)
  '理解目标、控制预算、仲裁分歧并给出最终决策。':
    'Understands the goal, controls budget, arbitrates disagreement, and makes the final decision.',
  '梳理页面、用户故事、问题卡片和产品范围。':
    'Maps pages, user stories, question cards, and product scope.',
  '设计实体、字段、导航、数据流并提出技术批评。':
    'Designs entities, fields, navigation, data flow, and raises technical critiques.',
  '生成 AppSpec 补丁、调用校验工具并创建版本。':
    'Generates AppSpec patches, invokes validation tools, and creates versions.',

  // Template descriptions (lib/templates.ts is read-only source data)
  '客户线索、跟进状态、金额与下次回访，支持新增和搜索。':
    'Customer leads, follow-up status, deal value, and next visit — with create and search.',
  '咖啡店官网、菜单亮点、预订表单和预订记录管理。':
    'Cafe website, menu highlights, booking form, and booking-record management.',
  'Agent 先提出单选/多选/文本题，再生成活动管理应用。':
    'Agents ask single-choice / multiple-choice / text questions first, then generate an event-management app.',
  'SaaS 产品发布页：Hero、功能、数据、FAQ 和 CTA。':
    'SaaS product launch page: Hero, features, stats, FAQ, and CTA.',
  '服务预约、日期选择、状态流转和客户联系方式。':
    'Service appointments, date picking, status transitions, and customer contact details.',
  '反馈收集表、反馈列表、分类统计和简单图表。':
    'Feedback form, feedback list, category stats, and simple charts.',
  '轻量任务清单：负责人、优先级、截止日期和状态。':
    'Lightweight task list: owner, priority, due date, and status.',
  '社区小店官网、商品卡片、到店咨询和联系表单。':
    'Neighborhood shop website, product cards, in-store inquiries, and contact form.',

  // Chinese template tags
  'Agent 协商': 'Agent negotiation',
  '表单': 'Forms',
  '交互恢复': 'Resumable interactions',

  // ── 2026-12 full Chinese sweep: Projects page chrome ───────────────────
  '工作区 · 本地演示工作区': 'Workspace · Local Demo',
  '我的项目': 'My Projects',
  '新建项目': 'New project',
  '已加星标': 'Starred',
  '生成中': 'Generating',
  '就绪': 'Ready',
  '失败': 'Failed',
  '打开': 'Open',
  '复制 Studio 链接': 'Copy Studio link',
  '重命名': 'Rename',
  '取消星标': 'Unstar',
  '加星标': 'Star',
  '线上': 'Live',

  // ── Discover category chips / cards (wire values stay English) ─────────
  '综合': 'General',
  'Remix {count} 次': 'Remix {count}',

  // ── Templates category chips / card eyebrows ───────────────────────────
  '工具/仪表盘': 'Tool / Dashboard',

  // ── Starter template display names (lib/templates.ts dynamic keys) ──────
  'Acme 客户 CRM': 'Acme CRM',
  '演示咖啡馆预订': 'Demo Cafe Booking',
  '引导式项目简报': 'Guided Project Brief',
  '产品发布页': 'Product Launch',
  '服务预约管理': 'Service Appointments',
  '反馈看板': 'Feedback Board',
  '团队任务清单': 'Team Task List',
  '社区小店官网': 'Neighborhood Shop',

  // ── Starter template tags (dynamic t(tag) keys) ────────────────────────
  '在线预订': 'Booking',
  '在线预约': 'Booking',
  '问题卡片': 'Question Card',
  '市场营销': 'Marketing',
  '仪表盘': 'Dashboard',
  '图表': 'Chart',
  '任务管理': 'Tasks',
  '商店': 'Shop',
  '移动端': 'Mobile',
};
