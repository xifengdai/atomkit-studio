# Atoms-like AI 应用生成平台：可实施设计文档

> 版本：v1.2（在 v1.1 登录后 Atoms IA、公开 Bundle 与 Help Center 校准基础上，增补 Provider 配置、真实多 Agent 协商、AI 版本摘要与 Dev Mode）\
> 日期：2026-12-25；实现复核：2026-12-26\
> 当前状态：M0–M6 本地实现与自动化验证已完成：`pnpm typecheck`（含 server 测试 tsconfig）、155/155 Vitest（12 个测试文件）、`pnpm build`、14/14 Playwright（11 条评审主流程 + 3 条响应式/无障碍回归）均在本工作区通过；生产式本地部署复核另修复 390px Studio/Public 横向溢出、CSS 隐藏文字后的图标按钮命名问题，并在扩展移动端面板/弹层回归时修复 Studio Data 面板缺少可选 DataScope 上下文导致的崩溃，详见 [`06` §3.4.1](./06-delivery-testing-and-submission.md#341-2026-12-26-本地部署完整-playwright-与移动端回归记录)；聊天历史复核进一步修复主聊天缺少 Run 摘要投影、进度询问误触发编辑、历史 Run/live Run 控制耦合、切换 Run 事件残留、终态 Run 常驻 SSE/轮询、未知 Run 深链 404 轮询和状态口语边缘召回，详见 [`06` §3.4.2](./06-delivery-testing-and-submission.md#342-2026-12-26-聊天历史进度询问与-live-run-查看状态修复)。第三轮收尾复审后又补齐 `在跑吗`/`运行完了吗` 等状态问法与无疑问标记短句的精度边界，将 Run 详情轮询收敛为仅对确定性 404 停止、瞬时错误保留恢复轮询，为终态事件 replay 增加一次有界重试和终态空态文案，并扩展 `/data`、`/root`、`/mnt`、`/Volumes` 与 Windows 路径脱敏；第三轮主修复复跑为 148/148 Vitest；定向复审双 `APPROVE` 后又吸收两个非阻塞建议（`做完/弄完/干完` 口语完成态与 canonical terminal-status helper 复用），最终复跑为 155/155 Vitest、typecheck/build、7/7 Studio 定向 Playwright 与 14/14 全量 Playwright。最终复核修复覆盖 Solo 远程降级身份、BYOK 密钥仅内存短期交接、重复引导响应原子恢复、Code Tab 键盘关闭、错误信息与嵌套 details 密钥脱敏、同 Provider/同 Origin 才继承服务端 Key、引导答复重放恢复、项目级 Run/Queue 进程内锁、Base URL 内嵌凭证拒绝、生产环境 Loopback Origin 独立开关、Provider Redirect 收敛以及 CAS 恢复后的失败安全。前述安全/并发加固完成后的代码复核曾给出 APPROVE（0 个 CRITICAL/HIGH/MEDIUM/LOW）；聊天历史加固后的第三轮独立复审发现 2 个 MEDIUM 与 2 个 LOW 边缘项，均已在最终代码中修复；两个定向复审均给出 `APPROVE`（0 个 CRITICAL/HIGH/MEDIUM/LOW），其非阻塞建议也已吸收，最终通过 155/155 Vitest、typecheck/build 与 14/14 Playwright 复验，定向复审结论以 [`06` §3.4.2](./06-delivery-testing-and-submission.md#342-2026-12-26-聊天历史进度询问与-live-run-查看状态修复) 的最终记录为准。安全复审确认无残留可利用的 CRITICAL/HIGH/MEDIUM 问题，其提出的 2 个 LOW 纵深防御项（Cookie 多键脱敏、请求日志/404 URL 敏感 query 脱敏）均已修复并复审关闭。安全复审另记录了无当前利用路径的信息性 regex 覆盖边缘（如非标准 `token[]`/`jwt` query 名或 JSON 编码 Cookie 头）；本应用没有 Cookie/Auth 机制，真实 Provider Key 还受 known-secret 字面量兜底，部署和调用仍应避免把密钥放入 URL。最终暂存文件数以 `git status`/`git diff --cached --stat` 为准。尚未在未获明确外部动作授权前 commit/push Git、创建公开 GitHub 仓库、部署 Online Demo 或填写最终飞书提交。公网部署仍需按 README 的 trusted proxy、单副本、限流与付费 Key 风险说明配置。2026-12-26 排版审计轮另修复 `/dashboard` 首页 H1 在 Chromium CJK 换行 + `::first-line` 渐变裁切 + 过紧行距下的绘制碎片（改为显式 accent span 与 CJK 安全行距），并修复 390px 下 Dashboard View all 控件被裁切、Studio Working Process 头部被 flex 压缩裁切两处移动端缺陷，预防性加固生成应用 Runtime 与 404 标记排版；新增 `e2e/typography-layout.spec.ts` 9 条回归，最终门禁为 155/155 Vitest、typecheck/build 与 23/23 Playwright（7 个 spec），详见 [`06` §3.4.3](./06-delivery-testing-and-submission.md#343-2026-12-26-首页标题文字碎片与全站排版裁切审计修复)。2026-12-26 应用户要求新增设置页全局中文/英文切换（零依赖 source-keyed i18n：中文源串即键、英文词典回退、`{token}` 插值、`useSyncExternalStore` + `translateExternal`、`atomkit.language` localStorage 持久化与 `<html lang>` 同步，约 30 个界面文件接入，新增 11 条词典完整性/单测），并修复 `/my-projects` 点击 Starred 仍返回全部项目的服务端缺陷（`GET /api/projects` 此前忽略 `filter`/`q`/`pageSize`，现按 `filter=starred` 加 `where.starred`、`q` 组合 name/prompt 模糊查询并收敛分页，新增 4 条服务端集成测试与 1 条 Playwright 回归；另新增 2 条全局切换 E2E）。独立只读 code-reviewer 复审结论为 APPROVE（0 CRITICAL/HIGH）；其提出的 1 个 MEDIUM（英文模式 Templates 搜索仅索引中文语料）已通过新增纯函数 `lib/template-search.ts`（同时索引规范中文与译文）+ 7 条 Vitest + 1 条 Playwright 修复，`pageSize` 非字符串查询形状的 LOW 也已加 `unknown` 守卫与 4 条钳制/形状测试。最终门禁为 181/181 Vitest（15 个文件）、`pnpm typecheck`（含 E2E tsconfig）退出码 0、`pnpm build` 通过（CSS 91.13 kB / JS 497.62 kB）与 27/27 Playwright（9 个 spec，41.7s），英文模式全路由/Studio 面板/预览/公开站巡检除语言按钮原生端名“中文”外无汉字外壳残留、无 pageerror；生成 AppSpec 与用户数据按数据层边界不做运行时翻译；完整性门禁仅覆盖字面量 `t()` 键、动态键目前靠人工/AST 与模板搜索单测锁定的结构边界已在 §3.4.4 如实记录。详见 [`06` §3.4.4](./06-delivery-testing-and-submission.md#344-2026-12-26-全局中英文切换设置页与-my-projects-starred-筛选修复)。\
> 2026-12-26 第四轮（用户三条实测反馈）：(1) `/templates/:templateId` 模板直达预览——可直接浏览器访问/分享，无状态 `POST /api/templates/preview-spec` 生成 AppSpec，新增第三个 DataScope `template` 与内存预览存储，复用真实 Runtime 导航与记录 CRUD，`使用此模板` 预填 Dashboard；(2) Automations 改为用户**手动创建/编辑**的全栈功能（不再从模板创建、不再是 localStorage 模拟）：截图契约双列 Modal（Task、创建新会话/使用已有会话单选卡与真实 Chat 下拉、Custom/Daily/间隔步进/时间/上海时区/重要更新通知、校验前禁用 Create、编辑复用预填），新增 `Automation/AutomationRun` 持久化模型、真实 `POST /:id/run-now`（202，new_chat 建真实 Project+初始 Run、existing_chat 走真实编辑 Run 或 Queue）、`main.ts` 内真实调度器（`AUTOMATION_SCHEDULER_ENABLED/INTERVAL_MS`，到期 CAS 认领并提前推进 `nextRunAt` 防重复触发），运行历史按真实 AgentRun 终态结算并深链 `/projects/:id?run=<agentRunId>`；(3) 首页多工作区：`Workspace` 表 + `/api/workspaces` CRUD + AppShell/Dashboard 切换器与 720px 管理 Modal，可创建多个并绑定 agentMode/model/Agent 子集，未绑定或未知 id 经 `resolveWorkspaceRuntime` 回退受保护内置 `local` 与系统默认，`atomkit.workspaceId` localStorage 持久化。新增 6 个 Vitest 文件共 +57 条（Automation 表单 17、计划推导 18、workspace store 6、模板预览存储 4、Automation API/真实执行/调度 CAS 6、Workspace API 6），新增 2 个 Playwright spec 共 +6 条（模板预览 3、工作区+Automations 真实执行 3）；E2E 还捕获并修复两个真实缺陷：预览页未走 `normalizeSpec` 导致 `theme.colors.primary` 白屏崩溃，以及工作区创建后重置 effect 与列表 refetch 快照的竞态（加 `isFetching` 守卫）。最终门禁：**238/238 Vitest（21 个文件）**、`pnpm typecheck`（含 server 测试与 E2E tsconfig）退出 0、`pnpm build`（CSS 105.11 kB / JS 538.23 kB）、**33/33 Playwright（11 个 spec，52.6s）** 指向 8899 生产式 Server；详见 [`06` §3.4.5](./06-delivery-testing-and-submission.md#345-2026-12-26-模板直达预览手动-automations-真实调度执行与多工作区)。本轮代码仅本地 `git add -A` 暂存，未 commit/push、未创建公开 GitHub 仓库、未部署 Online Demo、未更新飞书。\
> 2026-12-26 收尾（应用户反馈移除首页顶部“当前工作区”条）：Dashboard 冗余工作区条及其死 CSS/孤儿 i18n 词条删除，入口统一为 AppShell 左栏 chip（≤640px 底部导航保留头像圆钮）；迁移 E2E 时捕获并修复 rail 内 Modal 被 `backdrop-filter` 包含块压窄的真实缺陷——共享 `Modal` 改为 `createPortal` 到 `document.body`。复验 **238/238 Vitest（21 文件）**、typecheck/build、**33/33 Playwright（11 spec，约 72s）** 全绿，详见 [`06` §3.4.6](./06-delivery-testing-and-submission.md#346-2026-12-26-dashboard-顶部工作区条移除与-rail-modal-portal-修复)。\
> 2026-12-26 第五轮（全站中文化扫尾）：应用户反馈“切换语言后左栏、设置项及其他页面展示仍有英文/中英混排”，在保留默认 `zh-CN`、完整英文字典与英文 E2E 回归的前提下，完成外壳/六个一级页/Automations 全套/Studio 12 面板/Runtime/五套内置模板 AppSpec 内容的中文化；新增 `studio/event-labels.ts` 对服务端持久化英文事件标题与状态/角色/评审/版本枚举做展示层双轨映射（不改存储与 API），末尾再清理 30 个混排规范 key（`返回首页`、`浏览发现页`、`在发现页展示`、`二次创作`、`本地工作区`、`网页应用`、`新建自动化` 等），`Question` 兜底改为「问题」，E2E 选择器统一为中英双语正则 + 候选字符串 helper。最终门禁：**238/238 Vitest（21 文件）**、`pnpm typecheck` 退出 0、`pnpm build`（`index-B6WgME9A.js` 551.82 kB/gzip 176.00 kB、`index-CKBN_Svo.css`）、**33/33 Playwright（11 spec，1.1m，端口 8901 隔离库）** 全绿；品牌/机器标识/环境变量/工件名与服务端自由文本审计正文为刻意保留的英文边界。详见 [`06` §3.4.7](./06-delivery-testing-and-submission.md#347-2026-12-26-全站中文化扫尾左栏--设置--各一级页--studio--内置模板--e2e-双语选择器)。本轮仅本地改动与暂存，未 commit/push、未创建公开 GitHub、未部署、未更新飞书。**同日提交状态**：应用户「先在本地提交，不要 push」的明确指示，全部代码与设计文档（`01`–`08` 及 `06` 交付记录）已在本地特性分支 `xifengdai/docs-website-architecture-design` 完成一次完整 commit（提交前 build/typecheck/238 Vitest/卫生扫描全绿），仓库未配置 remote、分支无 upstream、**未 push**；面向笔试回收的简要提交说明按用户要求仅保留在本地工作区并加入 `.gitignore`，不纳入 Git 跟踪；公开 GitHub、部署与飞书仍冻结待批准，详见 `06` §3.4.7 末尾「提交后补记」。\
> 目标：先交付**可运行、可交互、有持久化、可公网访问、可继续扩展**的 Atoms-like Demo 主闭环；v1.2 新增能力按 [`08`](./08-v1.2-provider-multiagent-devmode.md) 的 P0/P1 分层实施，避免用不可点的假控件堆叠功能数量。\
> 资料边界：产品调研引用公开站点 `https://atoms.dev/`、`https://help.atoms.dev/en` 的公开页面、sitemap、前端资源路径、公开前端 Bundle，以及在已登录浏览器中进行的**只读界面走查**。文档只记录产品结构和交互事实，不复制私有笔试原文、飞书 Token、Cookie、账号标识、邮箱、浏览器历史、书签或其他凭证/个人信息。

---

## 1. 执行摘要

### 1.1 产品一句话

**AtomKit Studio（工作代号，可改名）** 是一个无需注册、但采用 Atoms 登录后产品外壳的 AI 应用生成工作台：用户从 `/dashboard` 的中央 Composer 或 `/templates` 选择起点，输入一句业务想法，后端在受控 `AppSpec` 领域内运行 Mike / Emma / Bob / Alex 多 Agent 提案、批评、返修、投票/仲裁与工具校验流程，生成一份受约束的 `AppSpec`，再由通用运行时渲染成可点击、可查询、可新增/编辑/删除数据的网页应用；生成结果可以在 `/projects/:projectId` 工作台继续用聊天、Questions、Queue、Code 工件、Visual Editor、History 与 Publish 流程迭代、保存带描述/AI 摘要的版本、回滚、发布到公开链接，并允许访客 Remix 成自己的新项目。系统默认内置火山方舟 Agent Plan 的 OpenAI Compatible Provider 预设；未配置 Key、Provider 故障或测试环境可降级到走同一协商协议的离线规则 Agent。`/my-projects`、`/discover`、`/templates`（含 `/templates/:templateId` 直达预览）、`/automations`（手动创建、真实调度执行与 Run 历史）、多工作区切换和 `/settings/account` 提供与真实 Atoms 相近且关键链路已接真实后端持久化的导航与状态骨架；设置等其余页面仍以本地演示数据和前端状态实现，工作区是匿名 Demo 内的松散分组而非注册/多租户权限边界，不伪装成完整多租户 SaaS。

### 1.2 为什么不做“任意代码生成 + npm 构建沙箱”

6–8 小时内若直接实现“LLM 生成任意 React/Node 代码 → 安装依赖 → 构建 → 沙箱运行 → 部署”，会把时间消耗在代码正确性、依赖安装、容器隔离、端口管理、文件系统和部署环境上，最终很可能只能演示静态页面。

本方案把 Agent 的产物收敛为一份**强类型、可校验、可版本化的应用描述协议 `AppSpec`**：

```text
自然语言需求
  → Agent 编排与生成事件
  → Zod 校验的 AppSpec JSON
  → 通用 AppRuntime 渲染页面与组件
  → 通用记录 API + SQLite 持久化
  → 不可变版本
  → 公开发布 / 访问 / Remix
```

这不是“只能做静态模板”：`AppSpec` 描述实体、字段、页面、导航、区块、主题、表单、表格和图表，运行时提供真实 CRUD、搜索筛选、表单校验、页面导航和数据持久化。它牺牲了无限代码自由度，换取了在有限时间内的**稳定性、安全性、可测试性和可部署性**。

### 1.3 最核心的 Demo 闭环

评审应能在 3–5 分钟内完成以下路径：

1. 打开 `/dashboard`（未登录也进入演示工作区），看到 Atoms 风格左侧导航、中央标题与 Composer、Discover/Projects/Templates 底部标签；点击一个示例 Prompt（如“客户跟进 CRM”或“咖啡店官网 + 预约”）。
2. 看到后端持久化的 Mike / Emma / Bob / Alex 协商过程、Working Process、工具调用卡、Question/Queue 状态和版本卡；界面同时标明当前是真实模型协商还是离线规则 Agent。
3. 工作台中央出现可操作的生成应用：导航、Hero、卡片、统计、表格、表单等。
4. 在生成应用中新增一条记录，刷新页面后数据仍在。
5. 在聊天中输入“把主题改成绿色，并把主标题改成……”，看到新版本和预览更新。
6. 打开 History Drawer 查看版本标题、描述、确定性 Diff 摘要与 AI 变更总结，回滚到旧版本，或在 Theme/Visual Editor 中调整主题和元素样式。
7. 点击 Publish，获得 `/p/:slug` 公开链接。
8. 无痕窗口打开公开链接，使用表单和数据能力；点击 Remix 复制为新项目。
9. 打开 GitHub 仓库，README 中有运行方式、架构说明、测试结果和已实现/未实现清单。

---

## 2. 笔试要求到设计决策的映射

> 下表只做工程自查，不复述私有文档原文。

| 要求/评估维度 | 本设计的落地方式 | 主要证据/验收方式 |
|---|---|---|
| 可运行网页应用 | React + Vite SPA，Fastify 提供 API 与生产静态资源 | 本地 `pnpm dev`；线上健康检查和首页可访问 |
| Atoms 式能力与 UI 体验 | Dashboard App Shell、中央 Composer、My Projects/Gallery、三栏 Studio、Chat/Agent Timeline、Preview、Inspector、Publish | 评审录屏或现场操作主流程；导航可进入 `/dashboard`、`/my-projects`、`/discover`、`/templates` |
| Agent 驱动生成“应用” | Agent Run/Event 编排，产出并校验 `AppSpec`，不是只返回文案 | `AgentRun`、`AgentEvent`、版本记录、SSE 事件流 |
| 生成结果可视化展示 | 统一 `AppRuntime` 渲染导航、页面、区块、表单、表格、图表 | 桌面/移动宽度预览；公开路由同样可渲染 |
| 真实交互，而非静态展示 | 生成应用内导航、搜索、筛选、弹窗/表单、CRUD、主题修改、发布、Remix | E2E 测试覆盖新增、刷新、修改、发布、Remix |
| 数据持久化 | Prisma + SQLite；部署时挂载持久化 Volume | 新增记录后刷新/重启服务仍存在；数据库文件位于 Volume |
| 基本使用流程 | Prompt → 生成 → 预览 → 对话修改 → 数据操作 → 发布 | 一条 Playwright 主流程测试 |
| 至少一个延展能力 | 同时规划 Data Studio、版本回滚、Remix、Discover；P0 至少完整实现版本回滚、Remix/Discover 和 Runtime 内记录浏览/CRUD，独立 Data Studio 表格工具为 P1 | 评审可操作多个衍生能力 |
| 可测试在线链接 | Docker 化，部署到 Railway/Render/Fly 等支持 Volume 的平台 | 无痕浏览器打开 `PUBLIC_BASE_URL/p/:slug` |
| 实际可用而非 PoC | 输入校验、错误态、加载态、空态、API 持久化、发布校验、测试和部署文档 | 关键 API 集成测试 + E2E |
| 无需注册 | 浏览器本地匿名 Workspace（`workspaceId=local` 或随机本地 ID），不做登录/注册；项目 ID 与 Slug 使用不可枚举随机值 | 无痕窗口可直接创建和体验；明确本地 Workspace 只是演示分区，不是安全边界 |
| 完成度与工程质量 | 共享类型/Schema、分层模块、不可变版本、统一错误响应、测试、Docker | 代码结构、测试报告、README |
| 工程思维与取舍 | 受限 DSL + 通用运行时 + 确定性生成兜底，明确裁剪任意代码沙箱/计费/认证 | 设计文档 ADR 与 README “关键取舍” |
| 用户体验 | 清晰的 Agent 状态、可恢复错误、明确的 Preview/Published 区别、响应式生成应用 | 加载/空/错误/成功四态；移动端预览 |
| 创新性与扩展性 | `AppSpec` 协议、Ark/OpenAI-compatible 可配置 Provider、受控多 Agent 协商引擎、AI 版本摘要、Remix 复制、数据驱动区块、可替换运行时 | 协商事件/提案/批评落库、Provider Status、版本摘要、测试与后续扩展路线 |
| 可交付性 | 公开 GitHub、在线 URL、README、测试命令、部署 Runbook、提交说明模板 | 最终提交清单逐项勾选 |

---

## 3. MVP 范围与优先级

### 3.1 P0：没有这些就不提交

1. **Atoms 风格 Dashboard 与应用外壳**
   - `/dashboard` 提供窄左侧导航：Home、Resources/Discover、Projects、Automations、Settings 入口，以及 Workspace/Upgrade 等演示状态区。
   - 中央保留 H1、大 Prompt 输入框、More/模式选择/提交、Slides/Games/Video 入口（可作为禁用或“Demo 范围外”提示）、Discover/Projects/Templates 标签和 View All。
   - `/my-projects` 优先贴近真实页面：Discover/Templates/Projects 资源 Tabs、All/Starred 标签、空态、项目卡片、Show More、基础卡片菜单和打开；页内搜索/Folder 管理属于明确标注的 Demo 增强，不冒充真实 `/my-projects` 原生能力。`/discover`、`/templates` 提供真实路由和静态/数据库列表。
   - 浏览器本地保存匿名 Workspace 偏好与最近访问；服务端默认使用 `workspaceId="local"`，避免把它误做成鉴权系统。

2. **项目工作台三栏布局与 Dev Mode 基础面**
   - 左：Chat / Agent 协商过程 / Working Process / 工具卡 / Questions / Queue Dock / 版本卡。
   - 中：Preview 浏览器式工具栏、设备宽度切换、页面/Hash 切换、刷新、Home、新标签打开、`AppRuntime`；可切换到 Code 工作区。
   - 中央工作区：Preview 浏览器工具栏/`AppRuntime`，或 Code 模式的可搜索文件树、Tabs、只读代码查看器、复制与 Export；右侧/抽屉承载 Build Plan、Data、Design。
   - History 使用左侧 Drawer 承载高保真版本卡、描述/Diff/AI 摘要与 Restore；Publish 优先使用紧凑 Publish Popover（状态、Slug/URL、Add domain 禁用说明、Settings、真实 checks、Publish/Update），完整字段进入 Modal/Tab。
   - 顶栏：项目名、History、Follow agents、Provider/Token/离线状态、Share、Publish、Open Preview、GitHub。
   - 兼容 `/chat/:projectId?block=Editor|Preview|History|Data` 到 canonical `/projects/:projectId` 面板/抽屉映射。

3. **可配置 Provider 与后端多 Agent 生成主链路**
   - `GET /api/provider/status` 与 `GET /api/provider/presets` 暴露 Ark Agent Plan/OpenAI-compatible/离线 Provider 状态；默认 Base URL 为 `https://ark.cn-beijing.volces.com/api/plan/v3`、默认 Model 为 `ark-code-latest`，Key 只从服务端环境变量或本次 Run 的临时 BYOK 请求获取。
   - `POST /api/projects` 创建 Project、首条用户消息和 AgentRun；后台多 Agent Runtime 持久化 AgentMessage、Proposal、Critique、Interaction、Queue 与 AgentEvent。
   - SSE 推送协商和运行事件，同时支持断线后按 Run ID 拉取/回放；刷新后可通过 REST 恢复完整协商记录。
   - 基础 Stop 为 P0：`POST /api/runs/:runId/stop` 在 Agent Turn/工具边界写入 `stopped` 状态；失败 Retry、Issue Card 和模拟 Resolve 列为 P1。
   - 真实模型不可用且模式为 Auto 时降级到离线规则 Agent，但事件和 Provider Status 必须如实标注；生成经过 Zod + 语义校验的 `AppSpec`，创建不可变 `AppVersion`。

4. **通用应用运行时**
   - 支持至少 8 个高复用区块：Navbar、Hero、Features、Stats、EntityTable、RecordForm、Cards/List、FAQ/CTA/Footer。
   - 支持页面导航、移动菜单、搜索/筛选、表单校验、加载/空/错误状态。
   - 支持基于实体定义的记录 CRUD。

5. **持久化数据服务**
   - SQLite + Prisma。
   - `EntityRecord` 以 `projectId + entityName + dataJson` 存储。
   - 所有字段按当前 `AppSpec.entities` 做白名单和类型校验。

6. **对话式迭代、History 与 AI 版本摘要**
   - 支持主题色/明暗/圆角/字体、Hero 文案、常见区块、实体字段等确定性修改。
   - 每次成功修改生成新版本，并立即生成结构化 Diff 与确定性描述；Provider 可用时异步生成 AI 变更总结。
   - History Drawer/Version 面板可查看标题、描述、AI 摘要、标签、创建者、时间和差异摘要，恢复旧版本采用“复制旧 Spec 并创建新版本”的非破坏方式。

7. **发布与公开访问**
   - Publish Popover/Modal 设置 Slug、标题、描述、Discover/可见性，并展示来自 `GET /publish/check` 的真实发布前检查；不伪造安全扫描。
   - `PublishedSite` 指向某个 `AppVersion`。
   - `/p/:slug` 公开渲染已发布版本并使用公开数据 API。
   - 发布后的后续编辑不会自动改变线上版本，必须点击 Update。

8. **Remix 与 Discover**
   - 公开页提供 “Remix this app”。
   - 复制已发布 Spec 和可选 Seed 数据到新项目，记录来源 Project/Version。
   - `/discover` 展示已发布且标记为可发现的示例应用。

9. **交付工程**
   - README、`.env.example`、`.gitignore`、Dockerfile、健康检查。
   - 核心单元/API 测试和至少一条 Playwright 主流程。
   - 部署到公网并在无痕窗口验证。
   - 推送 public GitHub 仓库。

### 3.2 P1：时间有余量时增强

- My Projects 增强组织能力：页内搜索、Folder 分组、多选删除、最近打开/名称排序和列表/网格偏好；Starred、基础重命名与卡片菜单已在 P0。
- 高保真 Gallery：Discover/Templates 分类、详情页、Saved/Latest 排序、模板详情和“Use template”。
- Automations 演示页：推荐自动化模板、空状态、本地创建的定时/事件 Automation 与 Run 历史（不接真实外部调度）。**2026-12-26 更新：该项已按用户反馈升级为手动创建/编辑 + 服务端持久化 + 真实后端调度/执行（进程内调度器与既有 Agent/Run/Queue 内核，非模拟），实现与测试证据见 [`06` §3.4.5](./06-delivery-testing-and-submission.md#345-2026-12-26-模板直达预览手动-automations-真实调度执行与多工作区)；外部 cron/分布式调度与邮件/Webhook 通知仍属未做的后续项。**
- Settings 演示页：Profile/Preferences/Build Credits/Cloud & AI/Provider/Billing/Disk/Workspace/Members/Connectors 的只读或本地状态版本；Provider 页支持查看 Ark 默认配置、掩码 Key、BYOK 临时 Key 和连通性测试。
- 独立 Data Studio 面板：在 Runtime 记录 CRUD 之上补完整表格浏览、筛选、JSON 预览和批量工具。
- Theme Studio：颜色、字体、圆角、密度、明暗模式表单，工作稿即时预览。
- 更完整的 Agent 协商可视化：Proposal/Critique/Vote/Arbitration 检查器、失败 Retry、Issue Card、模拟 Resolve；基础多 Agent 消息和 Stop 已在 P0。
- Dev Mode 高保真：Code 文件内容搜索/多 Tab/复制、Export Project ZIP、Queue 内联编辑/拖拽排序/Pause-Resume/Send now、Message Feedback、Token 用量图表。
- 轻量图表：纯 SVG/CSS 柱状图、环形占比图。
- Visual Editor 增强：在同一 Runtime 中通过 `data-block-id`/`data-field-path` 点选元素、浮动样式 Popover、多选和定向 Ask AtomKit 修改；基础样式 Patch 可随 P0 或 P1 时间余量实现。
- 生成项目 ZIP / AppSpec JSON / 派生 `site.ts` 风格内容工件导出。
- 简单访问统计：公开页面浏览量、Remix 次数。

### 3.3 P2：笔试后或生产化再做

- 真实用户体系、Workspace 成员、角色权限、私有项目、真实邀请和多 Workspace 切换。
- PostgreSQL、读写分离、对象存储、备份恢复。
- 任意代码生成、隔离容器/Firecracker、依赖缓存、预览域名和 SSL。
- 通用开放 Agent Harness、任意代码生成/执行、多模型 Race Mode、真实 Token 计费和 Credits/支付体系。
- Supabase/Stripe/GitHub/Google OAuth/MCP 等集成。
- 自定义域名、SEO/Ads Agent、数据分析看板。
- 移动端原生打包、多人实时协作、审计日志和合规扫描。

---

## 4. 关键架构决策（ADR 摘要）

| 决策 | 选择 | 原因 | 替代方案与放弃原因 |
|---|---|---|---|
| 生成产物 | 受约束 `AppSpec` JSON | 可校验、可渲染、可版本化、可测试，避免任意代码执行 | 任意 React/Node 代码生成：6–8h 内稳定性和部署风险过高 |
| 应用渲染 | 自建通用 `AppRuntime` + 区块注册表 | 与 `AppSpec` 强匹配，交互和数据契约可控 | 每项目独立 Vite 构建：需要文件系统、构建队列和沙箱 |
| 数据存储 | Prisma + SQLite，部署挂 Volume | 零外部依赖、真实 SQL/ORM、单文件备份方便 | 纯 JSON 文件：并发、查询和工程可信度较弱；首版 PostgreSQL：部署和本地启动更重 |
| 前后端关系 | 生产环境 Fastify 托管 Web 静态资源，同源 API | 一个服务、一个域名、部署简单、无 CORS 问题 | Vercel + 独立后端：SQLite Volume、环境变量和跨域配置更分散 |
| Agent 智能 | 后端多 Agent 协商 Runtime + 可配置 ModelProvider；默认内置火山方舟 Agent Plan/OpenAI Compatible 预设，无 Key、故障或测试环境降级到离线规则 Agent | 有 Key 时可跑真实模型协商；无 Key 时同一提案/批评/修订协议仍可稳定演示和自动化测试 | 把评审主流程强绑定在线 LLM：网络、配额、JSON 稳定性、成本和 Key 泄漏风险不可控；也不把受限域 Agent 夸大为通用自主 Agent |
| 版本模型 | Version 不可变；Project 保存工作稿指针 | 回滚、审计、Remix、Publish 边界清晰 | 原地覆盖 Spec：无法可靠回滚和区分 Preview/Live |
| 预览隔离 | 首版同一 React Runtime + 设备宽度容器；独立 `/preview` 路由 | 组件复用、状态和数据接入简单 | 首版 iframe + postMessage：隔离更好但选中/通信/调试成本高；列为后续增强 |
| 认证 | 明确不做注册登录，使用随机 ID/Slug 和严格输入校验 | 满足笔试“无需注册”，评审路径最短 | 自建 Auth：消耗时间且不是核心考察点；生产化必须补齐 |
| 扩展方式 | Block Registry + Entity Registry + Provider Port + Agent/Tool Registry | 新增区块、字段类型、模型供应商、Agent 角色和受控工具不影响核心流程 | 大量 if/else 硬编码：难以测试和扩展 |

---

## 5. 文档导航

1. [`01-target-analysis.md`](./01-target-analysis.md)：Atoms 公开产品架构、信息架构、核心流程、技术线索与借鉴边界。
2. [`02-system-architecture.md`](./02-system-architecture.md)：技术栈、进程/模块、代码结构、部署、安全、观测与环境变量。
3. [`03-domain-model-and-api.md`](./03-domain-model-and-api.md)：`AppSpec`、Prisma 数据模型、REST/SSE API、错误协议和关键校验。
4. [`04-agent-generation-and-runtime.md`](./04-agent-generation-and-runtime.md)：多 Agent 协商、事件契约、确定性/Ark Provider、运行时区块与数据流。
5. [`05-ui-ux-and-user-flows.md`](./05-ui-ux-and-user-flows.md)：路由、页面线框、Dev Mode 组件清单、关键流程、响应式与可访问性。
6. [`06-delivery-testing-and-submission.md`](./06-delivery-testing-and-submission.md)：分层排期、测试策略、部署 Runbook、提交清单、复盘模板和后续路线。
7. [`07-logged-in-product-review.md`](./07-logged-in-product-review.md)：基于登录后只读走查、公开 Bundle、帮助中心与二轮截图交叉验证的 Atoms 产品/交互清单、路由证据和 `my-atoms` 优先级映射。
8. [`08-v1.2-provider-multiagent-devmode.md`](./08-v1.2-provider-multiagent-devmode.md)：v1.2 增量契约：Ark Agent Plan Provider、真实多 Agent 协商引擎、AI 版本摘要、Dev Mode/Questions/Queue/History/Visual Editor 实施分级。
---

## 6. 建议的最终交付形态

```text
公开 GitHub 仓库
├── 可在线访问的 Demo URL（/dashboard 可创建，/my-projects 可找回项目，公开应用 /p/:slug 可访问）
├── README.md（功能、截图/GIF、架构、本地运行、测试、部署、取舍、AI 协作说明）
├── docs/atoms-demo-design/（本设计文档）
├── packages/shared（AppSpec、Agent Negotiation/Provider/Queue/Version Summary Zod Schema 与共享类型）
├── apps/server（Fastify + Prisma + Provider Registry + Multi-Agent Runtime + SSE + Runtime Data API）
└── apps/web（React + Vite + Studio/Dev Mode + History Drawer + Visual Editor + AppRuntime）
```

最终提交时应明确区分：

- **已实现并验证**：哪些流程可以现场点击。
- **仅设计/预留接口**：哪些能力在文档和接口层预留，但未在当前考试提交切片中完成。
- **生产化差距**：无登录、单数据库、无任意代码沙箱、无真实计费等，避免把 Demo 描述成完整 Atoms 替代品。
