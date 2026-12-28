import type { Dictionary } from './types';

/**
 * English dictionary for the Studio workbench:
 * StudioPage, StudioTopBar, ChatPanel, WorkingProcess, QuestionCard, QueueDock,
 * HistoryDrawer, PublishPopover, ProviderPopover, VisualEditor, CodeWorkspace,
 * DataPanel, PreviewPane.
 *
 * Every quoted key is the canonical zh-CN source string. Four ChatPanel quick
 * prompts are module constants translated dynamically via t(prompt), so the
 * static t('...') scan cannot enumerate them and they are listed explicitly.
 * Values contain no Han characters and preserve the same {tokens} as their keys.
 */
export const enStudio: Dictionary = {
  // ── pages/StudioPage.tsx ───────────────────────────────────────────────
  '发送视觉修改请求失败': 'Failed to send visual edit request',
  '视觉修改保存失败，已恢复服务端工作稿': 'Failed to save visual changes; the server working draft was restored',
  'AppSpec 尚未生成，暂时无法导出': 'AppSpec has not been generated yet; export is unavailable',
  '正在打开 AtomKit Studio…': 'Opening AtomKit Studio…',
  '加载项目、工作稿、Agent Runs 与 Provider 状态': 'Loading project, working draft, Agent Runs and Provider status',
  '项目不存在或 Server 未启动': 'Project not found or the server is not running',
  '展开 Chat panel': 'Expand Chat panel',
  '工作稿保存失败': 'Failed to save working draft',
  'AppSpec 尚未生成': 'AppSpec not generated yet',
  'Agent 首次生成完成后，Preview、Code 和 Data 工作区会自动出现。':
    'After the first Agent generation completes, the Preview, Code and Data workspaces will appear automatically.',

  // ── studio/StudioTopBar.tsx ────────────────────────────────────────────
  '项目名称已保存': 'Project name saved',
  '重命名失败': 'Rename failed',
  'Studio 链接已复制': 'Studio link copied',
  '复制失败': 'Copy failed',
  '折叠聊天面板': 'Collapse chat panel',
  '项目名称': 'Project name',
  '工作区模式': 'Workspace mode',
  '跟随 Agent：自动滚动并突出 Agent 新进展':
    'Follow Agent: auto-scroll and highlight new Agent progress',

  // ── studio/ChatPanel.tsx ───────────────────────────────────────────────
  '当前 Run 正在执行，消息已加入持久化 Queue':
    'A Run is in progress; your message was added to the persistent Queue',
  '发送失败': 'Send failed',
  '答案已提交并恢复 Agent Run': 'Answers submitted; Agent Run resumed',
  '提交答案失败': 'Failed to submit answers',
  '已请求 Stop，Run 将在安全边界停止': 'Stop requested; the Run will halt at a safe boundary',
  '停止失败': 'Stop failed',
  '另一个 Run 正在执行：{status}': 'Another Run is in progress: {status}',
  '返回正在执行的 Run': 'Return to the running Run',
  'Agent 团队已准备好': 'The Agent team is ready',
  '输入业务想法，Mike、Emma、Bob、Alex 会通过后端协商生成可运行的 AppSpec。':
    'Describe a business idea; Mike, Emma, Bob and Alex negotiate on the backend to generate a runnable AppSpec.',
  '查看该 Run 的 Agent 过程': 'View the Agent process for this Run',
  '清除选中上下文': 'Clear selected context',
  // Quick-prompt module constants (rendered via t(prompt), not statically scanned)
  '改成绿色主题': 'Switch to a green theme',
  '增加搜索': 'Add search',
  '新增常见问题': 'Add an FAQ section',
  '完善发布检查': 'Improve publish checks',
  '向左查看更多快捷指令': 'Show earlier quick prompts',
  '向右查看更多快捷指令': 'Show more quick prompts',
  'Run 进行中；发送后会进入持久化 Queue…':
    'Run in progress; sending will enqueue the message in the persistent Queue…',
  '继续描述修改，Enter 发送，Shift+Enter 换行':
    'Continue describing changes. Enter to send, Shift+Enter for a new line',
  '向 Agent 发送消息': 'Send a message to the Agent',

  // ── studio/QuestionCard.tsx ────────────────────────────────────────────
  '输入你的答案': 'Enter your answer',
  '是 / 同意': 'Yes / Agree',
  '提交中…': 'Submitting…',

  // ── studio/WorkingProcess.tsx ───────────────────────────────────────────
  'Agent 团队正在协商…': 'The Agent team is negotiating…',
  '该运行暂无可回放的处理步骤；可切换到「Agent 消息」或「评审记录」标签查看持久化内容。':
    'This Run has no replayable processed steps yet; switch to the Agents / Reviews tabs to inspect persisted records.',
  '等待事件流或轮询恢复…': 'Waiting for the event stream or polling to resume…',
  '协商消息会持久化到 AgentMessage，并在刷新后通过 REST 恢复。':
    'Negotiation messages are persisted to AgentMessage and restored via REST after refresh.',
  '尚未产生提案与批评记录。': 'No proposals or critiques have been recorded yet.',

  // ── studio/QueueDock.tsx ───────────────────────────────────────────────
  'Queue 已清空': 'Queue cleared',
  'Queue 已恢复自动处理': 'Queue automatic processing resumed',
  'Queue 已暂停': 'Queue paused',
  'Queue 操作失败': 'Queue operation failed',
  '编辑失败': 'Edit failed',
  '恢复队列': 'Resume queue',
  '暂停队列': 'Pause queue',
  '清空队列': 'Clear queue',
  '保存': 'Save',
  '取消': 'Cancel',
  '立即发送': 'Send now',
  '编辑队列项': 'Edit queue item',
  '删除队列项': 'Delete queue item',

  // ── studio/HistoryDrawer.tsx ───────────────────────────────────────────
  '恢复到 v{version}？会复制该版本 Spec 创建一个新的恢复版本，不会删除现有历史。':
    'Restore v{version}? The Spec from that version is copied into a new restore version; existing history is not deleted.',
  '已创建恢复版本 v{version}': 'Restore version v{version} created',
  '恢复失败': 'Restore failed',
  'AI 摘要任务已完成或已刷新': 'AI summary task completed or refreshed',
  '摘要生成失败，确定性描述仍可用': 'Summary generation failed; the deterministic description is still available',
  '关闭历史面板': 'Close history panel',
  '加载版本历史…': 'Loading version history…',
  '版本加载失败': 'Failed to load versions',
  'Agent 完成首次生成后，这里会出现不可变版本、Diff 摘要和恢复操作。':
    'After the Agent completes the first generation, immutable versions, Diff summaries and restore actions will appear here.',

  // ── studio/PublishPopover.tsx ───────────────────────────────────────────
  '公开站点已更新': 'Published site updated',
  '应用已发布': 'App published',
  '发布失败': 'Publish failed',
  '下线公开站点？已有 Studio 项目和版本不会被删除。':
    'Unpublish the public site? Existing Studio projects and versions will not be deleted.',
  '公开站点已下线': 'Public site unpublished',
  '下线失败': 'Unpublish failed',
  '公开链接已复制': 'Public link copied',
  '当前线上版本独立于工作稿，更新后才会改变。':
    'The live version is independent of the working draft and changes only after an update.',
  '运行真实发布检查并创建公开 /p/:slug 链接。':
    'Run real publish checks and create a public /p/:slug link.',
  '公开访问地址': 'Public URL',
  '复制公开链接': 'Copy public link',
  '打开公开站点': 'Open public site',
  '在发现页展示（与公开链接访问相互独立）':
    'Show in Discover (independent from public-link access)',
  'Demo 未提供域名/SSL 管理': 'This Demo does not provide domain/SSL management',
  '考试 Demo 固定使用同主机 /p/:slug；自定义域名属于生产化 P2 能力。':
    'The exam Demo always uses the same-host /p/:slug path; custom domains are a production P2 capability.',
  '暂无检查结果，发布时服务端会再次校验。':
    'No check results yet; the server validates again on publish.',
  '存在失败检查，请先按提示修复；警告不会阻止发布。':
    'Some checks failed; fix them as prompted first. Warnings do not block publishing.',

  // ── studio/ProviderPopover.tsx ─────────────────────────────────────────
  '本次 Run 用量（真实 Provider 返回时显示）':
    'Usage for this Run (shown when returned by a real Provider)',
  'Demo 不显示伪造的 Atoms Credits；离线规则 Agent 不产生模型 Token 费用。服务端可配置并发、每 IP 速率和单 Run Token 预算。':
    'The Demo does not show fabricated Atoms Credits; offline rule Agents incur no model Token cost. The server can configure concurrency, per-IP rate limits and a per-Run Token budget.',

  // ── studio/VisualEditor.tsx ────────────────────────────────────────────
  '元素样式': 'Element style',
  '关闭样式面板': 'Close style panel',
  '发送修改请求': 'Send edit request',
  '背景颜色': 'Background color',
  '控件通过不可变 AppSpec Patch 保存；复杂改动会携带 Selector 交给 Agent。':
    'Changes are saved through immutable AppSpec patches; complex edits carry a Selector to the Agent.',

  // ── studio/CodeWorkspace.tsx ────────────────────────────────────────────
  '文件内容已复制': 'File content copied',
  'AppSpec JSON 已导出': 'AppSpec JSON exported',
  '项目源码 JSON 已导出': 'Project source JSON exported',
  '选择文件以查看生成的源码': 'Select a file to inspect generated source',
  '以下为当前版本真实生成的 React/HTML 源码（index.html、src/**），由模型生成并在 npm 沙箱中构建后用于预览与发布。':
    'These are the actual React/HTML source files generated for the current version (index.html, src/**), built in the npm sandbox for preview and publishing.',
  '搜索文件': 'Search files',
  '没有匹配文件': 'No matching files',
  '关闭 {path}': 'Close {path}',
  '所有代码视图均由 AppSpec 或服务端工件派生；Demo 不在线构建或执行任意生成代码。':
    'All code views are derived from the AppSpec or server artifacts; the Demo does not build or execute arbitrary generated code online.',

  // ── studio/DataPanel.tsx ───────────────────────────────────────────────
  '当前 AppSpec 还没有实体': 'This AppSpec has no entities yet',
  '让 Agent 增加客户、预约、订单、反馈等实体后，这里会自动生成可搜索、新增、编辑和删除的数据表。':
    'Ask the Agent to add entities such as customers, bookings, orders or feedback, and searchable tables with create, edit and delete actions will appear here automatically.',
  '所有写入都通过 `/api/projects/{projectId}/data/:entity` 持久化到演示数据库。':
    'All writes are persisted to the demo database via `/api/projects/{projectId}/data/:entity`.',
  '实体列表': 'Entity list',

  // ── studio/PreviewPane.tsx ─────────────────────────────────────────────
  '桌面预览': 'Desktop preview',
  '手机预览': 'Mobile preview',
  '刷新预览': 'Refresh preview',
  '回到首页': 'Back to home',
  '选择页面': 'Select page',
  '在新标签打开预览': 'Open preview in a new tab',
  '可视化编辑': 'Visual edit',

  // ── Studio 组 C：Chrome 文案补全（StudioPage / TopBar / 各面板） ────────
  // pages/StudioPage.tsx
  '对话': 'Chat',
  'Studio 工作区': 'Studio workspace',

  // studio/StudioTopBar.tsx
  'AtomKit — 返回首页': 'AtomKit — Back to Dashboard',
  '版本历史': 'Version history',
  '历史': 'History',
  '代码': 'Code',
  '数据': 'Data',
  '跟随中': 'Following',
  '未跟随': 'Not following',
  '服务商': 'Provider',
  'Provider 状态与设置': 'Provider status and settings',
  '已复制：Studio 链接已复制': 'Copied — Studio link copied',
  '分享 — 复制 Studio 链接': 'Share — Copy Studio link',
  '已复制': 'Copied',
  '分享': 'Share',
  '演示方案与 Provider 设置': 'Demo Plan and provider settings',
  '演示方案': 'Demo Plan',
  '更多操作': 'More actions',
  '打开完整预览': 'Open full preview',
  '导出 AppSpec JSON': 'Export AppSpec JSON',
  '复制 Studio 链接': 'Copy Studio link',
  'Provider 设置': 'Provider settings',
  '发布': 'Publish',

  // studio/ChatPanel.tsx
  'Agent 对话': 'Agent Chat',
  '{count} 个 Run': '{count} runs',
  '你': 'You',
  '已选择：{label}': 'Selected: {label}',
  'Agent 工作中': 'Agent working',
  '停止': 'Stop',
  '发送': 'Send',

  // studio/CodeWorkspace.tsx
  '// 工件加载中…': '// Loading artifact…',
  '// 暂无可用内容。': '// No content available.',
  '项目文件': 'Project files',
  '导出 JSON': 'Export JSON',
  '服务端导出': 'Server export',
  '打开的工件文件': 'Open artifact files',
  '复制': 'Copy',
  '未选择文件': 'No file selected',
  '选择文件以查看生成的工件': 'Select a file to inspect generated artifacts',

  // studio/DataPanel.tsx
  'Schema 驱动的 CRUD': 'Schema-driven CRUD',
  '实体 · {name}': 'Entity · {name}',
  '{count} 个字段 · 服务端持久化记录 · 项目级数据范围':
    '{count} fields · server-persisted records · project data scope',
  '{count} 个选项': '{count} options',
  '实时数据表': 'Live table',
  '查看实体字段结构': 'View entity schema',
  '必填': 'required',

  // studio/VisualEditor.tsx（含组件内 SHADOW_LABELS / FLOW_LABELS 动态 map）
  '可视化编辑器': 'Visual editor',
  '让 AtomKit 修改…': 'Ask AtomKit to change…',
  '圆角': 'Corner radius',
  '排列方向': 'Item flow',
  '水平排列': 'Horizontal',
  '垂直排列': 'Vertical',
  '背景': 'Background',
  '透明': 'Transparent',
  '阴影': 'Shadow',
  '无阴影': 'None',
  '小阴影': 'Small',
  '中阴影': 'Medium',
  '大阴影': 'Large',
  '点击选择区块或字段 · Esc 退出': 'Click to select a block or field · Esc to exit',
  '退出': 'Exit',

  // studio/QuestionCard.tsx
  '问题': 'Questions',
  '只读': 'Read-only',
  '待回答': 'Unanswered',
  '提交答案': 'Submit answers',

  // studio/HistoryDrawer.tsx
  '当前版本': 'Current',
  '恢复此版本': 'Restore',
  '重新生成摘要': 'Regenerate summary',

  // studio/QueueDock.tsx
  '提示词队列': 'Prompt queue',
  '队列（{count}）': 'Queue ({count})',

  // studio/ProviderPopover.tsx
  'Provider 与用量': 'Provider and usage',
  '执行方式': 'Execution',
  ' · Solo 快速路径': ' · Solo fast path',
  ' · 持久化协商': ' · persisted negotiation',
  '协议': 'Protocol',
  '接口地址（Base URL）': 'Base URL',
  '已配置模型': 'Configured model',
  '密钥': 'Key',
  '未配置': 'Not configured',
  '提示 Token': 'Prompt',
  '补全 Token': 'Completion',
  '合计 Token': 'Total',

  // studio/PublishPopover.tsx
  '发布应用': 'Publish application',
  '已上线': 'Live',
  '尚未发布': 'Not published',
  'Slug（/p/ 路径）': 'Slug (/p/ path)',
  '标题': 'Title',
  '描述': 'Description',
  '分类': 'Category',
  '网站': 'Website',
  '游戏': 'Game',
  '其他': 'Other',
  '可见性': 'Visibility',
  '公开': 'Public',
  '凭链接访问': 'Private link',
  '自定义域名': 'Custom domain',
  '发布检查': 'Publish checks',
  '下线': 'Unpublish',
  '更新站点': 'Update site',

  // studio/WorkingProcess.tsx
  '工作过程': 'Working Process',
  'Run {status}': 'Run {status}',
  '{model} · Alex + 校验器快速路径': '{model} · Alex + Validator fast path',
  '远程模型': 'remote model',
  'Alex + 校验器确定性快速路径 · 不调用远程模型':
    'Alex + Validator deterministic fast path · no remote model call',
  '持久化协商协议 · 不调用远程模型': 'persistent negotiation protocol · no remote model call',
  '模型 Agent': 'model agent',
  '已配置 Provider {provider} / {model} 仅记录用于审计；本次 Run 实际使用离线规则 Agent，未调用远程模型。':
    'Configured provider {provider} / {model} is recorded for audit, but this run used offline Rule Agents.',
  '处理步骤（{count}）': 'Processed steps ({count})',
  'Agent 消息（{count}）': 'Agents ({count})',
  '评审记录（{count}）': 'Reviews ({count})',

  // lib/provider.ts（非 React 模块，经 translateExternal 调用）
  '本地规则 Agent': 'Local Rule Agents',
  '单 Agent': 'Single Agent',
  '远程 Provider': 'Remote provider',

  // studio/event-labels.ts 中经 t(mapValue) 渲染的枚举/角色/来源标签
  // Run status
  '排队中': 'Queued',
  '已成功': 'Succeeded',
  '已停止': 'Stopped',
  '待审批': 'Awaiting approval',
  // Orchestration mode
  '确定性协商': 'Deterministic negotiation',
  '本地多 Agent': 'Local multi-Agent',
  '远程多 Agent': 'Remote multi-Agent',
  // Review verdict
  '通过': 'Approved',
  '阻断': 'Blocked',
  '驳回': 'Rejected',
  '修改后通过': 'Changes requested',
  '评论': 'Comment',
  // Proposal status
  '已提案': 'Proposed',
  '已接受': 'Accepted',
  '已拒绝': 'Rejected',
  '已修订': 'Revised',
  // Process / message roles
  'Mike · 负责人': 'Mike · Leader',
  'Emma · 产品经理': 'Emma · PM',
  'Bob · 架构师': 'Bob · Architect',
  'Alex · 工程师': 'Alex · Engineer',
  '校验器': 'Validator',
  '系统': 'System',
  // Version source
  '确定性生成': 'Deterministic',
  'AI 摘要': 'AI summary',
  '手动保存': 'Manual save',
  // Summary status
  '摘要就绪': 'summary ready',
  '摘要生成中': 'Generating summary',
  '摘要失败': 'Summary failed',
  // Free-prompt pending preview (no template selected)
  '美好即将展现': 'Something beautiful is on its way',
  '正在按你的需求生成应用，请稍候…': 'Generating your app from your requirements. Please wait…',
  '本次生成尚未完成，可在对话区查看原因并重试。': 'This generation did not finish. Check the chat for details and try again.',
};
