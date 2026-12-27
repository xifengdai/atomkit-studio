# 06 · 分层交付计划、测试部署与笔试提交

> 目标：把前述架构落成一个**可运行、可公网访问、可测试、可说明取舍**的 Atoms-like Demo。本文按“先保证闭环，再补亮点”的顺序安排实施、验证、部署和提交材料。
> v1.2 更新：笔试范围在原 6–8 小时主闭环上新增 Provider 配置、后端持久化多 Agent 协商、版本 AI 摘要和二轮截图中的 Dev Mode 能力。实施顺序、测试矩阵、环境变量与提交话术以本文和 [`08-v1.2-provider-multiagent-devmode.md`](./08-v1.2-provider-multiagent-devmode.md) 为准；下文保留的 6–8 小时排期仅作为最小切片时间盒，不再把 Queue、Question、History Drawer、Code 工作区和基础 Visual Editor 一律视为可先砍掉的 P1。
>
> 2026-12-26 第一轮本地复核（移动端/无障碍轮次）：M0–M6 代码已在工作区完成，当时 `pnpm typecheck`、60/60 Vitest、`pnpm build`、11/11 Playwright 均通过。同日使用生产式本地服务 `bash e2e/support/start-server.sh`（`http://127.0.0.1:8899`，隔离 `/tmp/atomkit-playwright.db`）完成完整 Playwright 回归，并新增 3 条 390px 响应式/无障碍回归；代码复核后又扩展移动端 Studio 面板/弹层覆盖并修复 Data 面板 DataScope 崩溃。该轮的点-in-time 记录见 [§3.4.1](#341-2026-12-26-本地部署完整-playwright-与移动端回归记录)；最新聊天历史/第三轮收尾与定向复审后加固的 155/155 与 14/14 门禁以下一段、第三轮追加段和 [§3.4.2](#342-2026-12-26-聊天历史进度询问与-live-run-查看状态修复) 为准。
>
> 2026-12-26 聊天历史复核追加：针对手工浏览器测试发现的“消息对话未正常渲染、Agent 没有对话历史”，确认原始消息与 Agent 协商数据仍持久化，主聊天缺少 Run 投影且前端查看 Run/活跃 Run 状态耦合。已新增合并 transcript 读模型、同步只读进度报告、无意义编辑 no-op Run 保护、历史 Run/live Run 状态分离、Run 事件隔离与终态停止轮询，并补齐 DTO/脱敏/类型契约；第二轮复审后又将终态 Run 事件流改为一次性 JSON replay、修复未知 `?run=` 深链的 404 轮询/空面板、消除切换 Run 的一帧旧事件闪烁、补齐状态意图边缘语句与 Linux/JSON 转义路径脱敏。第二轮复审时的门禁为 `pnpm typecheck`（含 server 测试 tsconfig）、112/112 Vitest（11 个测试文件）、`pnpm build`、14/14 Playwright（11 条评审主流程 + 3 条响应式/无障碍回归）；详见 [§3.4.2](#342-2026-12-26-聊天历史进度询问与-live-run-查看状态修复)。
>
> 2026-12-26 第三轮独立复审追加：复审确认无 CRITICAL/HIGH，但指出状态口语正则仍有一组 MEDIUM 召回/精度缺口，以及 Run 详情轮询曾对任意 error 停止、终态事件一次性 replay 失败缺少重试/空态文案。最终代码补齐 `在跑吗`/`运行完了吗` 等问法并要求该族短句带疑问标记，抽出 `run-polling.ts` 仅对确定性 404 停止轮询，终态 replay 增加一次有界重试与终态空态文案，并补齐 `/data`、`/root`、`/mnt`、`/Volumes` 和 Windows 路径脱敏。第三轮主修复后门禁为 `pnpm test` 148/148（12 个测试文件）；两个定向复审均给出 `APPROVE`（0 个 CRITICAL/HIGH/MEDIUM/LOW），其非阻塞建议又补齐 `做完/弄完/干完` 口语完成态并用 canonical terminal-status helper 消除状态集合漂移，最终门禁为 155/155（12 个测试文件）、`pnpm typecheck`、`pnpm build`、Studio 定向 Playwright 7/7 与全量 Playwright 14/14；详见 [§3.4.2](#342-2026-12-26-聊天历史进度询问与-live-run-查看状态修复) 末尾“第三轮复审后的最终收尾”和“定向复审后的非阻塞收尾”。第 1 节复选框保留为原始 DoD 清单；实际已验证项、未验证项和外发阻塞以 [§8.4](#84-当前完成程度) 与根目录 README 的 “Honest completion status” 为准。
>
> 2026-12-26 第四轮（模板预览 / 手动 Automations 真实调度 / 多工作区）追加：应用户三条实测反馈，新增可直接浏览器访问的 `/templates/:templateId` 无状态预览（`POST /api/templates/preview-spec` + 第三个 DataScope `template` 与内存预览存储，复用真实 Runtime CRUD）；Automations 从 localStorage 模拟页升级为服务端持久化的手动创建/编辑功能（截图契约 Modal、`Automation/AutomationRun` 表、真实 `run-now` 执行、main.ts 内真实调度器与到期 CAS 认领，new_chat 建真实 Project+Run、existing_chat 走编辑 Run 或 Queue）；首页新增多工作区切换/管理（`Workspace` 表、模型/Agent/模式绑定、未绑定回退系统默认、保护内置 `local`、`atomkit.workspaceId` 持久化）。新增 6 个 Vitest 文件共 +57 条（238/21 全量）与 2 个 Playwright spec 共 +6 条（33/11，52.6s），typecheck/build 全绿；E2E 过程中定位并修复预览页未规范化 theme 导致的白屏崩溃与工作区创建后列表快照竞态回退两个真实缺陷。详见 [§3.4.5](#345-2026-12-26-模板直达预览手动-automations-真实调度执行与多工作区)。同日收尾应用户反馈移除 Dashboard 顶部冗余“当前工作区”条，工作区入口收敛到左栏 chip；迁移 E2E 时捕获并修复 rail 内 Modal 被 `backdrop-filter` 包含块压窄的缺陷（共享 `Modal` 改为 Portal 到 `document.body`，移动端底部导航保留头像 chip），复跑 **238/238 Vitest（21 文件）** 与 **33/33 Playwright（11 spec）** 全绿，详见 [§3.4.6](#346-2026-12-26-dashboard-顶部工作区条移除与-rail-modal-portal-修复)。
>
> 2026-12-26 第五轮（全站中文化扫尾）追加：针对“切换语言后左栏、设置项及其他页面展示仍是英文/中英混排”的反馈，在不破坏 zh⇄en 切换与英文字典门禁的前提下，完成外壳、库页、Automations、Studio、Runtime 与五套内置模板 AppSpec 内容的中文化；新增 `studio/event-labels.ts` 对服务端持久化英文事件/枚举做展示层双轨本地化，最后清理 30 个残留混排规范 key（含 Dashboard/Discover/NotFound/Automation/Publish 等）与 `Question` 兜底，E2E 选择器统一为中英双语（含候选字符串 helper）。最终 **238/238 Vitest（21 文件）**、`pnpm typecheck`、`pnpm build`（`index-B6WgME9A.js`）与 **33/33 Playwright（11 spec，1.1m）** 全绿；保留英文的边界（品牌/机器标识/服务端自由文本审计正文）与未外发声明见 [§3.4.7](#347-2026-12-26-全站中文化扫尾左栏--设置--各一级页--studio--内置模板--e2e-双语选择器)。

> 2026-12-26 第六轮（真实 Model Brain 接通修复 + 运行时 AI Assist 切片）追加：配置服务端 `ARK_API_KEY` 后定位「对话仍是预设文案」三层根因（旧 8899 进程显式空 Key + `MULTI_AGENT_MODE=deterministic` 压制 dotenv 注入；设置页浏览器 Key 仅用于 `/provider/test` 连通测试、不随 Run 发送；`ark-code-latest` 隐藏推理 token 占满小 `max_tokens` 导致 HTTP 200 但 `content` 为空、一次失败即永久降级），以通用 `ChatRequestDTO.disableReasoning` 意图映射 Ark 专属 `thinking:{type:'disabled'}`，并给 Brain 调用加 1200 token 地板与一次 2400 扩容重试；真实 Team Run 全程 `multi-agent-real`、零降级消息。该修复作为独立本地提交 `abfac71` 落在 `0d4f12a` 之上（未 push、仓库无 remote）。随后按用户选定范围新增**生成应用内可选 AI 动作**（记录摘要 / 智能分类 / 应用内助手）：shared 确定性派生动作白名单（`AppSpec.ai` 可关，旧 Spec 默认开），服务端三个代理端点（项目态 status/actions + 公开 `/p` actions），内存固定窗口配额（项目 200 次/日 + 120k tokens/日；公开每站点 100 次/日 + 每 IP 20 次/小时，IP 仅存 sha256+进程随机盐哈希），浏览器伪造 Key/BaseURL 被 Zod strip，远程模型任何失败都静默降级到确定性本地引擎；前端在 RecordForm/编辑 Modal 字段旁渲染「✨ AI 摘要 / AI 智能分类」（跨字段读源，采用只写表单 state、保存仍走原校验与记录 API），并以 Portal 挂载右下角 AI 助手抽屉（仅 `/preview/:id` 与 `/p/:slug` 独立运行时显示）。最终 **276/276 Vitest（26 个文件）**、**35/35 Playwright（12 个 spec，约 1.2 分钟）**、`pnpm typecheck`（5 个 TS 工程）与 `pnpm build` 全绿（web 产物 `index-CgWs9RWM.js`），另在 8899 运行的真实 Ark 服务上对三类动作完成只读/低耗冒烟，均返回 `engine:"model"` 且配额扣减正确。运行时 AI 全部代码（20 个文件）与本文档更新**截至记录时仍在工作树未提交**（用户选择先本地试用再决定提交方式）；详见 [§3.4.8](#348-2026-12-26-真实-model-brain-接通修复与运行时-ai-assist-切片)。

> 2026-12-27 需求驱动生成 + React/HTML 代码沙箱追加：线上测试「请使用 React 生成一个可直接运行的 2048 小游戏…」时，`detectTemplate` 无 2048/游戏关键词且无游戏模板，全 0 分回退 `landing`（Nova 发布页）；`createTemplateSpec` 对未知模板也同样回退 `landingSpec`；模型只写协商文案不改 AppSpec，最终 v1 保存为 Nova。随后完成两件事：①**需求 → AppSpec**：shared 需求合成（2048/数字合并类 prompt 直接生成可玩的 `game2048` AppSpec，含按 prompt 派生的玩法特性、分数实体与页面），并新增 `appspec-generator.ts` 模型驱动初始/编辑生成（严格 Zod+语义校验、ID/实体绑定归一、规模上限与字符串裁剪、一次纠错重试、确定性回退与脱敏原因、`spec.generated`/`spec.generation.fallback` 事件与 token 记账），接入单 Agent 与多 Agent 的 initial/edit Run；②**需求 → React/HTML 代码 + npm 构建沙箱**：显式 React/HTML/JS/游戏需求走 `code-generator.ts`（模型输出受限源码文件；离线 2048 回退为确定性 React 2048 源码），`code-sandbox-service.ts` 在临时工作区以固定受信 `package.json`/`vite.config.mjs`、本地离线 `node_modules`、净化环境与超时/体积上限运行 `npm run build`，构建产物内联为单 HTML 并以严格 CSP（`script-src 'unsafe-inline'`、`connect-src 'none'`）在无同源权限的 sandboxed iframe 中预览；预览页、Studio、公开 `/p/:slug`、版本恢复与 Remix 全部接入 `artifactKind`/代码构建元数据。门禁：`pnpm typecheck`（含 server 测试与 E2E TS）通过、**339/339 Vitest（34 文件）**、`pnpm build`（web `index-DWbuBTF-.js`）、**42/42 Playwright（15 spec，1.2 分钟）**；8899 真实 Ark Key 冒烟：2048 prompt 由模型生成 4 个源码文件并在沙箱构建成功（`code.generated source=model`）、发布后 `/api/public/sites/:slug/code/index.html` 返回 200，读书笔记 prompt 由模型生成 `读书笔记` AppSpec（Book 实体）并成功保存 v1。详见 [§3.4.9](#349-2026-12-27-需求--appspec-模型生成与-reacthtml-代码-npm-构建沙箱)。

---

## 1. 完成定义（Definition of Done）

笔试 Demo 达到以下条件才算可提交：

### 1.1 产品闭环

- [ ] 打开 `/` 自动进入 `/dashboard`；无需注册，可通过示例 Prompt 或自由输入创建项目。
- [ ] `/dashboard`、`/my-projects`、`/discover`、`/templates`、`/automations`、`/settings/account` 均可从 App Shell 进入且无死按钮。
- [ ] 创建后进入 Studio，能看到 Agent 步骤、工具/活动事件和 Version 结果。
- [ ] 中央 Preview 由 `AppSpec + AppRuntime` 渲染，不是静态截图。
- [ ] 至少一个业务实体支持新增、查询、编辑、删除或状态流转。
- [ ] 刷新浏览器后项目、版本、消息和业务数据仍存在。
- [ ] 可通过 Chat 或右侧面板完成至少一次有效修改，并生成新版本。
- [ ] 可查看版本列表，并能基于历史版本非破坏式恢复为新版本。
- [ ] 可 Publish 出 `/p/:slug` 公开链接。
- [ ] 无痕窗口可打开公开链接并完成一次真实数据写入。
- [ ] 公开应用支持 Remix，复制为新项目后可继续编辑和发布。
- [ ] `/discover` 能看到已发布应用入口，`/dashboard` 底部 Discover/Projects/Templates Tabs 与 `View All` 可跳转。
- [ ] `/chat/:projectId?block=Editor|Preview|History|Data` 可兼容进入同一 Studio 状态，真实 ID 不写入文档或代码示例。
- [ ] `GET /api/provider/status` 能如实返回 Ark/OpenAI-compatible/Deterministic Provider、Key 是否配置、当前协商模式和能力位；响应绝不包含 Key 明文。
- [ ] 一次生成至少持久化 AgentMessage/AgentEvent；P0 包含 Proposal/Critique/Decision 或等价 Negotiation 记录，并可通过 REST/SSE 恢复。
- [ ] Question Card 可提交、刷新后显示已回答只读状态；Queue 可持久化、列出、删除并在 Run 空闲后按序发送（Pause/拖拽/内联编辑可按 P1 完成度标注）。
- [ ] History Drawer 展示版本标题、描述、确定性 Diff/Highlights、AI 摘要状态、创建者、时间、Tag 和 Restore；AI 摘要失败不阻断版本创建。
- [ ] Code 工作区至少支持文件树、搜索、Tab、只读代码、复制和 JSON 工件导出；ZIP 与 JSON Spec 编辑可为 P1。
- [ ] Publish Popover 展示真实发布状态、`/p/:slug` URL、Slug 编辑、Settings 和发布检查；不展示伪造安全扫描。

### 1.2 工程质量

- [ ] `pnpm install`、`pnpm build`、`pnpm test` 可在干净环境执行。
- [ ] 服务端启动时自动执行或文档明确给出 `prisma migrate deploy`。
- [ ] `/api/health` 检查数据库，线上平台健康检查通过。
- [ ] 前端构建产物由 Fastify 同源托管，刷新 `/p/:slug` 不 404。
- [ ] 生产数据库位于持久化 Volume；服务重启后数据仍在。
- [ ] 核心生成、校验、记录和发布流程有自动化测试。
- [ ] 主路径至少有一个 Playwright E2E 或等价自动化录屏/脚本验证。
- [ ] README 包含在线地址、截图/GIF、本地运行、测试、部署、完成度和取舍。
- [ ] GitHub 仓库为 public，不含密钥、私有笔试原文、Cookie、Token 或个人手机号。

### 1.3 评分材料

- [ ] 飞书笔试文档已创建副本，标题按要求标注姓名。
- [ ] 副本末尾“笔试结果回收”处粘贴 Online Demo 和 Public GitHub 链接。
- [ ] 写清实现思路、关键取舍、已完成/未完成、后续优先级。
- [ ] 在线链接在无痕窗口和手机视口下验证。
- [ ] 提交前把笔试文档链接发给对接 HR。

---

## 2. v1.2 实施里程碑与优先级

> 完整 P0 + 精选 P1 的现实估算约 12–18 小时；若考试时间仍只有 6–8 小时，先交付 M0–M4 与 M6 的最小可提交切片，M5 中未完成的高保真控件必须从 UI 隐藏或明确标为 Roadmap，不能保留死按钮/假状态。详细契约见 [`08`](./08-v1.2-provider-multiagent-devmode.md)。

| 里程碑 | 预估 | 必须产出 | 验收重点 |
|---|---:|---|---|
| M0 工程骨架与共享契约 | 0.5–1h | pnpm workspace、TS/Vitest/ESLint、Fastify/Vite/Prisma、`packages/shared` Provider/Negotiation/Queue/Interaction/VersionSummary Schema | 空仓库可 install/test/build；环境变量校验通过 |
| M1 数据与 Provider | 1.5–2.5h | Prisma 模型/migration、SQLite、Provider Registry、Ark/OpenAI-compatible Adapter、Deterministic Provider、Credential Vault、`/provider/status` | 无 Key 可启动；有假 Key 时 Adapter 请求可被 Mock 测试；日志/响应无 Key |
| M2 多 Agent 协商与 Run/SSE | 3–4h | Agent 定义、Blackboard、Tool Gateway、Negotiation Engine、Rule/Model Brain、AgentMessage/Proposal/Critique/Interaction/Queue 持久化、SSE 回放、Stop | Scripted Provider 可复现提案→批评→返修→共识；刷新可恢复；auto 失败会如实降级 |
| M3 项目/版本/生成主链路 | 2–3h | Project/Message/Run API、AppSpec 生成与 Patch、语义校验、AppVersion、确定性 Diff/描述、异步 AI Summary、Restore | CRM/Website 主路径成功；版本不可变；摘要失败不影响版本 |
| M4 Studio/Dev Mode 主界面 | 3–5h | App Shell、Dashboard、Studio、`/chat` alias、TopBar、Working Process、Questions、Queue Dock、Preview Toolbar、Code 工作区、History Drawer、Publish Popover | 所有 P0 控件接真实 API/SSE；无伪造 Credits/安全扫描 |
| M5 Runtime/数据/Visual Editor | 2–4h | Block Registry、动态 CRUD、公开 `/p/:slug`、Remix/Discover、Visual Editor 选择与样式 Patch、Feedback/导出等 P1 | 数据刷新/重启仍在；Visual Patch 创建工作稿变更和版本；公开页可用 |
| M6 测试、部署与提交材料 | 2–4h | Unit/API/E2E、Docker/Volume、公网冒烟、README、截图/GIF、飞书模板真实完成度 | 干净环境可复现；公开 URL 无痕可测；未实现项诚实列出 |

**v1.2 裁剪顺序（时间不足时）：**

1. 先砍 Visual Editor 多选/高级样式、ZIP、JSON Spec 编辑、Feedback 分析图表、Queue 拖拽排序/内联编辑等 P1 增强，但保留可用的基础样式 Patch 或直接隐藏入口。
2. 再砍 Plan 阻塞审批、独立 Data Studio 高级筛选、Chart 区块、Automations 模拟器等高成本旁支。
3. 可降低 AI Summary 为确定性摘要 + `summaryStatus=skipped`，但 History 版本描述/Diff 不能砍。
4. 可把真实模型协商降为离线规则 Agent，但必须在 Provider Status、Run 记录、UI 和 README 标明 `multi-agent-local`，不能冒充真实 LLM 自主协商。
5. **不砍**：项目创建、Run/事件/协商记录、AppSpec Runtime、记录 CRUD、版本/Restore、Question 回答恢复、Queue 基础持久化与排空、Code 只读工件、Publish/Public/Remix/Discover、测试、部署和真实完成度说明。

---

## 2A. 6–8 小时压缩基线（v1.1，仅作时间盒参考）

> 以下为早期 8 小时主闭环排期；v1.2 新增项应以第 2 节里程碑为准。建议使用一段完整、不被会议打断的 6–8 小时。如果只有 6 小时，严格执行每阶段的 P0 裁剪。

### 2.1 阶段总览

| 时间 | 目标 | 必须产出 | 超时裁剪 |
|---|---|---|---|
| 0:00–0:30 | 工程骨架 | pnpm workspace、TS、共享 Schema、基础脚本 | 不配置复杂 CI |
| 0:30–1:30 | 服务端与数据库 | Fastify、Prisma、Project/Run/Version/Health | 先 SQLite，不接外部 DB |
| 1:30–2:30 | Agent 主链路 | PromptAnalyzer、DeterministicGenerator、Orchestrator、SSE | 延迟调到 0，少做动画 |
| 2:30–4:00 | Shell、Studio 与 Runtime | AppShell、Dashboard、Studio、Chat 事件、核心区块和表单表格 | 只做 Dashboard + CRM 模板和 6–7 个核心区块；次级页面用统一 Mock 面板 |
| 4:00–5:00 | 数据能力 | Record API、动态表单、表格 CRUD、Studio 基础 Data 面板 | Runtime 内 CRUD 必须完整；独立 Data Studio 的筛选/JSON 预览可降为 P1 |
| 5:00–6:00 | 迭代/发布闭环 | Chat Patch、Versions/Restore、Publish、Public、Remix/Discover | Theme Studio 只保留颜色或并入 Chat |
| 6:00–6:45 | 测试与修复 | 单元/API/E2E 主路径、移动端检查、Bug Bash | E2E 至少保留一个主流程 |
| 6:45–7:30 | 部署与材料 | Docker、Volume、公网冒烟、README、截图/GIF | 先部署成功，再补 GIF |
| 7:30–8:00 | Buffer 与提交 | 线上回归、GitHub public、飞书副本、提交 HR | 停止加功能，只修阻断问题 |

### 2.2 0:00–0:30：初始化 monorepo

建议结构：

```text
.
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── .nvmrc
├── .gitignore
├── .env.example
├── apps/
│   ├── web/
│   └── server/
└── packages/
    └── shared/
```

参考根 `package.json` 脚本：

```json
{
  "name": "atomkit-studio",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "engines": { "node": ">=20" },
  "scripts": {
    "dev": "pnpm --parallel --filter @atomkit/server --filter @atomkit/web dev",
    "build": "pnpm --filter @atomkit/shared build && pnpm --filter @atomkit/web build && pnpm --filter @atomkit/server build",
    "test": "pnpm --filter @atomkit/shared test && pnpm --filter @atomkit/server test && pnpm --filter @atomkit/web test",
    "test:e2e": "pnpm --filter @atomkit/web test:e2e",
    "db:migrate": "pnpm --filter @atomkit/server prisma migrate dev",
    "db:deploy": "pnpm --filter @atomkit/server prisma migrate deploy",
    "db:seed": "pnpm --filter @atomkit/server prisma db seed"
  }
}
```

检查点：

- `node -v` 使用 Node 20/22；如本机为更高版本且 Prisma 报错，用 nvm 切到 `.nvmrc` 指定的 Node 22 LTS。
- `pnpm -v` 正常；必要时 `corepack enable && corepack prepare pnpm@10 --activate`。
- 共享包能被 server/web 引用。
- Git 初始提交一次骨架，后续每个阶段至少一个 commit，便于回滚。

### 2.3 0:30–1:30：Fastify、Prisma 和核心表

按 `03-domain-model-and-api.md` 先实现最小可运行模型：

1. `Project`
2. `Message`
3. `AgentRun`
4. `AgentEvent`
5. `AppVersion`
6. `EntityRecord`
7. `PublishedSite`

实施顺序：

1. 写 `prisma/schema.prisma`，使用 SQLite 和 String JSON。
2. 生成第一个 migration。
3. 实现 `GET /api/health`，执行 `SELECT 1`。
4. 实现统一 Envelope、错误处理、Zod 环境变量校验。
5. 实现 `POST /api/projects`：创建 Project、首条 UserMessage、Queued Run。
6. 先不接真实 Orchestrator，可让 Run 在后台简单生成固定 CRM Spec。

检查点：

```bash
pnpm db:migrate
pnpm --filter @atomkit/server dev
curl http://localhost:8787/api/health
curl -X POST http://localhost:8787/api/projects \
  -H 'content-type: application/json' \
  -d '{"prompt":"做一个客户跟进 CRM","templateId":"crm"}'
```

### 2.4 1:30–2:30：Agent 生成、事件和 SSE

优先实现确定性链路，不接 LLM：

1. `PromptAnalyzer`：模板、语言、名称、颜色和关键实体识别。
2. `buildInitialSpec(template, analysis)`：返回合法 `AppSpec`。
3. `validateAppSpec(spec)`：结构之外的引用和唯一性校验。
4. `Orchestrator`：
   - Run `queued → running → succeeded/failed/stopped`。
   - 顺序写 `AgentEvent`。
   - 创建 `AppVersion`。
   - 更新 Project `workingSpecJson/currentVersionId/status`。
5. `GET /api/runs/:runId/events`：
   - 先回放历史事件。
   - 再订阅 EventBus。
   - 15 秒心跳。
6. 前端先可用简单 Event Log 验证，不急于做精美 Agent 卡片。

时间盒：如果 SSE 代理或连接状态浪费超过 20 分钟，前端降级为每 1.5 秒轮询 Run + Events；保留 SSE 路由，但不要让实时性阻塞主链路。

### 2.5 2:30–4:00：App Shell、Dashboard、Studio 与 Runtime

建议实现顺序：

1. React Router 路由和 API Client；`/` 重定向到 `/dashboard`。
2. `AppShell`：桌面固定侧栏、移动抽屉、Home/Resources/Projects/Automations/Settings 导航；未实现入口打开“Demo Roadmap”提示，不允许死按钮。
3. Dashboard：标题、Prompt Textarea、示例 Chips、Build/Plan 与 Team 控件、提交跳转；底部 Discover/Projects/Templates Tabs 先用静态/API 数据。
4. Studio 三栏骨架：Chat、Preview、Inspector Tabs。
5. TanStack Query 拉取 Project/Spec/Messages/Versions。
6. Runtime 最小渲染：
   - `ThemeVariables`
   - `AppNav`
   - `HeroBlock`
   - `FeaturesBlock`
   - `StatsBlock`
   - `EntityTableBlock`
   - `RecordFormBlock`
   - `FooterBlock`
7. 先让 CRM 模板完整可用，再补 Booking/Cafe。

P0 页面：

- `/dashboard`
- `/my-projects`（至少列表/空态/Star/打开）
- `/discover`（至少已发布卡片网格）
- `/projects/:projectId`
- `/preview/:projectId`
- `/p/:slug`

`/templates`、`/automations`、`/settings/account` 若时间不足，可使用高保真前端 fixture、localStorage 和统一 “Demo mock data” 面板；但路由、导航、加载/空/错误态和基础交互必须可点。不要把它们降级成 Dashboard 内无路由锚点，否则与真实 Atoms IA 差距过大。

### 2.6 4:00–5:00：记录 CRUD 与基础 Data 面板

后端：

- `GET/POST /api/projects/:projectId/data/:entityName`
- `PATCH/DELETE /api/projects/:projectId/data/:entityName/:recordId`
- Public Slug 对应四组端点。
- 根据 Spec 中 EntityField 动态构造 Zod Schema，剥离未声明字段。

前端：

- `RuntimeDataProvider` 根据 project/public scope 切换 Client。
- `DynamicRecordForm` 支持 text/textarea/number/email/select/date/boolean。
- `EntityTableBlock` 支持列表、搜索、分页、新增、编辑、删除。
- Studio 的基础 Data 面板复用同一表单和表格组件；完整独立 Data Studio（复杂筛选、JSON 预览、批量操作）列为 P1。

检查点：新增一条记录 → 刷新 → 编辑 → 删除，全部成功；非法 entity/field 返回 400/404，不能读写任意集合。

### 2.7 5:00–6:00：Chat 迭代、版本、发布和 Remix

按以下优先级：

1. Chat 发送修改消息并触发新 Run。
2. `SpecPatcher` 先支持：
   - 改主题色/明暗模式。
   - 改应用名/Hero 标题。
   - 增加 FAQ/Feature。
   - 给实体增加简单字段。
3. 每次成功 Patch 创建新版本。
4. Versions Panel 展示列表；Restore 复制旧 Spec 为新版本。
5. Publish Panel：Slug、标题、描述、Discover、检查清单。
6. `GET /api/public/sites/:slug` 与公开 Data API。
7. `/p/:slug` 使用已发布 Version Spec。
8. Remix 复制 Spec、版本和可选记录。
9. Discover 调用 `GET /api/discover`（服务端从 `PublishedSite` 投影公开卡片）。

如果时间紧张，按以下顺序砍（v1.2 修订，覆盖旧的“先砍消息队列/Visual Editor”方案）：

1. 先砍 Queue 拖拽/内联编辑/Pause 高级交互、Visual Editor 多选和高级控件、Chart、Plan Approval、ZIP/JSON 编辑等 P1 增强；保留 Queue 基础持久化/删除/自动排空、Question 恢复、Code 只读查看和 History Drawer。
2. 再砍 Theme Studio 独立表单，只保留 Chat 改色和 Visual Editor 中少量语义样式 Patch。
3. 再砍 Booking/Cafe 之外的模板差异，统一走 generic/CRM-like。
4. 可将模型协商降级为离线规则 Agent、AI Summary 降级为确定性摘要，但必须如实标注模式。
5. 不砍 Version/描述/Diff/Restore、Publish、Public、Remix、Record CRUD、Provider Status 和协商/事件持久化。

### 2.8 6:00–6:45：测试、Bug Bash 和响应式

- 运行类型检查、构建、单元/API 测试。
- 跑一次完整 Playwright 主路径。
- 用 390px 视口检查公开应用。
- 打开浏览器 Console/Network，修复红色错误和 4xx/5xx（预期的校验 4xx 除外）。
- 准备演示数据：3–6 条真实、干净、无隐私的示例记录。
- 删除可能导致评审误解的测试脏数据。

### 2.9 6:45–7:30：部署和 README

- 构建 Docker 镜像并本地运行生产模式验证。
- 创建线上服务和 `/data` Volume。
- 设置环境变量。
- 执行 migration deploy。
- 部署后按第 6 节 Runbook 做公网冒烟。
- README 写清 Demo URL、测试账号“无需登录”、功能、架构、本地启动、测试、部署和取舍。
- 截取 `/dashboard`、App Shell 一级页面、Studio 生成过程、Preview CRUD、Publish/Public 页面；若有时间录 30–60 秒 GIF。

### 2.10 7:30–8:00：提交材料和最终回归

- 冻结功能，只修阻断 Bug。
- 确认 GitHub public 链接可无痕访问。
- 确认 Online Demo 可无痕访问。
- 完成飞书副本填写。
- 用手机打开 `/p/:slug` 做最后检查。
- 把飞书文档链接发给 HR。

---

## 3. 测试策略

### 3.1 测试金字塔

```text
        E2E（1–3 条核心流程）
      ────────────────────────
      API 集成（项目/运行/记录/发布）
    ────────────────────────────────
    单元测试（Schema/Analyzer/Patcher/Slug）
```

6–8 小时内不追求所有 UI 组件全覆盖，但**生成规则、Schema、记录校验、发布和 Remix**必须有自动化保护。全局工程规则建议 80%+ 覆盖；时间不足时优先保证 `packages/shared` 和 `apps/server/src/modules` 的核心服务。

### 3.2 必做单元测试

#### `app-spec` / `validateAppSpec`

- 合法 CRM Spec 通过。
- `defaultPageId` 不存在时报错。
- 导航引用不存在 Page 时报错。
- Table 引用未声明 Entity 或非法字段时报错。
- Select 字段缺少 options 时报错。
- 重复 Page/Block/Entity/Field ID 报错。
- `javascript:` URL、`<script>` 文本或危险事件属性被拒绝。

#### `PromptAnalyzer`

- 中文“客户跟进 CRM”选择 `crm`。
- “预约系统/预订”选择 `booking`。
- “咖啡店菜单和订座”选择 `cafe`。
- “任务看板/待办”选择 `task-board`。
- “反馈墙/评价”选择 `feedback`。
- `#16a34a` 被识别为主色。
- “绿色主题/深色模式/圆角”映射正确。
- 引号中的应用名可提取；无法提取时使用模板默认名。

#### `SpecPatcher`

- 改主题不修改原 Spec 对象（不可变更新）。
- 主题 Patch 合并嵌套 `colors`。
- 改 Hero 标题只影响目标 Block。
- 新增字段后通过完整 Zod + 语义校验。
- 重复字段不重复添加。
- 无法识别的指令返回 `unknown`，不创建空版本。

#### `slug`

- 合法 Slug 通过。
- 大写、下划线、过短、过长被拒绝。
- `api`、`p`、`admin`、`health`、`assets` 等保留词被拒绝。

#### `RecordService`

- 只接受 Entity 声明字段，额外字段被剥离或拒绝。
- required/email/number/select 校验生效。
- 搜索、分页和排序不返回其他 Project/Entity 的记录。
- 公开 Scope 不能访问未发布 Slug 或未声明 Entity。

#### `VersionService`

- 版本号按 Project 递增。
- Version Spec 写入后不可被后续编辑原地修改。
- Restore 创建 source=`restore` 的新版本，而不是覆盖旧版本。
- 创建版本时同步生成 `title/description/changeSummaryJson` 与 `summaryStatus='ready'`；AI Summary 为异步增强，失败时保留确定性摘要并记录 `failed/skipped`。
- `diffAppSpec` 能识别应用名、主题、页面、区块、实体、字段和 Copy Path 变化，且输出可序列化、无循环引用。

#### `ProviderRegistry` / Ark Adapter

- 未配置 Key 且 `MULTI_AGENT_MODE=auto` 时返回 Deterministic Provider，状态为 `offline/degraded`，不抛启动错误。
- `MULTI_AGENT_MODE=real` 但缺少 Key/Model 时快速失败并给出可读配置错误。
- Ark 预设默认 Base URL 为 `https://ark.cn-beijing.volces.com/api/plan/v3`、默认 Model 为 `ark-code-latest`；不得把通用 `/api/v3` 平台示例误写为 Agent Plan 默认值。
- 使用 Mock Fetch/MSW 验证 OpenAI-compatible 请求头、`response_format`/JSON 解析、超时、429/5xx 重试边界和错误归一化。
- 自定义 Base URL 仅在允许配置时通过 HTTPS、公网地址和 SSRF 检查；`localhost`、链路本地地址、元数据地址和非 HTTP 协议按策略拒绝。
- 任何 Provider DTO、SSE 事件、日志、错误对象和版本快照都不得包含 API Key 明文；Key Hint 只允许掩码。

#### `NegotiationEngine` / Agent Brain

- 使用 `ScriptedAgentProvider`/Fake Model 复现：Mike 启动 → Emma 产品提案 → Bob 架构 Critic 阻塞 → Alex 修订 AppSpec → Bob 解除阻塞 → Mike 仲裁/共识 → 创建版本。
- 每个 Turn 写入 AgentMessage；Proposal/Critique/Decision 有 `runId/round/sequence/agent/kind/payload`，可按 Run 恢复。
- Critic 存在未解决 blocking issue 或语义校验失败时不得进入版本创建。
- 达到最大 Turn、Revision Round、Token 或时间预算时进入明确 `failed` 或安全收尾状态，不能无限循环。
- Stop 只在 Turn/Tool 安全边界生效，并写入 `stopped` 终态和已完成事件。
- RuleAgentBrain 与 ModelAgentBrain 输出同一个 `AgentAction` Schema；模型返回非法 JSON 时经过提取/修复/降级，不把原始模型文本直接写入数据库。

#### `QuestionService` / `QueueService`

- Question 创建后可通过 REST/SSE 展示；提交答案后写入 `AgentInteraction.responseJson`，刷新仍为只读已回答状态。
- Queue 项按 `position/createdAt` 排序；Run 忙时新消息持久化为 `queued`，Run 空闲且未 Pause 时自动取出最早项并标记 `sent`。
- Delete/PATCH/Send now/Pause/Resume 都更新 `PromptQueueItem` 并广播 `queue.updated`；并发 Send now 不能重复发送同一 item。
- 排队消息中的 `providerOverride.apiKey` 只进入短期 Credential Vault，不写入 Queue 表、事件或日志。

### 3.3 API 集成测试

使用 Fastify `app.inject()` 和临时 SQLite 数据库；每个测试文件使用独立数据库或事务回滚，避免测试污染开发库。

核心流程测试用例：

```text
1. GET /api/health → 200 database ok
2. POST /api/projects（CRM prompt）→ 201 data.project.id 与 data.run.id
3. 轮询 GET /api/runs/:runId → succeeded
4. GET /api/projects/:projectId/working-spec → 合法 AppSpec，含 customer 实体
5. GET /api/projects/:projectId/versions → 至少 v1
6. POST /api/projects/:projectId/data/customer → 201 record
7. GET /api/projects/:projectId/data/customer?q=... → 包含新记录
8. PATCH /api/projects/:projectId/data/customer/:recordId → 更新成功
9. POST /api/projects/:projectId/messages（“把主题改成绿色”）→ run succeeded，versions 增加
10. GET /api/runs/:runId/agent-messages、/proposals、/critiques、/negotiation → 协商记录与最终 Decision 可恢复
11. GET /api/projects/:projectId/interactions → Question 存在；POST .../interactions/:id/respond → 答案持久化且重复提交按状态约束处理
12. POST/GET/PATCH/DELETE /api/projects/:projectId/queue → 排队、修改、删除、Pause/Resume/Send now 行为正确
13. GET /api/projects/:projectId/files 与 /files/content?path=app.spec.json → 文件树和只读内容
14. GET /api/projects/:projectId/versions/:versionId/summary 与 POST .../summarize → 确定性摘要立即可用，AI 摘要成功/失败均不破坏版本
15. POST /api/projects/:projectId/versions/:versionId/restore → 产生新版本且 currentVersion 改变
16. POST /api/projects/:projectId/publish {slug} → live，publicUrl=/p/:slug；GET /publish/check 返回真实检查
17. GET /api/public/sites/:slug → 发布版本 Spec
18. POST /api/public/sites/:slug/data/customer → 公开写入成功
19. POST /api/public/sites/:slug/remix → 新项目包含 Spec/版本/可选数据
20. DELETE /api/projects/:projectId/publish → 公开站点不可访问
21. GET /api/provider/status 与 GET /api/provider/presets → 状态/DTO 不含密钥；PUT /api/settings/provider（若启用）受 Admin Token/加密保护
```

安全边界测试：

- 未发布 Slug 调用 Public API 返回 404。
- 已发布 Slug 访问未声明 Entity 返回 `ENTITY_NOT_DECLARED`。
- 写入非法字段/类型返回 400，且不产生半成品记录。
- 其他 Project 的 Record ID 不能被 PATCH/DELETE。
- 超大 Body 被 Fastify bodyLimit 拒绝。
- 高频请求触发 Rate Limit（如测试环境调低阈值）。

### 3.4 Playwright E2E 主路径

建议只维护一个主 E2E 文件，避免脆弱选择器消耗时间：

`apps/web/e2e/generate-crud-publish-remix.spec.ts`

脚本：

```ts
import { expect, test } from '@playwright/test';

test('shell pages render without dead navigation', async ({ page }) => {
  await page.goto('/dashboard');
  // 使用 Demo 原创 H1；不要把真实 Atoms 的 “Ideas in. Products out.” 复制成产品文案。
  await expect(page.getByRole('heading', { name: /Build something useful|AtomKit/i })).toBeVisible();

  for (const [label, path] of [
    [/Projects|项目/, '/my-projects'],
    [/Resources|Discover|发现/, '/discover'],
    [/Resources|Templates|模板/, '/templates'],
    [/Automations|自动化/, '/automations'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: label }).first()).toBeVisible();
  }

  // /discover 与 /templates 共用 Resources Shell；模板页应选中 Templates Tab。
  await page.goto('/templates');
  await expect(page.getByRole('tab', { name: /Templates|模板/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await page.goto('/settings/account?settings=profile');
  await expect(page.getByText(/Your account|Profile|个人资料/i).first()).toBeVisible();
});

test('generate, use, persist, publish and remix a CRM app', async ({ page, context }) => {
  await page.goto('/dashboard');
  await page.getByRole('button', { name: /客户跟进 CRM|CRM/ }).first().click();
  await page.getByRole('button', { name: /Send|发送|生成|Generate/ }).click();

  await expect(page).toHaveURL(/\/projects\//);
  await expect(page.getByText(/Version 1|版本 1/).first()).toBeVisible({ timeout: 30_000 });

  // 在 Runtime 中新增客户
  await page.getByRole('button', { name: /新增|New|Add/ }).first().click();
  await page.getByLabel(/姓名|Name/).fill('E2E 测试客户');
  await page.getByLabel(/邮箱|Email/).fill('e2e@example.com');
  await page.getByRole('button', { name: /保存|Save|创建/ }).click();
  await expect(page.getByText('E2E 测试客户')).toBeVisible();

  // 刷新验证持久化
  await page.reload();
  await expect(page.getByText('E2E 测试客户')).toBeVisible();

  // Chat 修改主题
  await page.getByPlaceholder(/输入|Message|描述/).fill('把主题改成绿色，并把标题改成 E2E 客户台');
  await page.getByRole('button', { name: /发送|Send/ }).click();
  await expect(page.getByText(/Version 2|版本 2/).first()).toBeVisible({ timeout: 30_000 });

  // 发布
  await page.getByRole('button', { name: /Publish|发布/ }).first().click();
  const slug = `e2e-${Date.now()}`;
  await page.getByLabel(/Slug|链接/).fill(slug);
  await page.getByRole('button', { name: /^Publish$|确认发布|发布应用/ }).click();
  await expect(page.getByText(/Published|发布成功|\/p\//)).toBeVisible();

  // 新浏览器上下文访问公开链接
  const visitor = await context.browser()!.newContext();
  const publicPage = await visitor.newPage();
  await publicPage.goto(`/p/${slug}`);
  await expect(publicPage.getByText('E2E 客户台')).toBeVisible();
  await publicPage.getByRole('button', { name: /Remix|复制/ }).first().click();
  const confirmRemix = publicPage.getByRole('button', { name: /Confirm|确认|Remix this app|复制项目/ });
  if (await confirmRemix.isVisible().catch(() => false)) {
    await confirmRemix.click();
  }
  await publicPage.waitForURL(/\/projects\//);
  await visitor.close();
});
```

选择器实现时以实际可访问名称为准；优先使用 `getByRole/getByLabel/getByText`，不要依赖自动生成的 CSS 类。

v1.2 建议补第二条更短的 Dev Mode E2E（可使用离线 Deterministic/Rule Provider，避免外部模型不稳定）：

```text
1. 从 /chat/:projectId?block=Editor 打开同一 Studio，断言 URL/状态映射到 code 面板。
2. Working Process 出现至少一个真实 Agent Turn/工具卡；刷新后协商消息仍可恢复。
3. 若首 Run 产生 Question：选择单选项并 Submit，刷新后答案仍在且控件只读。
4. Run 进行中连续发送两条消息，Queue Dock 显示 N；删除其中一条，等待自动排空，剩余消息产生新版本。
5. 打开 History Drawer：v1/v2 卡片有标题、描述、Highlights/摘要状态、创建者和时间；Restore 后出现 source=restore 的新版本。
6. 打开 Code：搜索 app.spec，切换 Tab，复制文件内容，导出 JSON 工件。
7. 打开 Publish Popover：检查项来自 API，编辑 Slug 后发布；Popover 显示 Live URL。
8. 若实现 Visual Editor：选中 Hero 标题，修改圆角/背景/Ask 上下文，断言工作稿 Spec 更新且刷新后仍存在；未实现的控件不得渲染为死按钮。
```

#### 3.4.1 2026-12-26 本地部署、完整 Playwright 与移动端回归记录

本轮按“本地部署启动 → 完整 Playwright → 记录问题 → 优化 → 复验”执行，仅操作本工作区与 `127.0.0.1` 本地服务，未 commit/push、未创建公开 GitHub、未部署公网，也未更新飞书提交。

**本地生产式部署拓扑**

```bash
# 先确保 pnpm build 已生成 apps/web/dist 与 apps/server/dist
bash e2e/support/start-server.sh
# 应用地址：http://127.0.0.1:8899/dashboard
# 健康检查：http://127.0.0.1:8899/api/health
```

启动脚本使用隔离 SQLite `file:/tmp/atomkit-playwright.db`、`HOST=127.0.0.1`、`PORT=8899`、`NODE_ENV=production`、`WEB_DIST_DIR=apps/web/dist`，并强制 `MULTI_AGENT_MODE=deterministic`、`AGENT_TURN_DELAY_MS=0`、`AI_VERSION_SUMMARY=false`、空白远端 Provider Key 与高限流阈值，避免本地 `.env` 或外部模型影响 E2E。

**基线与新增回归**

1. 先对已有生产式服务运行完整旧套件：`8/8 passed`（约 11.6s），覆盖 golden path、Question 恢复、Publish/Public/Remix、Single Agent、Code、Visual Editor、History 与 Queue。
2. 新增永久规格 `e2e/responsive-a11y.spec.ts`（3 条测试），并在 `e2e/support/flows.ts` 增加 `expectNoHorizontalOverflow(page)`。该 helper 在短窗口内连续采样 `document.documentElement` 与 `body` 的 `scrollWidth/clientWidth`，并同时对照 `window.innerWidth`，允许 ≤1px 的亚像素误差，避免异步聊天、Working Process 和 Runtime 内容晚于首次测量而漏报；初版窗口为 1.2s，代码复核后收敛为 700ms。
3. 用临时 Chrome 诊断脚本遍历 Dashboard、Projects、Discover、Templates、Automations、Settings、Studio、Preview 与 Public 页面，在 1440px 和 390px 下收集横向溢出、越界元素、Console/Page Error、失败请求和 ≥400 响应；诊断脚本仅用于本地定位，验证后已从仓库根目录删除，未进入 Git 暂存树。

**发现的问题、根因与修复**

| 问题 | 观测证据与根因 | 修复 | 回归验证 |
| --- | --- | --- | --- |
| 390px 下 Studio 页面级横向溢出 | 诊断首轮 `overflowWidth=17`，修复聊天面板约束前仍观测到 `overflowWidth=12`；`.chat-panel` 宽 407/402px，快提示按钮右缘到 416px。根因是 Grid/Flex 子项默认 `min-width: auto`，长按钮/内在内容可把移动端轨道撑宽。 | 给 `.chat-panel`、`.chat-panel > *`、头部容器、Composer 包裹层增加 `min-width: 0`/`max-width: 100%`；`.quick-prompts` 限制 `max-width: 100%` 并在区域内部横向滚动；≤860px 压缩顶部栏间距、隐藏文字标签和 token 徽标；≤520px 隐藏重复目的地的 Demo Plan 按钮（Provider 按钮和 More → Provider settings 仍可到达同一设置）。 | 新 Studio/Preview 测试通过；修复后诊断中 Studio 390px `overflow=0`，全页截图未见裁切。 |
| 390px 下 Public Remix 顶栏溢出 | 新规格首次 RED：`Expected <= 1, Received: 11`。`.public-remix-bar` 在窄屏仍保持单行，长 slug 与 Remix 按钮共同撑宽页面。 | 在 `@media (max-width: 720px)` 中允许 `.public-remix-bar` 换行，并用 `order` 排列品牌、弹性间隔、Remix 按钮和独占第二行的 slug；slug 使用 `min-width: 0` 与 `overflow-wrap: anywhere`。 | Public Remix 移动端测试通过；修复后诊断中 Public 390px `overflow=0`。 |
| CSS 隐藏文字后，图标按钮缺少可访问名称 | 新规格首次 RED：找不到 `getByRole('button', { name: 'Copy Studio link' })`。≤860px 时 Share、Provider、Follow 的可见 `<span>` 被 `display:none` 隐藏，按钮只剩图标，Accessible Name 计算也会排除隐藏文本。 | 首轮仅修改 `StudioTopBar.tsx` 的无障碍属性，不改点击/业务逻辑：Share/Copy 按钮增加随复制状态变化的 `aria-label`/`title`；Provider 按钮增加状态与设置用途名称；Follow 按钮增加状态名称、`aria-pressed` 与说明性 `title`。代码复核后又按 Label in Name 调整为可见文本开头，最终命名以下文“追加修复”为准。 | Playwright Role 查询在 390px 下找到三个按钮；Settings 控件名称测试同时通过。 |
| 诊断脚本报告 Settings 若干 input/select “无 label” | 自定义 DOM 启发式只检查 `label[for]`，误报嵌套在 `<label className="form-field">` / `<label className="checkbox-field">` 内的控件。 | 不改产品代码；以 Playwright `getByRole('combobox'/'textbox'/'checkbox', { name })` 作为用户视角仲裁。 | Settings 无障碍名称测试通过，确认这些控件具备可访问名称。 |

**最终复验（源码冻结后）**

```text
E2E_BASE_URL=http://127.0.0.1:8899 pnpm test:e2e e2e/responsive-a11y.spec.ts --reporter=list
→ 3 passed (7.5s)

E2E_BASE_URL=http://127.0.0.1:8899 pnpm test:e2e --reporter=list
→ 11 passed (15.8s)

pnpm typecheck
→ workspace packages + tsconfig.e2e.json 全部通过（Prisma package.json#prisma deprecation warning 为既有非阻塞警告）

pnpm test
→ Test Files 10 passed (10)，Tests 60 passed (60)

pnpm build
→ @atomkit/shared、@atomkit/web、@atomkit/server 均构建成功
```

完整 Playwright 套件在同一生产式服务上连续运行两次均为 `11/11 passed`（15.8s、16.7s），新增的溢出采样未观察到偶发失败。

**代码复核后的扩展回归与追加修复**

第一轮聚焦代码复核给出 `0 CRITICAL/HIGH`，同时指出 ≤520px 的 `.topbar-brand span` 选择器会把 Logo 与文字一起隐藏，导致 `Back to Dashboard` 链接坍缩为 0×0；另有 Label in Name、标题重复播报与采样耗时等 LOW 建议。随即将移动端 Studio 用例扩展为：断言 Brand 链接可见；依次切换 Preview/Code/Data 并等待 `.code-workspace`、`.data-panel` 与 `.entity-table-shell`；打开/关闭 More 菜单、Provider 对话框和 Publish 对话框；收集整个用例中的 `pageerror` 并在结尾断言为空。

扩展用例立即捕获一个真实的 Studio Data 面板缺陷：

```text
pageerror: Data components must be rendered inside DataScopeContext
    at EntityTable (apps/web/src/runtime/DataControls.tsx)
```

根因是 `EntityTable` / `RecordForm` 即使收到显式 `scope` 属性，也会无条件调用内部会 `throw` 的 `useDataScope()`；Studio 的 `DataPanel` 直接传入项目级 `scope`，但没有包裹 `DataScopeProvider`，因此点击 Data 后整棵 React 树崩溃为空白页。修复将上下文读取改为可选 `useContext(DataScopeContext)`，以 `scope ?? contextScope` 解析数据域；`useRecords` / `useRecordMutations` 的 scope 类型放宽为 `DataScope | null`，无 scope 时禁用查询并让变更函数显式抛错，所有 React Hooks 仍在提前返回之前无条件执行。该修复让 `DataPanel` 的显式项目 Scope 路径真正可用，同时保留 Public Runtime 中 `DataScopeProvider` 的既有路径。

同一追加轮次还完成：Brand 文字改用专属 `.topbar-brand-text` 类，≤520px 只隐藏 “AtomKit” 字标、保留 Logo 链接盒；Brand/Share/Follow/Provider 的 Accessible Name 均以可见文本开头（如 `AtomKit — Back to Dashboard`、`Share — Copy Studio link`、`Follow on/off — ...`、`<Provider label> — ... — Provider status and settings`）；移除 Share/Provider 与长 `aria-label` 完全重复的 `title`，改为短提示；溢出采样窗口从 1.2s 收敛到 700ms，并保留多基准宽度计算。

最终追加修改后的完整门禁为：

```text
pnpm typecheck
→ shared/web/server + tsconfig.e2e.json 全部通过

pnpm test
→ Test Files 10 passed (10)，Tests 60 passed (60)

pnpm build
→ shared/web/server 构建成功（web CSS 89.18 kB、JS 468.67 kB）

E2E_BASE_URL=http://127.0.0.1:8899 pnpm exec playwright test --reporter=list
→ 11 passed (19.2s)，其中扩展后的移动端 Studio 用例 6.2s
```

第二轮聚焦代码复核结论为 `APPROVE`：0 个 CRITICAL/HIGH/MEDIUM，3 个 LOW（Brand Label in Name、重复 title、采样耗时）均已在最终代码中吸收并由上述门禁覆盖；LOW 修正与最终门禁完成后的再次复核给出 `CRITICAL/HIGH/MEDIUM/LOW = 0`，结论仍为 `APPROVE`。

本轮把原先建议性的“390px 轻量响应式测试”落实为永久回归；当前已覆盖 Studio 首屏/聊天、Preview、Code/Data 面板挂载与切换、More/Provider/Publish 弹层开关、Public 顶栏与 Settings 名称。History、Visual Editor、Code 深度编辑、Data 表格复杂编辑等复杂面板在真实手机上的手势与小屏深度操作仍应继续手工打磨，不能据此声称完整移动端原生体验。

#### 3.4.2 2026-12-26 聊天历史、进度询问与 live Run 查看状态修复

用户在手工浏览器测试中反馈：“发送的消息对话，未正常渲染，agent 没有对话历史，看看是不是没显示还是其他原因”，并提供了本地 `127.0.0.1:8899` Studio URL（文档不记录真实项目/Run ID）。本轮先只读核对本地 API 与 SQLite 数据，再修复后端读模型、意图识别和前端 Run 状态，最后重跑单元、类型、构建与全量浏览器回归。

**结论：不是消息或 Agent 历史丢失，而是“主聊天投影缺失 + 前端查看状态耦合 + 进度意图误判”的复合问题。**

1. 用户发送的消息已写入 `Message` 表，`GET /messages` 可以返回；对应 Run 的 Agent 团队消息也已保存在 `AgentMessage`，时间线保存在 `AgentEvent`。
2. 旧主聊天只读取 `Message` 表。Run 完成后通常只写 Agent 协商记录和 Version，不一定向主聊天写入 Assistant 投影，因此界面看不到“本次 Agent 处理结果”，也缺少进入对应 Run Working Process 的稳定入口。
3. `MessageDTO` 同时存在历史字段命名差异：后端返回 `authorAgent`，部分前端逻辑读取 `agentRole`；修复后 DTO 显式同时提供两者。
4. 用户发送的“当前进度”在旧意图规则下被当成 AppSpec 编辑；不可识别编辑的旧 fallback 还会强制追加 RichText 操作并创建一个新版本。该历史误判版本保留在本地数据库中，本轮没有删除或改写用户现场数据。
5. 前端把“URL 中正在查看的 Run”和“项目内真正活跃的 Run”混用：打开旧 Run 后，消息轮询、Stop 按钮和 Queue 提示可能绑定到终态旧 Run，导致真正活跃的 Run 完成后主聊天不及时刷新。
6. `useRunStream(runId)` 切换 Run 时若不清空旧 `events` 与 sequence，会在短时间内显示上一个 Run 的事件；跨 Run 复用 React key 也可能造成时间线 key 冲突。

**修复清单**

| 层 | 修复 |
| --- | --- |
| 后端 transcript | 新增 `chat-transcript-service.ts`，以读模型合并最近 200 条原始 `Message` 与最近 100 个 `AgentRun` 的确定性 `run-summary:<runId>` Assistant 摘要；批量统计 `AgentMessage` 数量并关联 `version.created` 事件。摘要包含状态、版本、Agent 消息数和跳转 Run 所需 metadata；不做数据库迁移、不回写摘要。 |
| 进度询问 | 新增 `chat-intent.ts` 高置信中英文状态/进度识别，状态模式优先，再用强编辑动词防止“增加一个进度报告页面”等真实编辑请求误命中。`progress-status-service.ts` 生成只读报告；路由在一个事务中写入用户消息与 `progress-report` Assistant 消息，返回 `200 { progress: true, run }`，不创建 Run、不改 AppSpec、不创建 Version。 |
| 无意义编辑保护 | 无法识别且 `applyChatEdit()` 返回 `changed: false` 时，Orchestrator 记录 no-op Agent 决策并把 Run 成功结束，但不再伪造 RichText 操作或 Version；Queue drain 仍读取真实 `PromptQueueItem`，不受合并 transcript 的派生行影响。 |
| 前端 Run 模型 | `StudioPage` 分离 `selectedRun`（URL/用户正在查看）与 `liveRun`（项目内活跃 Run）；全局 2.5s 刷新绑定 `liveRunId`，发送/排队后优先跟随新 Run，点击历史 Run 会退出 follow。`ChatPanel` 的 busy、消息轮询和 Stop 绑定项目级 live Run；查看旧 Run 时显示“另一个 Run 正在执行/返回正在执行的 Run”横幅。 |
| 事件与轮询隔离 | `useRunStream` 在渲染阶段按 Run ID 重置 events、连接状态和 sequence，避免切换后一帧旧事件闪烁；事件 key 与 `WorkingProcess` React key 均按 Run 隔离。active Run 使用 SSE + 2.5s 补偿轮询；terminal Run 只通过 JSON 接口一次性 replay 事件，不再保持 EventSource/定时器。`WorkingProcess` 的 AgentMessage/Proposal/Critique 查询仅在 Run active 时轮询，并且只在 active→terminal 状态迁移时 refetch 最终数据，初次挂载终态 Run 不重复拉取。 |
| 深链与缓存 | 未知 `?run=` 返回确定性 404 时回退到 active/最新 Run、删除无效 `run` 参数，`useRun` 仅对该 404 停止轮询；瞬时 5xx/网络错误且已有 active Run 数据时保留 2 秒恢复轮询，初次非 404 加载失败也继续重试。发送消息成功后把返回 Run 预热进 React Query 缓存，减少 201 后等待 Runs 列表失效时的空面板闪烁。 |
| 意图与安全 | 新增显式 `MessageDTO`；补齐 `CreatedMessageResponse` 的 `assistantMessage/progress/queueItemId/activeRunId/run: null` 类型；新增 `run-status.ts` 统一 active/terminal 状态；扩展中英文进度意图召回（“现在到哪一步了/进度更新了吗/完成没有/搞定了吗/还在跑吗/在跑吗/运行完了吗/还要多久/how is the build going/is the run done”等），同时拒绝 “status badge/code/color”、“进度同步给团队”和无疑问标记的简短命令（如 `运行`、`跑完`、`处理好`）等属性/动作误判；错误脱敏覆盖 macOS `/Users/...`、`/private/tmp/...`、Linux `/home//root//data//app//srv//opt//mnt//media//Volumes/...` 以及 JSON 转义 Windows 盘符路径，并接入 Run DTO、transcript 失败摘要和 Provider 错误。 |
| 回归测试 | 最终 `chat-intent.test.ts` 为 85 个意图用例，`error-redaction.test.ts` 为 12 个脱敏用例，新增 `run-polling.test.ts` 4 个轮询策略用例；`apps/server/tsconfig.test.json` 将 server 集成测试纳入 `pnpm typecheck`；`e2e/studio-panels.spec.ts` 覆盖“合并聊天历史/进度只读且不建版本”“查看历史 Run 时保留 live Run 横幅、Stop 与返回恢复”“未知 Run 深链恢复且不持续轮询”，并断言终态 Run 不发起 `live=true` SSE 请求。 |

**第一轮验证命令与结果（主修复源码冻结后）**

```text
pnpm typecheck
→ shared/web/server 与 tsconfig.e2e.json 全部通过

pnpm test
→ Test Files 11 passed (11)
→ Tests 99 passed (99)

pnpm build
→ @atomkit/shared、@atomkit/web、@atomkit/server 均构建成功

E2E_BASE_URL=http://127.0.0.1:8899 pnpm exec playwright test e2e/studio-panels.spec.ts --reporter=list
→ 6 passed (9.3s)

E2E_BASE_URL=http://127.0.0.1:8899 pnpm exec playwright test --reporter=list
→ 13 passed (22.5s)
```

**第二轮复审后的收尾加固与最终验证**

第二轮独立复审确认无 CRITICAL/HIGH/MEDIUM 阻塞，但指出终态 `useRunStream` 仍保留 SSE/2.5s 轮询、若干状态口语召回不足、未知 `?run=` 404 会持续轮询/空面板、切换 Run 存在一帧旧事件、终态初次挂载重复 refetch、201 后 Run 缓存短暂为空，以及 server 集成测试未被 tsconfig 覆盖。上述项已在本轮吸收；`clientMessageId` 唯一约束仍保留为后续 LOW，避免在未做 SQLite 迁移与幂等重放改造前直接变更现场数据库。

```text
pnpm typecheck
→ shared/web/server（含新增 tsconfig.test.json 对 apps/server/test 的检查）与 tsconfig.e2e.json 全部通过

pnpm test
→ Test Files 11 passed (11)
→ Tests 112 passed (112)

pnpm build
→ @atomkit/shared、@atomkit/web、@atomkit/server 均构建成功
→ web production bundle：CSS 90.04 kB、JS 470.87 kB

E2E_BASE_URL=http://127.0.0.1:8899 pnpm exec playwright test e2e/studio-panels.spec.ts --reporter=list
→ 7 passed (12.1s)

E2E_BASE_URL=http://127.0.0.1:8899 pnpm exec playwright test --reporter=list
→ 14 passed (23.7s)
```

本轮没有运行会删除 `/tmp/atomkit-playwright.db` 的 `e2e/support/start-server.sh`，而是在 `db:push` 前把用户现场数据库复制到 Git 外备份，再以同一 SQLite 文件、`127.0.0.1:8899`、生产构建、空白 Provider Key 和 deterministic agents 显式启动服务；这样既应用了 Schema/Client 同步，也保留了用户报告项目及其历史行。修复只阻止未来的错误写入，不自动删除旧逻辑已经产生的测试版本。

第一轮代码/TypeScript 聚焦复核发现的两个 HIGH 已由上述“selected/live Run 分离”和“Run stream 状态/key 重置”修复，并由新增 Playwright 历史/live Run 场景覆盖。第二轮复审聚焦修复是否引入竞态、React Query 失效、类型缺口或测试不稳定；其指出的终态 replay、404 轮询、渲染期重置、终态 refetch 与缓存预热问题均已在上面的第二轮收尾中修复。

**第三轮独立复审后的最终收尾**

第三轮复审在第二轮最终树上确认 0 个 CRITICAL/HIGH，同时提出 1 个 MEDIUM 意图召回/精度问题、1 个 MEDIUM Run 轮询韧性问题，以及 2 个 LOW 建议。对应修复如下：

1. `chat-intent.ts` 的运行/完成状态族原先只接受 `还在|还`，且后缀后的疑问标记可选，导致 `在跑吗`、`运行完了吗`、`执行完了吗`、`生成完了吗` 被误判为编辑，而 `运行`、`跑完`、`处理好` 等无疑问标记短句又可能被误判为只读进度询问。最终正则允许 `在` 与后缀后的 `了`，并要求该族短句必须带 `吗/么/没有/没/嘛` 或字面 `?/？`；测试先以 14 个新正反例复现 RED，当轮修复后该文件 78 个用例全部通过；定向复审后又补齐 7 个口语完成态正反例，最终为 85 个用例（见本节后文）。
2. `useRun` 原先对任意 `query.state.error` 都停止 2 秒轮询。已抽出 `apps/web/src/lib/run-polling.ts`：仅确定性 404（缺失深链 Run）停止；已有 active Run 数据时遇到瞬时 5xx/网络错误会保留恢复轮询；初次非 404 加载失败也继续重试；终态状态仍停止。新增 4 个纯函数测试锁定 404、瞬时后台错误、初始非 404 错误和终态错误四种行为，未知 Run 的 Playwright “2.6 秒内仅请求一次”断言继续通过。
3. `StudioPage` 不再在任意首次加载错误时立即把 URL 中的 Run 替换成 fallback；只有确定性 404 才回退并清理 `?run=`，非 404 错误保留请求目标并由轮询恢复，避免地址栏与 Working Process 长期指向不同 Run。
4. 终态 `useRunStream` 一次性 JSON replay 增加一次 800ms 有界重试和定时器清理；`WorkingProcess` 在终态且事件为空时显示“暂无可回放 Processed steps，可查看 Agents / Reviews 持久化记录”，不再显示与终态模式不符的“等待事件流或轮询恢复”。
5. 错误脱敏路径扩展到 Docker/本机常见的 `/data`、`/root`、`/mnt`、`/media`、`/Volumes`、`/var/lib|data`、`/usr/src|local|lib` 与任意 Windows 盘符路径，并由 12 个脱敏单测覆盖。

```text
pnpm test
→ Test Files 12 passed (12)
→ Tests 148 passed (148)

pnpm typecheck
→ @atomkit/shared、@atomkit/web、@atomkit/server（含 tsconfig.test.json）与 tsconfig.e2e.json 全部通过

pnpm build
→ @atomkit/shared、@atomkit/web、@atomkit/server 均构建成功
→ web production bundle：CSS 90.04 kB、JavaScript 471.14 kB

E2E_BASE_URL=http://127.0.0.1:8899 pnpm exec playwright test e2e/studio-panels.spec.ts --reporter=list
→ 7 passed (12.0s)

E2E_BASE_URL=http://127.0.0.1:8899 pnpm exec playwright test --reporter=list
→ 14 passed (24.0s)
```

上述 E2E 在重新 build 并重启生产式本地 Server 后执行，仍使用 `127.0.0.1:8899` 与 Git 外保留的 `/tmp/atomkit-playwright.db`，未运行会删除该数据库的默认 `start-server.sh`。第三轮复审提出的 MEDIUM/LOW 均已由代码和回归测试闭环；定向复审结论、Git 暂存 diff、`git diff --cached --check` 及隐私扫描结果共同作为本轮收尾依据。

**定向复审后的非阻塞收尾与最终 APPROVE 结论**

第三轮主修复冻结后，恢复原有 code-reviewer 与 typescript-reviewer 对最终工作树做定向复审。两位复审均检查最终 diff、复跑相关或根级门禁并给出 `APPROVE`，结论为 CRITICAL/HIGH/MEDIUM/LOW = 0；TypeScript 复审还核对了已安装 TanStack Query 源码，确认 background error 后 interval 会重新 arm、disabled 的 `useRun(undefined)` 不会请求 `/api/runs/undefined`、终态 replay cleanup 不会在卸载/切 Run 后写状态。

复审另留下两条非阻塞改进建议，已在最终暂存前吸收：

1. 口语完成态 `做完了吗`、`做完了没`、`弄完了吗`、`干完了吗` 原先未覆盖。先新增 4 个正向与 3 个裸命令反向用例并复现 RED（`4 failed | 81 passed`），随后在 completion family 增加 `做完|弄完|干完`；`chat-intent.test.ts` 最终为 85 个用例。
2. `run-polling.ts` 曾重复声明 terminal status Set，未来 `run-status.ts` 新增终态时可能发生漂移。最终改为复用 canonical `isTerminalRunStatus`，轮询策略由原有 4 个纯函数测试继续锁定。

吸收上述最后增量后的完整门禁为：

```text
pnpm test
→ Test Files 12 passed (12)
→ Tests 155 passed (155)

pnpm typecheck
→ apps/web、packages/shared、apps/server（含 tsconfig.test.json）与 tsconfig.e2e.json 全部通过

pnpm build
→ @atomkit/shared、@atomkit/web、@atomkit/server 均构建成功
→ web production bundle：CSS 90.04 kB、JavaScript 471.06 kB

E2E_BASE_URL=http://127.0.0.1:8899 pnpm exec playwright test e2e/studio-panels.spec.ts --reporter=list
→ 7 passed (11.8s)

E2E_BASE_URL=http://127.0.0.1:8899 pnpm exec playwright test --reporter=list
→ 14 passed (24.7s)
```

代码复审在最后增量后独立复跑 `pnpm test`，结果同为 12 个文件 / 155/155 通过；TypeScript 复审在最后增量后复跑根 `pnpm typecheck`，退出码为 0。Playwright 与 production build 由主会话在重新构建并重启本地生产式 Server 后执行。

已知遗留 LOW：`Message.clientMessageId` 目前没有数据库唯一约束，客户端极端重试仍可能产生重复主消息；`EditOperation.type` 中早期 fallback 使用的 `fallback-note` 联合成员已不再由生成器发射；部分项目级 React Query 列表（Runs、Interactions、Queue、Versions、Negotiation）仍使用固定间隔轮询，后续可继续做页面可见性/Idle 降频。以上均不影响本轮本地单进程 Demo 的主路径。

#### 3.4.3 2026-12-26 首页标题文字碎片与全站排版裁切审计修复

**触发与现象**：用户反馈 <http://127.0.0.1:8899/dashboard> 首页 H1“文字未显示全”，截图（仅存于本机临时目录，不入库）显示标题第一行渐变文字与第二行深色文字之间存在脱离字形的彩色碎片，首行末段“运行”等字在特定宽度/缩放条件下裂成残片。

**定位过程与根因**：

- 用 Playwright + 本机 Google Chrome 在 19 个宽度（390–1440 px）× DPR 1/2 下复现；1177 CSS px / DPR 2（物理宽 2354，与用户截图一致）稳定复现。DOM 文本始终完整，`scrollWidth = innerWidth`，不是文档级横向溢出或文字被截断。
- `Range.getClientRects()` 测得 H1 为 58 px、`line-height: 60.9 px（1.05）`、`letter-spacing: -3.19 px（-0.055em）`，CJK 实际字形墨框高于行盒；H1 计算样式含 `::first-line { background: linear-gradient(...); -webkit-background-clip: text; color: transparent; }`。
- 在线 CSS 开关矩阵结论：保留渐变但改 `line-height: 1.35` 后碎片消失；移除 `::first-line` 渐变/透明裁切改为纯色后碎片消失；仅切换 `text-wrap: balance/auto` 不消除。最小独立页面（同字体栈、同字号/行距/字距、无 `::first-line` 渐变）不复现。
- 最终判定：缺陷是 Chromium 在该 CJK 换行场景下，对 `h1::first-line` 的渐变 `background-clip: text` + 透明填充绘制路径与过紧行距/负字距共同作用产生的绘制碎片；可访问性树与 DOM 文本未丢失。

**全站审计范围**：对 `/dashboard`、`/my-projects`、`/discover`、`/templates`、`/automations`、`/settings/account`、未知路由 404、`/p/:slug` 公开应用、`/preview/:projectId` 独立预览，以及 Studio `/projects/:id`、`/chat/:id`（使用本地已有 CRM 项目，ID 不写入文档/仓库）在 1440×1000/DPR1、1177×900/DPR2、768×1024/DPR2、390×844/DPR2 下做了截图、标题行距启发式（多行 CJK 标题 `line-height/font-size < 1.18` 即标记）、越界元素与祖先 `overflow` 裁切扫描、`pageerror` 收集。除 Dashboard H1 外，其余页面未发现同类碎片，但发现并修复两处真实的移动端裁切：

1. **Dashboard 底部 Tabs 的 View all 在 390 px 被裁**：`.view-all` 几何右缘到 443 px（视口 390），被 `.dashboard-bottom { overflow: hidden; }` 裁掉且不产生页面级滚动条，控件实际不可达。修复：≤720 px 时 `.dashboard-bottom .tabs-bar` 允许换行、收紧 tab 内边距、隐藏 `.tab-spacer`、`.view-all` 用 `margin-left:auto` 落到第二行右侧，实测右缘 359 px。
2. **Studio Working Process 头部在 390 px 被压缩裁切**：`.working-process` 作为固定高度 `.chat-scroll`（flex column + `overflow-y:auto`）的 flex 子项，因自身 `overflow:hidden` 使自动最小尺寸降为 0，被压缩到约 3.6 px 高，标题“Working Process”折行后第二行被切掉。修复：`.working-process { flex-shrink: 0; }`，≤520 px 时头部允许内部换行、隐藏重复的 `.process-mode` 徽标；修复后折叠态卡片 45 px / 头部 43 px，展开态卡片 493 px，标题单行 19 px 且完整位于卡片内。

**代码变更**：

- `apps/web/src/pages/DashboardPage.tsx`：H1 首句改为显式 `<span className="hero-title-accent">`，不再依赖 `::first-line`。
- `apps/web/src/styles/dashboard.css`：H1 改为 `font-size: clamp(32px, 4.6vw, 56px)`、`line-height: 1.24`、`letter-spacing: -0.02em`、`overflow-wrap: break-word`；渐变改挂 `.hero-title-accent`（含 `-webkit-text-fill-color: transparent` 与 `box-decoration-break: clone`）；≤720 px 标题 `clamp(28px, 8.2vw, 34px)`，新增 tabs 换行/View all 规则。
- `apps/web/src/styles/studio.css`：Working Process `flex-shrink: 0`；≤520 px 头部换行与 mode 徽标隐藏。
- `apps/web/src/styles/runtime.css`：加固生成应用排版——`.runtime-hero-copy h1`（1.02/-0.065em → 1.2/-0.025em）、`.runtime-block-cta h2`（1.08/-0.05em → 1.2/-0.02em）、`.runtime-section-heading h2`（1.12/-0.04em → 1.22/-0.02em）、`.runtime-stat-card strong`（1/-0.05em → 1.12/-0.02em），并为大标题补 `overflow-wrap: break-word`。
- `apps/web/src/styles/pages.css`：`.not-found-mark` 由 `line-height:.9; letter-spacing:-.08em` 放宽为 `1.08 / -.045em`（保留渐变数字视觉）。
- 新增 `e2e/typography-layout.spec.ts`（9 条）：桌面 H1 完整文案与“无 `::first-line` 透明/裁切契约”、行距 ≥1.18、字距 ≥-0.03em、accent span 存在；390 px Dashboard 标题指标 + View all 包围盒在视口内；projects/discover/templates/automations/settings 五个移动路由的无横向溢出、无过紧多行 CJK 标题、无标题纵向裁切、无 pageerror；Studio Working Process 卡片高度 ≥ 头部高度且标题底边不越界；404 标记行距 ≥1。

**TDD 与门禁结果（2026-12-26，本机）**：

```text
# 修复前对旧构建先跑新 spec：4 failed / 5 passed
# 失败恰好是 Dashboard 桌面契约、Dashboard 移动端 View all、Studio WP 压缩、404 行距；
# 五个其他移动路由审计一次通过（佐证其他页面无同类问题）。

E2E_BASE_URL=http://127.0.0.1:8899 pnpm playwright test e2e/typography-layout.spec.ts --reporter=line
→ 9 passed (11.9s)

E2E_BASE_URL=http://127.0.0.1:8899 pnpm playwright test --reporter=line
→ 23 passed (37.5s)   # 原 14 条（6 个 spec）+ 新增 9 条（第 7 个 spec）

pnpm test
→ Test Files 12 passed (12)，Tests 155 passed (155)

pnpm typecheck
→ 3 个 workspace 包 + tsconfig.e2e.json 全部退出码 0

pnpm build
→ web：CSS 90.57 kB（gzip 17.28 kB）、JS 471.13 kB（gzip 147.33 kB）；shared/server 构建通过
```

修复后另用 Chrome 在 1440/DPR1、1177/DPR2、768/DPR2、390/DPR2 重新截图人工复核：Dashboard 标题在各宽度下行距舒展、渐变仅作用于显式首句 span、行间碎片消失；390 px 下 tabs 与 View all 完整；Studio Working Process 折叠/展开两态标题完整；404、公开 Runtime 与独立预览排版无回归。所有诊断截图与临时脚本均位于 `/tmp`，未复制进仓库、未暂存。本轮仅修改本地工作区与 Git 暂存区（`git add -A`），未 commit/push、未创建公开 GitHub 仓库、未部署或更新飞书。

#### 3.4.4 2026-12-26 全局中英文切换（设置页）与 My Projects Starred 筛选修复

**触发与现象**：用户提出两项需求——(1) 在设置中增加覆盖全局的中文/英文切换；(2) 打开 <http://127.0.0.1:8899/my-projects> 点击工具栏 **Starred** 分段按钮后，列表没有只显示已 Star 的项目，而是返回全部项目。

**一、全局中英文切换（零依赖 source-keyed i18n）**

设计约束：仓库原有 23 条 Playwright 用例与 `e2e/support/flows.ts` 的双语辅助选择器全部默认依赖**中文界面与既有字面量**（如 Hero 首句“把一句业务想法，”、预览页 `选择页面` aria-label、`.process-header strong` 的 `Working Process` 等）。为保证默认行为与既有 E2E 零漂移，没有引入 react-i18next 等新依赖，而是在 `apps/web/src/i18n/` 实现了一套“中文规范源串即词典键”的轻量方案：

- `types.ts`：`Language = 'zh-CN' | 'en'`、`LANGUAGES`、`DEFAULT_LANGUAGE = 'zh-CN'`、`LANGUAGE_STORAGE_KEY = 'atomkit.language'`。
- `storage.ts`：带 localStorage/window 防御的读取（非法值/异常回落默认中文）、最佳努力写入，以及同步 `document.documentElement.lang`。
- `translate.ts`：中文模式下源串原样返回（zh identity，默认 UI 与改造前逐字一致）；英文模式查 `enDictionary[source]`，缺键回退源串；`{token}` 插值保留缺失 token 原样。
- `store.ts`：框架无关的外部 store（模块变量 + `subscribeLanguage`/`setLanguage`，相同语言不重复通知），模块加载即同步 `<html lang>`；另导出 `translateExternal(source, params?)` 供 React 树外的非组件模块使用。
- `I18nProvider.tsx`：用 `useSyncExternalStore` 订阅语言，memo 化 `t(source, params?)` 并经 Context 暴露 `useI18n()`/`useT()`；`main.tsx` 在 `QueryClientProvider`/`BrowserRouter` 外层包裹 `<I18nProvider>`。
- 词典按界面域拆成四个受控块并在 `en.ts` 合并：`en-core.ts`（设置页、AppShell、语言面板、Provider/Profile/BYOK 等）、`en-shell.ts`（Dashboard、My Projects、Discover、Templates、Automations、404、ui/Toast、相对时间）、`en-studio.ts`（Studio 各面板、弹层、Code/Data/History/Visual/Question/Queue/WorkingProcess）、`en-runtime.ts`（生成应用 Runtime 与 lib 层）。所有词典键一律加引号，避免中文标点（如 `，`、`？`）触发解析问题。

覆盖方式：约 30 个组件/页面与 `lib/{api,queries,format,provider}.ts` 接入 `t()`/`translateExternal()`；模块级常量数据（Dashboard 示例 chip、Agent 角色说明、模板名称/描述/标签、Automation 模板等）保持中文源数据不变，在**渲染处**用 `t(item.field)` 翻译，而点击/提交处理器仍发送**原始中文 Prompt**，保证后端确定性生成与既有 E2E 的输入契约不变。设置页 `apps/web/src/pages/SettingsPage.tsx` 的 `settings-grid` 第一项新增全宽语言面板（`data-testid="language-settings"`），含 `language-option-zh-CN`/`language-option-en` 两个带 `aria-pressed` 的分段按钮；`styles/pages.css` 增加桌面 ≥1081 px 三列网格（标题/说明/控件）与 ≤1080 px 纵向堆叠、390 px 不溢出的响应式规则。语言偏好持久化在当前浏览器 localStorage，刷新与跨路由保持，并同步 `<html lang="zh-CN|en">`。

**完整性自动化门禁**：`apps/web/src/i18n/i18n.test.ts` 共 11 条 Vitest——纯函数层覆盖中文 identity、英文查词/缺键回退/英文透传、插值与缺失 token、无 storage 时默认值、store 订阅/相同值不通知/持久化恢复；完整性层递归扫描 `apps/web/src` 下全部非测试 `.ts/.tsx`，先用引号感知的 `stripComments()`（正确处理 `'`/`"`/`` ` `` 与转义，剔除 `//`、`/* */` 注释，避免 JSDoc 示例误报）再用正则提取所有 `t('…')`/`translateExternal('…')` 字面量键，断言：扫描到足量键与汉字键；**每个含汉字的键都有英文译文**；英文词典值不含任何汉字；中英文 `{token}` 集合排序后完全一致（插值不错位）；不存在 `` t(`…`) `` 模板字符串键；四个词典块之间没有同键不同值的冲突。该门禁使后续任何新增中文界面串若忘记补英文都会让 `pnpm test` 变红。

**二、My Projects Starred 筛选失效（服务端查询参数被忽略）**

根因在服务端列表处理器：`apps/server/src/routes/project-routes.ts` 的 `GET /api/projects` 之前完全没有读取 `request.query`，无论前端分段按钮发送 `filter=starred`（以及搜索框发送的 `q`），处理器都执行无条件 `prisma.project.findMany()` 返回全部项目；前端按钮状态与请求本身正常，因此现象是“点了 Starred 却显示全部”。

修复（不可变地构造 Prisma `where`，不修改入参）：

```ts
const where: { starred?: boolean; OR?: Array<{ name: { contains: string } } | { prompt: { contains: string } }> } = {};
if (query.filter === 'starred') where.starred = true;
const search = typeof query.q === 'string' ? query.q.trim() : '';
if (search) where.OR = [{ name: { contains: search } }, { prompt: { contains: search } }];
// Fastify 对重复/方括号参数可能给出数组或对象，仅解析纯字符串，其余安全回落默认值
const rawPageSize = typeof query.pageSize === 'string' ? query.pageSize : '100';
const requestedPageSize = Number.parseInt(rawPageSize, 10);
const pageSize = Number.isFinite(requestedPageSize) ? Math.min(Math.max(requestedPageSize, 1), 100) : 100;
const rows = await prisma.project.findMany({ where, orderBy: { updatedAt: 'desc' }, take: pageSize });
```

这同时恢复了此前同样被忽略的 `q` 搜索（匹配项目名或原始需求）与 `pageSize` 上下界（1–100，默认 100，非法值/非字符串形状回落默认）。TDD 先新增 `apps/server/test/projects-filter.test.ts`（对隔离的 `/tmp/atomkit-vitest.db` 自建自删 `filtertest<时间戳><随机>` 行）：初版 4 条覆盖无 filter 的 token 集合完整；`filter=starred` 与 `q` 组合只返回收藏且匹配行；`q` 可命中仅 prompt 含词的项目；全库范围内 `filter=starred` 绝不返回未收藏行。独立复审后又补 4 条边界用例（见下文“独立复审与跟进”），该文件最终 8/8 通过；服务端全量 7 个测试文件 133/133 通过。重新构建 `apps/server/dist` 并在 8899 重启生产式 Server 后，用 `curl --noproxy '*'` 实测 `GET /api/projects?filter=starred&pageSize=100` 仅返回 `starred: true` 的行，`pageSize=0` 在线返回 1 行、重复 `pageSize=1&pageSize=2` 参数返回 200。

**端到端回归**：新增 `e2e/projects-library.spec.ts`（1 条）通过 API 并发创建两个带唯一 token 的真实项目，捕获各自 `data.run.id`，**先 `waitForRun` 等两个初始 Run 到达终态**再 PATCH 精确卡片名与 `starred`（初始确定性 Run 会在置 `succeeded` 前把生成的 AppSpec 名称写回项目，提前改名会被覆盖——这是本用例第一次运行失败后定位到的夹具时序）；随后在 `/my-projects` 断言：默认 All 两张卡片可见；点击 Starred 并等待含 `filter=starred` 的响应后，仅 Star 卡片可见、普通卡片计数为 0、网格内不存在未收藏的 `.star-button`、Starred 按钮带 `active`；切回 All 时因 React Query 热缓存（`staleTime: 5_000`）可能不发新请求，改为断言按钮 `active` 类与两张卡片可见而非等待响应；搜索框输入 token 等待 `q=` 响应后两张都在；Starred + 搜索组合请求同时含 `filter=starred` 与 `q=` 且只剩收藏卡片；清空搜索并回 All 恢复；`afterAll` 用 DELETE 清理两个夹具项目。

**全局切换 E2E**：新增 `e2e/i18n-language.spec.ts`（2 条）：第一条在全新上下文默认中文下断言 Hero accent 精确文案、中文需求 textarea 的 aria-label、`<html lang="zh-CN">`；进入 `/settings/account` 的语言面板断言两个按钮 `aria-pressed` 初值，切 English 后断言 pressed 互换、`html[lang=en]`、`localStorage['atomkit.language']==='en'`、面板英文说明与设置页英文安全/免注册文案；整页 reload 后偏好与英文保持；再访问 `/my-projects` 断言 workspace chip 为 “No-signup workspace”、中文搜索 placeholder 计数为 0 且搜索框 placeholder 含拉丁字母；`/dashboard` Hero accent 变为 “Turn one business idea”、页面含 “runnable, savable, publishable”、中文 aria textarea 计数为 0；回设置切回中文后 `lang`/localStorage 复位且 Dashboard 精确中文恢复；全程收集 `pageerror`，结尾断言为空数组。第二条在 390×844 视口下断言语言面板与两个选项可见、切英文成功且 `expectNoHorizontalOverflow` 无横向溢出。第三条为独立复审后新增的 Templates 英文搜索回归（见下文）。

**门禁结果（2026-12-26，本机，复审跟进落盘后的最终全量复跑）**：

```text
# 新增/定向门禁（先于全量）
pnpm vitest run apps/web/src/i18n/i18n.test.ts
→ Test Files 1 passed (1)，Tests 11 passed (11)
pnpm vitest run apps/web/src/lib/template-search.test.ts apps/server/test/projects-filter.test.ts
→ Test Files 2 passed (2)，Tests 15 passed (15)   # 7 条模板搜索 + 8 条项目筛选

E2E_BASE_URL=http://127.0.0.1:8899 pnpm playwright test \
  e2e/i18n-language.spec.ts e2e/projects-library.spec.ts
→ 4 passed (6.3s)   # 语言切换 3（含 Templates 英文搜索回归）+ Starred 1

# 最终全量门禁（复审修复落盘并重新 build/重启 8899 后）
pnpm typecheck
→ shared / web / server（含 server 测试 tsconfig）+ tsconfig.e2e.json 全部退出码 0

pnpm test
→ Test Files 15 passed (15)，Tests 181 passed (181)
  # 上一轮 170/14 + template-search 7（新文件）+ projects-filter 追加 4 = 181/15

pnpm build
→ web：CSS 91.13 kB（gzip 17.38 kB，assets/index-16sEXPIg.css）、
  JS 497.62 kB（gzip 158.99 kB，assets/index-BEX3EIan.js）；
  shared 与 server（tsc）构建通过

E2E_BASE_URL=http://127.0.0.1:8899 pnpm playwright test
→ 27 passed (41.7s)   # 原 23 条 / 7 spec + Starred 1 + 中英文切换 3 = 27 条 / 9 spec
```

此外用仓库外的临时只读脚本（位于 `/tmp`，不入库）在英文模式下巡检了 `/dashboard`、`/my-projects`、`/discover`、`/templates`、`/automations`、`/settings/account`、未知路由、Studio 默认态与 History/Provider/Publish/Code/Data/Preview/Visual 各面板、`/preview/:id` 独立预览和 `/p/:slug` 公开站：除语言分段按钮上刻意保留的原生端名“中文”外，chrome 元素（按钮、标题、label、aria-label、placeholder、表头、徽标、空态/安全提示）未发现汉字残留，全程 `pageerror` 为 0。静态扫描另外确认：未被 `t()` 包裹的汉字候选全部是“模块级中文源数据（在渲染处经 `t(item.field)` 翻译）、必须原样发送给后端的 Prompt 常量、`spec.ts` 中两个刻意保留的持久化默认值（`未命名应用`/`页面`，属于生成 AppSpec 数据而非界面外壳）、语言按钮端名与一处正则字符区间误报”。

**独立复审与跟进（同日）**：实现与首轮全量门禁完成后，由独立的只读 code-reviewer 基于未暂存 diff 复审本轮全部改动，并用 TypeScript AST 独立抽取 275 个字面量调用点（其中 253 个汉字键，与正则门禁结果 253/253 一致）、逐一核对全部 15 处动态 `t(variable)` 站点引用的常量。结论为 **APPROVE：0 CRITICAL / 0 HIGH**；确认外部 store 快照为原始字符串、`useSyncExternalStore` 无撕裂/泄漏，所有组件 Hook 均在提前 return 之前无条件调用，`t()` 结果不进入任何 send/mutate/POST 载荷（点击仍发送原始中文 Prompt），Starred 的 `where` 为 AND 组合且 Prisma 参数化无注入，两个新 E2E 夹具唯一且自清理。提出的 1 个 MEDIUM 与 3 个 LOW 处置如下：

1. **MEDIUM（已修复并测试）**：`TemplatesPage` 卡片渲染已翻译的 `t(template.description)`/`t(tag)`，但客户端搜索 haystack 只用规范中文字段，导致英文模式下输入卡片上可见的英文词（如 `menu`、`negotiation`）反而筛不出。修复为抽出纯函数 `apps/web/src/lib/template-search.ts` 的 `filterTemplates()`/`templateSearchCorpus()`：同时索引规范中文与当前语言译文（名称/描述/标签），分类 chip 与查询共同过滤；页面改为 `useMemo(() => filterTemplates(STARTER_TEMPLATES, { category: filter, query, t }), [filter, query, t])`。新增 `apps/web/src/lib/template-search.test.ts` 7 条测试（空白查询全量、中文模式命中中文描述、英文模式 `menu` 命中 Cafe、译文标签 `negotiation` 命中 CRM、英文模式仍可搜中文语料、分类+关键词组合、无结果空集），其中英文用例直接使用真实 `enDictionary` 与 `translate('en', …)`，因此也把模板动态常量的译文完整性纳入了自动化锁定；并在 `e2e/i18n-language.spec.ts` 新增第 3 条浏览器回归（英文 `menu`→仅 Demo Cafe Booking、中文 `菜单` 双语料仍命中、`negotiation`→Acme CRM、无匹配显示空态）。
2. **LOW（已加固并补测）**：`GET /api/projects` 的 `pageSize` 之前以 `as { pageSize?: string }` 信任查询形状；Fastify 对重复参数会给数组（实测 `?pageSize=1&pageSize=2` 进入数组分支）。已改为 `pageSize?: unknown` 且仅对纯字符串 `parseInt`，数组/对象/缺省一律回落 `'100'`；`projects-filter.test.ts` 追加 4 条用例：`pageSize=0`/`-3` 钳为 1 行、`abc` 回落默认返回全部 3 个 token 行、`99999` 钳到 100 且不丢匹配、重复参数与 `pageSize[value]=1` 方括号形状均安全返回 200 与全部匹配行。
3. **LOW（记录为已知结构边界，当前树无问题）**：完整性门禁只抽取**字面量** `t('…')` 键，15 处动态 `t(variable)` 依赖人工/AST 核对（本次 30 个常量逐一精确匹配无缺）；正则也不识别键内转义同种引号。后续若出现新的 `t(newConstant)` 或含转义引号的键，应升级为 AST 抽取或维护显式常量清单；本轮新增的 `template-search.test.ts` 已先行把模板域动态键纳入测试锁定。
4. **LOW（属设计范围，非缺陷）**：英文模式定位为“工作台外壳 + Runtime 控件”翻译；`run.currentStep` 等后端/数据层中文、`spec.ts` 的 `未命名应用`/`页面` 持久化默认值与用户数据按下方范围边界不做机器翻译，缺键时优雅回退源串。

修复后重新跑完全部门禁，最终数字以本节顶部代码块为准（181/15 Vitest、typecheck 含 E2E tsconfig 退出 0、build 通过、27/9 Playwright 41.7s），并重新构建/重启了 8899 生产式 Server 使服务端加固在线生效。

**范围边界（如实说明）**：语言切换覆盖工作台与生成应用 Runtime 的全部静态外壳文案（含 Runtime 的新建/编辑/删除/校验等控件）；生成应用内部由中文 AppSpec 驱动的业务内容（实体名、字段标签、种子数据、对话记录、用户输入的 Prompt/项目名）属于持久化数据，不做运行时机器翻译，英文模式下仍按生成时的语言显示。这与“切换整个工作台显示语言”的设置项语义一致；若后续需要对 AppSpec 内容做多语言，应在数据模型层引入字段级 i18n，而不是在渲染层偷换用户数据。

本轮新增/修改的所有代码、测试、文档均在本工作区本地完成并 `git add -A` 暂存；未 commit/push、未创建公开 GitHub 仓库、未部署 Online Demo、未更新飞书。E2E 产生的 `test-results/`、`playwright-report/` 与全部诊断截图/临时探针脚本均位于仓库外或被 `.gitignore` 忽略，未暂存；文档不记录真实项目/Run ID、账号、域名、密钥或 `/tmp` 探针绝对路径。

#### 3.4.5 2026-12-26 模板直达预览、手动 Automations 真实调度执行与多工作区

**触发与范围**：用户在 `http://127.0.0.1:8899/templates` 实测后提出三项需求——(1) 模板卡片点击要支持预览，且预览 URL 可以直接在浏览器访问/分享；(2) Automations 必须支持用户**手动创建**（而不是从模板创建），创建页对照用户提供的截图实现，并且“不要模拟执行，要有真实的后端调度和执行逻辑”，已创建的 Automation 支持编辑；(3) 首页支持**多个工作区**，可创建多个并为工作区绑定模型/Agent，工作区未绑定时回退系统默认。三项均在本工作区完成全栈实现、单测/集成测试与 Playwright 回归。

**一、模板直达预览（可直接浏览器访问的 `/templates/:templateId`）**

- 新增路由 `apps/web/src/pages/TemplatePreviewPage.tsx` 与 App 路由 `/templates/:templateId`（位于 AppShell 内），生产式 Fastify 对非 `/api` 路径的 SPA fallback 使整页刷新/直接粘贴 URL 同样返回应用；未知模板 id 渲染本地化未找到态（`没有找到这个模板` + 返回模板库链接，链接带 `data-testid="template-preview-back"`）。
- 预览数据**无状态生成**：新增 `POST /api/templates/preview-spec`（`apps/server/src/routes/template-routes.ts`），zod 校验 `{ prompt: string min2 max12000, name?: string, templateId?: string }` 后调用共享包 `generateInitialSpec()` + `parseAppSpec()` 返回完整 AppSpec；不创建 Project/Run/Version 行，因此反复打开/分享链接不污染演示数据库。
- 预览内运行的是**同一个真实 Runtime**（`AppRuntime` + `BlockRenderer` + `DataScopeProvider`），数据作用域新增第三个联合成员 `DataScope = { kind: 'project', projectId } | { kind: 'public', slug } | { kind: 'template', templateId }`。模板作用域由模块级内存存储 `apps/web/src/lib/template-preview-store.ts` 支撑：按 `templateId` 隔离，seed 幂等且**绝不覆盖**访问者新建/改过的行（新行 id 为 `preview_local_*`，不可变 update 合并、删除后保留 seed 行），刷新页面后回到种子态——与“无状态预览”语义一致。
- 页面结构：顶部工具条含返回模板库（`template-preview-back`）、模板名/分类/`/templates/<id>` 路径、`新标签页打开`（同 URL 的真实 `<a target="_blank">`，`template-preview-new-tab`）和 `使用此模板`（跳转 `/dashboard?template=<id>`，Dashboard Composer 预填该模板的原始中文 prompt，保持既有生成契约）；下方 `template-preview-frame` 内挂载真实 Runtime，可切换 Overview/Customers/Deals 导航、新建 Contact 并在表格中看到新行。
- `TemplatesPage` 卡片在保留 `.template-library-grid .template-library-card` 既有结构与搜索管线的前提下，把封面、标题（`template-title-<id>`）和预览按钮（`template-preview-button-<id>`）接到该路由，主 CTA 仍为 `template-use-<id>`。
- **E2E 捕获并修复的真实崩溃**：首版预览页把接口返回的共享线协议 AppSpec 直接传给 `AppRuntime`，而共享主题是扁平字段 `theme.primaryColor/accentColor/font`，Runtime 读取的是 Web 规范化形态 `theme.colors.primary/accent/...` 与 `theme.fontPreset`，整树渲染抛出 `TypeError: Cannot read properties of undefined (reading 'primary')`，表现为直达 URL 白屏（Playwright 首张失败截图只有渐变背景）。修复方式与 `PublicSitePage` 一致：用 `lib/spec.ts` 的 `specFromResponse(query.data)`（内部 `normalizeSpec`，兼容线协议/已规范化两种形状，保留 `entities` 等其余字段）得到 `AppSpec` 后再挂载 Runtime。修复后浏览器诊断 `pageerror` 为 0，3 条新 E2E 全部通过。

**二、手动 Automations（截图契约 + 服务端持久化 + 真实调度/执行 + 编辑）**

数据模型（`apps/server/prisma/schema.prisma` 新增两张表，`AutomationRun.automation` 外键 `onDelete: Cascade`）：

- `Automation`：`id`、松散约定的 `workspaceId @default("local")`（不加 FK，与 Project 一致）、`name`、`task`、`enabled`、`runScope`（`new_chat` | `existing_chat`）、`projectId?`、计划契约 `frequency`（默认 `custom`）/`repeatUnit`（`daily`，并支持 hourly/weekly/monthly 纯函数推导）/`intervalValue`、`timeOfDay "HH:MM"?`（hourly 为 null）、`timezone`（默认 `Asia/Shanghai`）、`notifyLevel`（默认 `important`）、`nextRunAt/lastRunAt/lastStatus` 与时间戳。
- `AutomationRun`：`id`、`automationId`、`status`（`running|succeeded|failed`）、`trigger`（`manual|schedule`）、真实产物 `projectId?/agentRunId?/messageId?`、`detail?/error?`、`startedAt/finishedAt`。

调度与执行（**没有任何前端定时器模拟或假运行文案**）：

- 纯函数层 `apps/server/src/services/automation-schedule.ts`（18 条 Vitest）：`isValidTimezone`（`Intl` 运行时校验）、`getZonedParts`/`zonedWallTimeToUtc` 处理 IANA 时区与 DST、`computeNextRunAt({from, repeatUnit, intervalValue, timeOfDay, timezone})` 计算下一次到期 UTC（自定义“每 N 天 HH:MM”、hourly 无 wall time 等），以及中文计划摘要 `describeScheduleZh`。
- 服务层 `apps/server/src/services/automation-service.ts`：zod 校验的 create/update（任务 trim 后 1–12000 字；`existing_chat` 必须给存在的 `projectId`；计划字段按时区/时分/区间校验，非法返回 400 字段错误）、DTO 序列化、列表（可按 `workspaceId` 过滤）、删除（级联运行历史）、`startAutomationRunNow(id, trigger='manual')`（已有 `running` 执行时返回 409 `automation_run_active`；先建 `AutomationRun(status=running)` 再 fire-and-forget 真实执行并立即返回 **202**）。
- `executeAutomationRun(runId)` 驱动既有编排内核：`new_chat` 调用 `createProjectWithInitialRun({prompt: task, name, workspaceId, teamMode, providerOverride})` 真实创建 Project + 初始 Agent Run + User Message；`existing_chat` 在目标 Project 上若存在活跃 Run，则把任务经 `queuePromptForActiveRun` **持久化进 Prompt Queue**（与手工在聊天里发消息完全同一条排队路径）并以成功结束本次 AutomationRun；否则创建 User Message 并 `startRunForNewMessage({mode:'edit'})` 启动真实编辑 Run。随后 `waitForAgentRunTerminal(agentRunId)` 以 200 ms 间隔最长等待 120 s，按真实 Agent Run 的终态把 AutomationRun 落为 `succeeded/failed`（错误经 `redactProviderError` 脱敏），回写 Automation 的 `lastRunAt/lastStatus` 与 Run 的 `projectId/agentRunId/messageId/detail`；进程内 `inFlightRunIds` 集合防止同一 Run 重入，整体 try/catch 保证失败也落终态。
- 真实调度器 `apps/server/src/services/automation-scheduler.ts` **只在 `main.ts` 启动**（`buildApp()` 不启动，保证 `app.inject` 测试的时间确定性）：启动后 2 s 首检，之后按 `AUTOMATION_SCHEDULER_INTERVAL_MS`（默认 30000 ms）轮询；`AUTOMATION_SCHEDULER_ENABLED=false` 可关闭；`tickInFlight` 防止 tick 重叠，单次 tick 异常只记日志不杀死定时器。
- 到期认领使用乐观 **compare-and-set**：`runDueAutomations(now)` 先查最多 25 条 `enabled && nextRunAt <= now`，对每条先用 `computeNextRunAt` 算出新时间，再执行 `prisma.automation.updateMany({ where: { id, enabled: true, nextRunAt: 旧值 }, data: { nextRunAt: 新值, lastRunAt: now, lastStatus: 'running' } })`；`count !== 1`（已被另一 tick/循环认领或被停用/改期）立即跳过，因此慢执行不会导致同一计划时刻重复触发。认领成功才建 `trigger='schedule'` 的 AutomationRun 并后台执行。该 CAS 语义与“第二 tick 不重复执行”由 `apps/server/test/automation-routes.test.ts` 第 5 条集成测试实际跑通（手工把 `nextRunAt` 置过去 → `runDueAutomations(new Date())` 认领并产出 schedule Run → 立刻第二次 tick 不产生第二条）。
- HTTP 契约（`apps/server/src/routes/automation-routes.ts`）：`GET /api/automations?workspaceId=`、`POST /api/automations`（201）、`GET/PATCH/DELETE /api/automations/:id`、`GET /api/automations/:id/runs`、`POST /api/automations/:id/run-now`（202，冲突 409）。

前端（对照截图的手动创建/编辑 Modal，替换原 localStorage 模拟页）：

- `apps/web/src/components/AutomationCreateModal.tsx`（宽 880 px 双列，≤900 px 堆叠）：左侧 **Task** 多行输入（`automation-task-input`，占位“描述要运行的任务。”）与 **Runs in** 两张单选卡片——`Create a new chat`（`automation-scope-new`，默认选中）与 `Start in a separate chat` 语义对应截图；选中 `Use an existing chat`（`automation-scope-existing`）后出现真实 Chat 下拉（`automation-chat-select`，来自 `GET /api/projects`）。右侧 **Schedule** 面板：Frequency 固定 Custom、Repeat=Daily、`每隔 [−][1][+] days` 步进器（`automation-interval-dec/inc`、`automation-interval`，1–365 钳制，输入支持直接键入）、Time `09:00`（`automation-time`，`<input type="time">`）、Timezone 默认 `Asia/Shanghai`（`automation-timezone`，选项由 `Intl.supportedValuesOf('timeZone')` 生成并格式化为 `Shanghai (UTC+08:00)`）；下方 Notifications 的 Important updates 说明；底部 Cancel 与 **Create**（任务校验通过前 `disabled`）。编辑时同一 Modal 预填全部字段，提交按钮文案变为“保存修改”并走 PATCH。
- 纯函数表单核心 `apps/web/src/lib/automation-form.ts`（17 条 Vitest）：`createDefaultAutomationForm()` 默认值与截图一致；`validateAutomationForm()` 只在非法时返回字段错误（默认态唯一错误为 `task_required`；existing chat 必须选项目；interval 必须是 1–365 整数；非 hourly 时 `HH:MM` 合法；时区必须受支持）；`automationFormToCreatePayload()` 负责 trim、new_chat 时把 `projectId` 置 null、hourly 时 `timeOfDay:null`、固定 `workspaceId`；`applyFrequencyPreset/applyRepeatUnit/clampIntervalValue` 均为不可变更新；`automationToForm()` 把服务端 DTO（含 `timeOfDay:null`）还原为表单。
- `AutomationsPage.tsx` + `AutomationRow.tsx` + `AutomationRunHistory.tsx`：页头保留 `create-automation-button`（Modal 初始关闭，保证 390 px 排版扫描看不到弹层），顶部显示当前工作区过滤提示（`automations-workspace-hint`）；列表行展示任务（两行截断）、计划中文摘要（频率/重复/间隔/时间/时区）、启用状态徽标（已启用/已暂停）、最近执行状态；操作含 Run now（`run-automation-<id>`）、Edit（`edit-automation-<id>`）、启用/暂停 Switch（`toggle-automation-<id>`，PATCH `enabled`）、删除（`delete-automation-<id>`，`window.confirm` 后 DELETE）。运行历史面板（`automation-runs-<id>`，折叠按钮 `toggle-runs-<id>`）逐行展示 `automation-run-row` 并带 `data-run-status="running|succeeded|failed"`、触发方式、时间、真实 detail/error 与深链 `.automation-run-link`（`/projects/<projectId>?run=<agentRunId>`，点击进入对应 Studio Run）。
- 前端数据层在 `lib/queries.ts`/`lib/api.ts` 增加完整 hooks/客户端（列表按 workspaceId 键控、创建/更新/删除/run-now 失效相关查询，存在 `running` 行时 2 s 轮询、否则 15 s），无任何模拟执行。

**三、多工作区（创建多个、绑定模型/Agent、未绑定回退系统默认、保护内置 `local`）**

- 数据模型 `Workspace`（`id` cuid 主键、`name`、`description?`、`avatarColor?`、`isDefault`、`agentMode` 默认 `system`（`system|solo|team`）、`providerRef?`、`model?`、`enabledAgentsJson`（JSON 字符串数组，空/`[]` 表示不覆盖、使用系统默认 Agent 集合）、时间戳）。`buildApp()` 幂等播种受保护的默认工作区 `{ id: 'local', name: 'Local Demo', isDefault: true, agentMode: 'system' }`。
- `apps/server/src/services/workspace-service.ts` + `routes/workspace-routes.ts`：`GET /api/workspaces`、`POST`（zod 校验名称 1–80、模式枚举、model ≤120、agent key 白名单 mike/emma/bob/alex）、`GET/PATCH/DELETE /api/workspaces/:id`（6 条服务端集成测试 `apps/server/test/workspace-routes.test.ts`）。`resolveWorkspaceRuntime(workspaceId)` 被 Automation 执行路径调用：空白/未知 id 或工作区字段为 null/空时回退到 `local` 行与系统 Provider/Agent 默认链；删除非默认工作区**不级联**删除其松散关联的 Project/Automation（它们保留 `workspaceId` 字符串并自动按默认语义运行）；`local` 默认工作区禁止删除（服务端 400/409 守卫，前端也隐藏删除按钮）。
- 前端 `apps/web/src/lib/workspace-store.ts`（6 条 Vitest）：框架无关外部 store + `useWorkspaceId()`（`useSyncExternalStore`），key 为 `atomkit.workspaceId`，读写均对 localStorage 异常/非法值防御（空白/损坏回落 `local`），相同 id 不重复通知，订阅可取消。
- `apps/web/src/components/WorkspaceSwitcher.tsx` 同时服务两处：AppShell 左轨的紧凑 chip（`variant="chip"`，沿用既有 `.workspace-chip` 与“免注册工作区”文案契约，保证 i18n E2E 的 `No-signup workspace` 断言不漂移）和 Dashboard 首页 `.dashboard-workspace-bar` 内的宽版（`variant="full"`，含名称/描述提示）。chip 点击展开 `workspace-menu`（当前选中勾、每项 `workspace-option-<id>`、底部 `manage-workspaces-button`），菜单内挂载 720 px 的 `WorkspaceManagerModal`（`workspace-manager-modal`）：左侧工作区列表（新建按钮 `workspace-create-new-button`、行编辑 `workspace-edit-<id>`、非默认行删除 `workspace-delete-<id>` + 确认框、默认徽标），右侧表单含名称（`workspace-name-input`，maxLength 80）、描述、Agent 模式（`workspace-agent-mode`：跟随系统默认/Solo/Team）、绑定模型（`workspace-model-input`，留空使用系统默认）、Agent 勾选网格（`workspace-agent-mike|emma|bob|alex`），保存按钮 `workspace-save-button` 在新建态显示“新建工作区”、编辑态显示“保存修改”；创建成功后自动 `setWorkspaceId(created.id)` 并进入该工作区编辑态，删除当前工作区后回退 `local` 并写回 localStorage。
- Automations 页的列表/创建默认跟随当前工作区（创建载荷带 `workspaceId`），Dashboard 工作区条与全局 chip 共享同一 store，因此在任一入口切换后所有页面一致；Project/Automation 的 `workspaceId` 为松散字符串约定，不引入跨表 FK 与迁移风险。
- **E2E 捕获并修复的竞态**：首版“创建工作区 → 关闭 Modal → Dashboard chip 应显示新名称”失败（chip 持续显示 `Local Demo`）。根因是 `WorkspaceSwitcher` 外层组件的“当前 id 不在列表中则重置默认” effect 在 `setWorkspaceId(newId)` 后立即运行，而创建失效触发的列表 refetch 尚未返回，缓存仍是不含新行的旧快照，于是把新 id 误判为“已在别处删除”并重置 `local`。修复：effect 增加 `workspacesQuery.isFetching` 守卫，仅在查询**已成功且没有在途 refetch**、列表稳定后仍找不到当前 id 时才回退默认；初始挂载的 localStorage 恢复（先 fetch 后判定）与删除当前工作区（处理器显式 `setWorkspaceId('local')`）两条路径均不受影响。修复后该 E2E 2.3 s 通过。

**四、测试与最终门禁（2026-12-26，本机，修复落盘后的全量复跑）**

```text
# 新增自动化测试（6 个新 Vitest 文件，+57 条 → 238/21）
apps/web/src/lib/automation-form.test.ts        17 passed
apps/web/src/lib/workspace-store.test.ts         6 passed
apps/web/src/lib/template-preview-store.test.ts  4 passed
apps/server/src/services/automation-schedule.test.ts  18 passed
apps/server/test/automation-routes.test.ts       6 passed  # 含真实 new_chat/existing_chat 执行与调度 CAS tick
apps/server/test/workspace-routes.test.ts        6 passed

# 新增 Playwright（2 个 spec，+6 条 → 33/11）
e2e/templates-preview.spec.ts                    3 passed  # 直达 URL+真实 CRUD、卡片导航+Use 预填、未知 id 未找到态
e2e/automations-workspaces.spec.ts               3 passed  # 工作区生命周期；new_chat 全生命周期+真实 Run+深链；existing_chat 真实项目执行

# 最终全量门禁
pnpm typecheck
→ shared / web / server（含 server 测试 tsconfig）+ tsconfig.e2e.json 全部退出码 0
pnpm test
→ Test Files 21 passed (21)，Tests 238 passed (238)
pnpm build
→ web：CSS 105.11 kB（gzip 19.63 kB，assets/index-684r_fW0.css）、
  JS 538.23 kB（gzip 170.78 kB，assets/index-DScv_B62.js）；shared 与 server（tsc）构建通过
E2E_BASE_URL=http://127.0.0.1:8899 pnpm test:e2e
→ 33 passed (52.6s)，11 个 spec，Chrome channel，串行单 worker，
  针对重建后的生产式 server 与 /tmp/atomkit-playwright.db
```

两条真实执行 E2E 的断言要点：new_chat 用例完成“打开 Modal → 截图文案/控件契约（任务/运行位置/创建新会话/使用已有会话/计划/频率/自定义/重复/每隔/时间/时区/通知/重要更新、默认选中 new scope、步进器 1→2→1、Create 在校验前 disabled）→ 提交 201 → GET 校验持久化契约（`workspaceId:'local'`、`runScope:'new_chat'`、`repeatUnit:'daily'`、`intervalValue:1`、`timeOfDay:'09:00'`、`timezone:'Asia/Shanghai'`、`enabled:true`、`nextRunAt` 非空）→ 编辑（任务追加、时间改 07:45、按钮“保存修改”、PATCH 200 并 GET 复核）→ 停用/启用（行内“已暂停/已启用”徽标与两次 PATCH）→ Run now 返回 **202** → 历史面板首行 `data-run-status="succeeded"` 且深链 href 匹配 `^/projects/[^/?]+\?run=.+` → 点击进入真实 `.studio-page` → 回列表经 UI 删除（DELETE 200，行消失）”；existing_chat 用例先经 API 用 `templateId:'cafe'` 创建真实目标 Project，再在 Modal 选 existing scope 与该 Project，GET 校验 `runScope:'existing_chat' + projectId`，Run now 后成功且深链包含该 projectId，最后 API 删除 Automation 清理。两条用例均设置 240 s 测试超时并收集 `pageerror`，结尾断言为空数组；确定性离线 Agent 下真实 Run 通常数秒内到终态。

**五、边界与如实说明**

- “真实调度”指**单进程内**的后端调度器与既有真实编排/Run/Queue/版本/记录体系；没有引入外部 cron、分布式锁或独立 worker，多副本部署需要外部调度或 leader 选举（README 部署章节仍建议单副本）。调度器默认随 `main.ts` 启动，测试注入式 `buildApp()` 不启动它，到期认领的 CAS/执行由集成测试直接调用 `runDueAutomations` 覆盖；E2E 中手动 Run now 覆盖真实执行链路，计划时刻本身（到点自动触发）未做跨分钟浏览器等待。
- Automation 通知目前只实现截图中的 “Important updates” 级别字段与运行历史/状态，不发送邮件/Webhook/飞书消息（无外部通知凭证与授权）。
- 工作区绑定覆盖 Agent 模式、模型标识与 Agent 子集，并实际传入 Automation 触发的 Run 创建；普通 Dashboard 手动创建 Project 的工作区选择 UI 已全局共享 store，但 Project 创建请求是否携带 `workspaceId` 以既有 Dashboard 契约为准（服务端 Project 模型已有该松散字段与默认值），工作区级 Provider 密钥管理/多租户隔离不在本轮范围。
- 模板预览的记录数据仅存浏览器内存（按模板 id 隔离），不写服务端 SQLite，也不产生可分享的数据快照；可分享的是预览 URL 与生成的无状态 AppSpec。
- 本轮所有代码、测试与文档仅在本地工作区完成并经授权执行 `git add -A` 重新暂存；**未** `git commit`/`git push`、**未**创建或推送公开 GitHub 仓库、**未**部署/更新 Online Demo、**未**填写或更新飞书提交，这些外发动作继续等待明确批准。E2E 产物 `test-results/`、`playwright-report/` 保持 gitignore/未暂存，临时诊断脚本用完即删；文档与测试不包含用户截图、私有临时目录、真实账号/项目/Run 标识或任何密钥。

#### 3.4.6 2026-12-26  Dashboard 顶部工作区条移除与 rail Modal Portal 修复

**一、用户反馈与改动范围**

用户要求移除主页（`/dashboard`）上方的“当前工作区”卡片条（`.dashboard-workspace-bar`：标签 + `variant="full"` 的 `WorkspaceSwitcher` + 绑定提示文案）。该条是第四轮多工作区功能在 Dashboard 内的冗余入口——AppShell 左栏底部原本就挂着同一个 `WorkspaceSwitcher`（默认 `variant="chip"`）与同一个 720px 管理 Modal，`/automations` 页内独立的“当前工作区：…”状态行不属于本次移除范围，保持不动。

实际删除/调整：

- `apps/web/src/pages/DashboardPage.tsx`：删除整块 `.dashboard-workspace-bar` JSX 与 `WorkspaceSwitcher` 导入；`useWorkspaceId` 保留（项目列表查询与创建 Payload 仍需要 `workspaceId`）。
- `apps/web/src/styles/features.css`：删除 `.dashboard-workspace-bar/.dashboard-workspace-label/.dashboard-workspace-hint` 及 720px 媒体查询中的对应死规则。
- `apps/web/src/i18n/en-features.ts`：删除仅被该提示使用的英文词条“可创建多个工作区并绑定模型与 Agent；未绑定的能力自动使用系统默认。”；“当前工作区”词条因 Automations 页仍在使用而保留。
- `e2e/automations-workspaces.spec.ts`：工作区用例入口从 Dashboard 顶条迁移到左栏 `workspace-chip`（chip → menu → Manage → Modal），创建/重载/编辑/删除后的断言统一改为 `chip.locator('strong')` 文本；文件头注释说明入口收敛原因。

**二、E2E 捕获的真实缺陷：rail 内 Modal 被侧栏包含块压塌**

迁移后首个定向 E2E 失败：`workspace-agent-mike` 复选框的 `check()` 超时——`<label class="agent-checkbox">` 拦截指针事件；失败截图显示 720px 的工作区管理 Modal 被压成左栏宽度的窄条，中文逐字竖排、Agent 复选行重叠。根因不是选择器或被删 CSS，而是：

- `Modal`（`apps/web/src/components/ui.tsx`）原本是**原地渲染**的 `position: fixed; inset: 0` 遮罩；
- 左栏 `.shell-rail`（`apps/web/src/styles/shell.css`）带有 `backdrop-filter: blur(18px)`，该属性会为所有 fixed 后代建立包含块（containing block），于是遮罩的 `inset:0` 相对 248px 侧栏而非视口解析；
- 此前 E2E 从 Dashboard 顶条的 Switcher 打开同一个 Modal，该实例位于 `<main>` 子树、没有此类祖先，因此一直正常；移除顶条后只剩 rail 实例，潜伏缺陷暴露。

**三、修复**

- 共享 `Modal` 改为通过 `react-dom` 的 `createPortal(..., document.body)` 渲染（保留 open/onClose/Esc/遮罩点击关闭/width/footer 全部契约），一次性消除所有位于带 `transform/filter/backdrop-filter/contain` 容器内的弹窗包含块风险。
- 移动端兜底：原 `@media (max-width: 640px)` 直接 `display:none` 整个 `.rail-bottom`，会让 ≤640px 底部导航完全失去工作区入口；改为隐藏 `.rail-brand` 与 `.provider-mini`，保留 `.rail-bottom` 中的 Switcher，并把 chip 压缩为 44×44 的头像圆钮（菜单向上弹出、管理 Modal 已 Portal 到 body，在 900px 以下管理面板自身降为单列）。

**四、验证证据**

- `pnpm typecheck`（5 个 TS 工程，含 server 测试与 `tsconfig.e2e.json`）退出 0。
- `pnpm test`：**238/238 通过，21 个 Vitest 文件**（i18n 完整性等全量复跑，删除词条未破坏词典门禁）。
- Playwright：先定向复跑迁移后的工作区用例通过（2.4s），再跑完整 `automations-workspaces.spec.ts` **3/3 通过（25.4s，含两条真实 Automation 执行）**；最后全量 **33/33 通过，11 个 spec（约 1.2 min，含自动 `pnpm build` 与 390px 响应式/排版用例）**，使用独立隔离库 `/tmp/atomkit-e2e-full.db`、端口 8901、Chrome serial。
- `pnpm build` 成功；最新产物 `apps/web/dist/assets/index-CKX9z8Lx.js`（537.69 kB / gzip 169.67 kB）与 `index-CKBN_Svo.css`（104.65 kB / gzip 19.67 kB）。8899 活动服务（后台任务、`/tmp/atomkit-local.db`、`WEB_DIST_DIR` 指向本 worktree 的 `apps/web/dist`）无需重启，静态资源按磁盘读取，浏览器硬刷新即加载新包；`/api/health` 200。

**五、边界**

本次只移动入口与修复容器缺陷，未改工作区/Automation 的服务端契约、数据模型与测试总数（仍为 238/21 与 33/11）。未执行 commit/push/公开仓库/部署/飞书等外发动作；未复制用户截图到仓库，`test-results/`、`playwright-report/` 与 E2E 临时库均不暂存。

### 3.4.7 2026-12-26 全站中文化扫尾（左栏 / 设置 / 各一级页 / Studio / 内置模板 / E2E 双语选择器）

**触发反馈**：用户切换语言后发现“其他页面的菜单或者展示项并没有切换为中文，比如左侧栏、设置项的展示文案”，要求所有页面涉及的展示尽可能翻译为中文；同时必须保留既有 zh⇄en 切换、完整英文字典与英文模式回归。

**一、方案：中文规范字面量即 i18n key，五面分工 + 主线收口**

- 沿用零依赖 i18n：中文规范字面量本身就是 dictionary key，`zh-CN` 下 `translate()` 恒等返回源中文，`en` 查 `enDictionary` 并支持 `{token}` 插值；React 内用 `useT()`，非 React 模块用 `translateExternal()`；偏好存 `localStorage`（`atomkit.language`，默认 `zh-CN`）并同步 `<html lang>`。
- 字典按域分块在 `apps/web/src/i18n/en.ts` 合并：`en-core / en-shell / en-features / en-studio / en-runtime`；`i18n.test.ts`（11 条）静态扫描全部非测试 `.ts/.tsx` 中 `t(...)` / `translateExternal(...)`：含汉字的 key 必须有英文译文、英文值不得含汉字、插值 token 名称与数量一致、禁止模板字符串 key、禁止跨 chunk 冲突译文。
- 按文件所有权拆成五个工作面并行改造，主线负责集成、门禁、E2E 与文档：A 外壳组（`AppShell`/`WorkspaceSwitcher`/`SettingsPage`/`DashboardPage`/`NotFoundPage`/`en-core`）；B 库页与 Automation 组（Projects/Discover/Templates/Automations 与三个 Automation 组件、`lib/templates.ts`、`en-shell`/`en-features`）；C Studio 组（12 个 `studio/*.tsx`、`StudioPage`、`lib/provider.ts`、新增 `studio/event-labels.ts`、`en-studio` 扩到 249 键）；D 运行时组（`runtime/Blocks.tsx`、Preview/Public/TemplatePreview 页、`en-runtime`）；E 共享模板组（`packages/shared/src/templates.ts`、`seed-data.ts`、`shared.test.ts` 与 `generator.ts` 回退名、server `api-flow` 选项值）。

**二、服务端英文持久化数据的“展示层双轨”**

Agent 事件标题、固定 brain 消息、Run 状态、编排模式、评审结论、提案状态、角色、版本来源、摘要状态等是服务端落库的英文枚举/文本，不能直接改存储与 API 契约。新增 `apps/web/src/studio/event-labels.ts`：

- `localizeEventText()` 仅在 `zh-CN` 覆盖已知英文事件标题/固定消息与正则模式，英文模式和未知字符串原样透传；
- 8 张规范中文 map 的值在组件内再经 `t(mapValue)` 渲染，因此 zh/en 两种语言都能正确本地化；
- `lib/provider.ts` 的执行方式标签（本地规则 Agent / 单 Agent / 远程 Provider）改用 `translateExternal`，并在 `provider.test.ts` 显式切到 `en` 以保留原英文契约断言。

**三、内置模板与种子数据中文化（含 shared dist 重建教训）**

五套内置模板（Acme 客户 CRM、海港咖啡馆、Flow 任务看板、Loop 反馈板、Nova 发布页）的展示名、标签、实体选项值（如 Contact.status `新客户/已确认/沟通中/已成交/已流失`、Deal.stage `初步接触/方案报价/商务谈判/已成交/已流失`）与 seed 同步中文化；实体机名、字段 `name/id/slug`、图标、类型、JSON key、枚举码保持英文。注意 server Vitest 通过 `@atomkit/shared` 的 `main: ./dist/index.js` 读构建产物，改 `packages/shared/src/templates.ts` 后必须 `pnpm --filter @atomkit/shared build`，否则 server 测试仍加载旧模板选项（本轮 `api-flow.test.ts` 2 条 400 即因此失败，重建后 18/18 通过）。

**四、爬虫审计后的最后一轮固定外壳清理（30 个规范 key）**

用仓库外只读 Playwright 爬虫遍历 19 个分区（爬虫脚本与输出均为仓库外临时文件，不入库），对残留固定文案做最长优先的确定性改名并同步英文字典键（英文值不变，保证英文模式与既有 E2E 契约），包括：`Public Gallery · 只读公开投影 → 公开画廊 · 只读公开投影`、`Starting Points · 原创示例夹具 → 起步模板 · 原创示例夹具`、`Automations · 真实调度与执行 → 自动化 · 真实调度与执行`、`创建/编辑 Automation → 新建/编辑自动化`（AutomationRow/CreateModal/空态/计数等 16 处）、`返回 Dashboard → 返回首页`、`浏览 Discover → 浏览发现页`、`Show in Discover（…）→ 在发现页展示（…）`、`Remix 这个应用/Remix 失败 → 二次创作这个应用/二次创作失败`、`Local Workspace → 本地工作区`、`Web App → 网页应用`、`搜索 Discover 应用 → 搜索发现页应用`、`查看实体 Schema → 查看实体字段结构` 等；`lib/spec.ts` 无标题兜底 `'Question' → '问题'`，`QuestionCard` 的 legend 改为 `t(question.title ?? question.prompt ?? question.id)` 使动态标题也走词典。同步更新 `e2e/typography-layout.spec.ts` 的完整标题常量与 `publish-public-remix.spec.ts`、`responsive-a11y.spec.ts` 的双语/三语 Remix 正则。

**五、E2E 选择器迁移原则**

默认语言仍为 `zh-CN`，所有受影响选择器改为“中文/英文双语正则 + 候选字符串逐个尝试”：如 `selectPreviewPage()` 依次尝试 `客户/客户管理/联系人/Customers`，客户状态下拉依次尝试 `新客户/新建/新线索/New` 后兜底 index；Queue 暂停标签断言 `/Paused|已暂停/`；Settings Provider Kind 可访问名放宽为 `/^(Kind|类型|Provider 类型)$/`。`selectOption({ label })` 在当前 Playwright 类型下只接受 `string`，不能传 RegExp。

**六、验证证据（本轮最终）**

- `pnpm --filter @atomkit/web exec vitest run src/i18n/i18n.test.ts`：11/11 通过（354ms）。
- `pnpm typecheck`：web / shared / server（含 `tsconfig.test.json`）/ `tsconfig.e2e.json` 全部退出 0。
- `pnpm test`：**238/238 通过，21 个 Vitest 文件**（8.07s）。
- `pnpm build`：成功；最新产物 `apps/web/dist/assets/index-B6WgME9A.js`（551.82 kB / gzip 176.00 kB）与 `index-CKBN_Svo.css`（104.65 kB / gzip 19.59 kB）。
- Playwright 全量：`E2E_PORT=8901 pnpm exec playwright test --project=chrome --reporter=list`（webServer 自动 `pnpm build`，独立 `/tmp/atomkit-playwright.db`，Chrome serial，workers=1）：**33/33 通过，11 个 spec，1.1m**；覆盖 i18n 中英切换与英文模板搜索、排版/390px 溢出、Studio 全部面板、Question Card、Queue、发布/公开 CRUD/Remix、Automation 真实执行与多工作区。
- 8899 生产式本地服务（后台任务、`/tmp/atomkit-local.db`、`WEB_DIST_DIR` 指向本 worktree 的 `apps/web/dist`）持续健康，静态资源按磁盘读取最新包，无需重启。

**七、保留英文的诚实边界**

以下内容刻意不翻译，避免破坏代码/API/审计契约：品牌与通用技术词 `AtomKit / AtomKit Studio / Agent / Run / Provider / API / Schema / CRUD / CRM / Token / Demo / Studio / Prompt / BYOK / SSRF / localStorage`；角色专名 `Mike / Emma / Bob / Alex`；机器标识（`multi-agent-local`、`rule-agent-brain-v1`、`ark-agent-plan`、环境变量名、URL、`app.spec.json` 等工件文件名、JSON key、实体 `Contact/Deal` 与字段 `name/email/status/stage`、seed 邮箱）；以及**服务端生成并持久化的自由文本审计正文**——Agent 协商消息、提案 rationale、批评 content、版本确定性摘要/Diff 描述、Publish Check 明细、Provider 预设描述等。事件标题与枚举已有 `event-labels.ts` 展示层映射，但自由文本正文若要中文化需要服务端按语言生成或新增展示层模式映射，属于后续可投入项；英文模式下所有 UI chrome 仍由完整英文字典覆盖并由 `i18n-language.spec.ts` 回归。

**八、外发边界**

本轮仅本地编码、测试、构建与只读爬虫审计；未执行 `git commit`、`git push`、创建/推送公开 GitHub 仓库、部署/Online Demo、飞书提交或更新，这些外发动作仍等待明确批准。未把用户截图、会话级临时路径、爬虫创建的项目 ID 写入受跟踪文件；`test-results/`、`playwright-report/`、`apps/web/dist/`、`*.db` 均不暂存。

> **同日提交后补记（2026-12-26 晚，最终状态）**：应用户明确指示，全部代码、测试与设计文档（`01`–`08` 及本交付记录）已在本地特性分支 `xifengdai/docs-website-architecture-design` 完成一次完整 `git commit`（提交前复跑 build/typecheck/Vitest 238/238 与密钥/日志/暂存卫生扫描，均通过；Playwright 最终数字为同日早些时候的 33/33）；随后按用户要求把面向笔试回收的简要提交说明移出 Git 跟踪——该文件仅保留在本地工作区供粘贴使用，并已加入 `.gitignore`，不随仓库分发，相关调整一并 amend 进同一个未推送的本地提交。该提交仅存于本机，仓库未配置任何 remote、分支无 upstream，**未 `git push`**；创建/推送公开 GitHub、部署 Online Demo、飞书提交或更新仍属冻结的外发动作，需另行明确批准。

#### 3.4.8 2026-12-26 真实 Model Brain 接通修复与运行时 AI Assist 切片

**A. Provider/Brain「预设消息」问题的根因与修复（提交 `abfac71`）**

用户在 `apps/server/.env` 配置真实 Ark Key 后，Agent 对话仍显示固定降级文案。排查确认是三层独立原因叠加：

1. 演示用 8899 后台进程以 `MULTI_AGENT_MODE=deterministic ARK_API_KEY=` 显式环境变量启动；自实现 dotenv 只在 `process.env[key] === undefined` 时注入，空字符串同样视为已定义，导致 `.env` 的 `auto` 模式与 Key 被压制。重启时改用 `env -u ARK_API_KEY ...` 且不显式设置 `MULTI_AGENT_MODE`，由 `.env` 注入。
2. 设置页保存的浏览器端 Key（`localStorage['atomkit.byok.testKey']`，12 小时 TTL）只被 `POST /api/provider/test` 连通测试使用；Web 创建项目与发消息均不携带 `providerOverride`，服务端 Run 路径实际只认全局环境变量 Key（服务端 BYOK 凭证存储已实现但未接 Web Run）。
3. `ark-code-latest` 为推理模型：隐藏 reasoning token 计入 `max_tokens`，Emma/Bob 的 360 上限调用出现 HTTP 200、`finish_reason:"length"`、`message.content=""`，而 NegotiationBrain 首次失败即永久关闭该 Run 的远程 Brain 并降级。直接探测确认唯一稳定有效的开关是请求体 `thinking: { type: "disabled" }`（`reasoning_effort:"low"`、`enable_thinking:false` 均被该端点忽略）；同时把 Brain 首次调用下限提高到 1200 tokens、空内容时以 2400 tokens 重试一次，并将 Provider 测试探针从 8 提到 64 tokens。

修复后用真实 Key 跑通一个极简番茄钟需求的完整 Team Run：`orchestrationMode=multi-agent-real`、Provider 来源 `env`、prompt/completion/total tokens 分别为 4083/3492/7575，10 条 Agent 消息全部为模型真实产出（Mike 开场、Emma 范围提案、Bob 架构批评、两轮修订、Alex AppSpec 候选叙述、Validator 工具调用与共识），无降级系统消息。注意模型只负责**协商文案**：落库 AppSpec 仍由确定性生成器/模板与 Zod 语义校验产生（该 Run 为确定性 Task 实体：title/status/priority/dueDate/description），本次未做「模型直接生成/改写 AppSpec」管线。

**B. 运行时 AI Assist：范围内的产品决策**

用户在三个候选方向（运行时 AI 动作 / 模型生成 AppSpec 管线 / 前端 BYOK 接 Run）中只批准第一项，因此本切片严格限定为「给生成应用加可选 AI 动作」，不扩张到 AppSpec 生成与 BYOK 接线。能力包括：

- **记录摘要（summarize）**：每个实体最多派生 1 个，来源优先 `textarea`，其次字段名/标签命中「备注/描述/内容/简介/反馈/notes/description/content/message…」的 text 字段；若存在另一个 textarea，则摘要可「采用」写入该目标字段，否则仅展示/复制。
- **智能分类（classify）**：对 options 为 2–8 个的 select 字段，按 textarea → 长文本关键词 text → 任意 text 的优先级选择来源字段；分类按钮挂在目标 select 旁，但请求携带 `sourceField` 跨字段读取表单中的正文。
- **应用内助手（assistant）**：独立运行时（`/preview/:id`、`/p/:slug`）右下角 Portal 悬浮抽屉，读取 AppSpec 第一个实体至多 20 条记录（公开端点 10 条）作为上下文，系统提示限定只能依据给定 Spec/记录回答、不得编造写删/发布动作；助手不执行任何数据修改。

**C. 契约、授权与配额**

- 共享层 `packages/shared/src/runtime-ai.ts` 是唯一的动作派生/匹配权威：`resolveRuntimeAiConfig(spec)` 返回 `{enabled, assistant, actions[]}`，稳定 id 为 `${entity}.${kind}.${sourceField}`（classify 追加 `.${targetField}`）；`AppSpec.ai?: { enabled?: boolean; assistant?: boolean }` 为可选 Zod 字段，旧 Spec 与无该字段的五套模板默认全开，`{ai:{enabled:false}}` 时路由返回 403 `ai_disabled`。
- 服务端路由 `apps/server/src/routes/ai-routes.ts`：
  - `GET /api/projects/:projectId/ai/status` → 配置、派生动作、`engine: 'model'|'local'`、模型名与配额上限（不返回任何 Key）；
  - `POST /api/projects/:projectId/ai/actions`；
  - `POST /api/public/sites/:slug/ai/actions`（仅读取已发布 `PublishedSite → AppVersion.specJson`，未发布/缺版本 404）。
- 入站 body 用 Zod 白名单解析（`action` 三枚举、字段坐标长度上限、`record` ≤40 键、`records` ≤20/公开 10、文本 ≤4000/公开 2000、问题 ≤1000），客户端传入的 `apiKey/baseUrl/providerOverride` 被 strip，端点只使用服务端全局 Provider；summarize/classify 的实体与字段坐标必须命中派生动作，否则 400 `ai_action_not_allowed`（details 回带允许的动作 id 列表）；助手空白问题返回 400 `ai_question_required`。
- 配额 `apps/server/src/services/ai-quota-service.ts` 为**单进程内存固定窗口**（文件注释明确重启重置、非分布式）：项目每项目每日 200 次请求 + 120,000 tokens（执行前检查 token 余量、执行后按 usage 记账）；公开路由每站点每日 100 次、每 IP 每小时 20 次；超限返回 429 `ai_quota_exceeded` 与 `Retry-After`，`details.scope` 区分 `project/project-tokens/public-site/public-ip`。IP 经 `sha256(进程随机盐 + ip)` 哈希，AI 配额层不保存原始 IP。对应环境变量：`AI_PROJECT_DAILY_REQUESTS`、`AI_PROJECT_DAILY_TOKENS`、`AI_PUBLIC_SITE_DAILY_REQUESTS`、`AI_PUBLIC_IP_HOURLY_REQUESTS`。
- 执行层 `apps/server/src/services/runtime-ai-service.ts` 提供完整确定性本地实现（抽取式中文摘要、子串+字符重叠分类、模板式记录助手），测试环境与无 Key 时功能不中断；远程调用复用 `callChatCompletion`（20s 超时、500 maxTokens、`disableReasoning:true`，classify 用 `responseJson` 且模型返回值必须属于该 select options，否则回退本地），**任何远程错误都被捕获并降级为 `engine:'local'` 结果，不向运行时抛 5xx**；记录上下文先经 `sanitizeRecords` 做条数/键数/单值 300 字/单条 JSON 2000 字符裁剪。

**D. 前端接线与 i18n**

- `apps/web/src/lib/runtime-ai.ts` 是 Web 侧的轻量镜像派生层（Web 工程不依赖 `@atomkit/shared`，沿用其自有归一化 `lib/types`；文件头注释要求与 shared 规则保持同步），并按 DataScope 分派 project/public 端点，template 预览不支持。
- `apps/web/src/runtime/AiControls.tsx`（300 行）：`AiFieldAssist` 在 `RecordForm` 与 `RecordEditorModal` 的每个字段下按 `findFieldAiAction` 条件渲染，接收整个表单 `values` 以支持 classify 跨字段读源；结果卡展示建议、引擎标（AI 模型/本地引擎/低置信度）、采用/复制（含非安全上下文 `execCommand` 兜底）/重新生成与 429 友好文案；采用只调用既有 `setValues` 不可变更新，不新增写库通道。`AiAssistantDrawer` 用 `createPortal` 挂到 `document.body`，避免 Studio/容器 `backdrop-filter` 包含块与 z-index 裁剪（沿用此前 Modal Portal 修复的教训），`embedded` 或 template/无端点作用域返回 null。
- 新增 15 条运行时英文词典到 `apps/web/src/i18n/en-runtime.ts`（AI 摘要/复制/已复制/发送/关闭等复用既有键），i18n 完整性测试 11/11 通过；样式以 `.rt-ai*` 追加到 `runtime.css`，复用 runtime 主题变量并含 640px 移动端适配。

**E. 测试与独立复核证据**

- 新增单元/集成测试 31 条：`packages/shared/src/runtime-ai.test.ts` 8 条（派生/去重/稳定 id/关闭策略/旧 Spec 默认）、`ai-quota-service.test.ts` 6 条（窗口耗尽、Retry-After、token 预算、IP 哈希不可逆与盐隔离）、`runtime-ai-service.test.ts` 10 条（裁剪、消息构造、本地摘要/分类/助手、注入假模型的远程成功/越界选项/异常降级）、`apps/server/test/ai-routes.test.ts` 7 条（app.inject + 真实 Prisma：status、三动作、白名单 400、`ai_disabled` 403、项目 429、公开路由 404/200/IP 429、伪造 Key 字段被忽略、Zod 400）。
- 主会话在子代理实现后独立复跑（非仅采信实现报告）：`pnpm typecheck` 五个 TS 工程退出 0；`pnpm exec vitest run --config vitest.config.ts` **276/276 通过，26 个文件，8.23s**；`E2E_PORT=8901 pnpm exec playwright test` **35/35 通过，12 个 spec，1.2m**，其中新增 `e2e/runtime-ai.spec.ts` 2 条：① `/preview/:id`（Loop 反馈板）填写中文反馈 → 跨字段智能分类断言命中「网站」→ 采用后 select 值持久到表单 → 摘要卡非空 → 经原必填校验保存成功 → 助手抽屉回答「共找到 N 条记录」且包含本次记录唯一后缀；② API 发布后 `/p/:slug` 访客可分类（命中「服务」）并看到助手入口。E2E 服务由 `e2e/support/start-server.sh` 强制 deterministic + 空 Key，因此全部走本地引擎，不依赖付费网络。
- `pnpm build` 成功，最终 Web 产物 `apps/web/dist/assets/index-CgWs9RWM.js`（560,229 B）与 `index-HCoxlFTx.css`（110,289 B）；8899 生产式进程已用新构建重启（后台任务 `bea9u1hki`，数据库仍为 `/tmp/atomkit-local.db`，`/api/health` 200）。
- 真实模型冒烟（8899 + `.env` 全局 Ark Key，低耗三次调用，不打印 Key）：对本地库中已有的番茄钟项目调用 status 返回 `engine:"model"` 与 3 个派生动作；summarize 返回忠实中文摘要（131 total tokens，`remainingRequests:199`）；classify 对「任务已经全部完成并提交验收」返回 options 内合法值「已完成」（239 tokens）；assistant 基于 Spec 与两条记录正确概括应用用途与记录状态（约数百 tokens）。
- 卫生扫描：新增生产文件无 `console.log`；无 Key 形态字符串；`docs/atoms-demo-design/09-exam-submission-brief.md` 仍被 `.gitignore` 忽略；`test-results/`、`playwright-report/`、`dist/`、`*.db`、`.env` 均未暂存。

**F. 已知限制（诚实边界）**

1. 配额为单进程内存固定窗口，重启清零，多实例/分布式部署需换 Redis/DB 实现；通用全局限流在本地演示启动中放宽到 `RATE_LIMIT_MAX=10000`，公开 `/p` AI 端点的实际盗刷防护主要依赖上述 IP/站点 AI 配额与输入裁剪。
2. 无注册登录：项目态 AI 端点与其他项目 API 一样凭不可枚举 Project ID 访问，不是租户鉴权边界；公网 Quick Tunnel 仍按用户此前选择保持运行（cloudflared 进程未停止），其域名属于基础设施敏感信息，不写入本文档与提交。
3. 助手只取第一个实体、不支持跨实体 join/聚合，也不执行写操作；摘要/分类仅覆盖确定性规则识别出的字段形态，其他字段不显示 AI 入口（刻意的白名单而非任意字段调用）。
4. 远程模型失败、超时或返回越界分类值时静默降级本地引擎，前端仅显示引擎标记，不暴露 Provider 错误细节；模型仍不生成/改写 AppSpec，浏览器 BYOK 仍未接入 Run。
5. 运行时 AI 切片代码与本节文档在记录时**尚未 commit**（用户选择先在本地 8899/隧道体验后再决定提交方式）；`abfac71` 的 Brain 修复已提交但同样未 push，仓库仍无 remote。

#### 3.4.9 2026-12-27 需求 → AppSpec 模型生成与 React/HTML 代码 npm 构建沙箱

**A. 问题与根因**

线上测试输入「请使用 React 生成一个可直接运行的 2048 小游戏，支持方向键移动、相同数字合并、分数统计和重新开始，并提供可交互的预览。」后，Run 成功并保存 v1，但预览是 Nova 发布页。排查：`generator.ts` 的 `detectTemplate` 仅包含 5 个模板关键词且没有游戏/2048 模板，prompt 命中 0 分 → 默认 `landing`；`createTemplateSpec` 对未知 templateId 也回退 `landingSpec`；`project-creation-service` 在创建期写入 baseline `workingSpecJson`；orchestrator 初始 Run 仅沿用 baseline（`applyChatEdit` 只在 edit 模式使用），模型只写协商文案；因此 Nova AppSpec 一路通过校验并成为 v1。根因是「需求 → 规格」只做了关键词选模板，没有真正的需求驱动生成，也没有任意 React/HTML 代码产物与构建沙箱。

**B. 需求 → AppSpec：确定性合成 + 模型驱动生成/编辑**

- `packages/shared/src/demand-synthesis.ts` + `generator.ts`：`detectDemandKind` 识别 2048/数字合并玩法，`synthesizeDemandSpec` 按 prompt 中明确提到的能力（方向键移动/相同数字合并/分数统计/重新开始）生成 `features` 与 `Score` 实体、表单表格和 `game2048` 运行时区块（无 preset 模板可回退）；未知 templateId 不再覆盖 prompt 分析，explicit known template 仍优先。`BLOCK_TYPES` 新增 `game2048`，Web `Game2048.tsx` + `lib/game2048.ts`（纯合并/移动/生成/终局逻辑与 10 条单测）与既有运行时 AI 回退相关派生协同工作。
- `apps/server/src/agents/appspec-generator.ts`：初始生成（返回完整 AppSpec）与编辑（返回 `{changed, reply, operations, spec}`）双通道；严格复用 `AppSpecSchema` + `validateAppSpec`，做安全归一（缺失 page/block id、`entity`→`entityName`、默认 schemaVersion/description/theme）、规模上限（8 页 / 每页 24 区块 / 80 区块 / 12 实体 / 每实体 24 字段 / 30 选项）、递归字符串裁剪（4000 字符）、响应大小上限（80k 字符）；首次失败带纠错提示重试一次（4200→6000 tokens、`disableReasoning:true`、60s 超时）；任何 provider/JSON/schema/语义失败均回退确定性结果并记录脱敏 `fallbackReason`；输出 token 计入 Run。`orchestrator.ts` 在单 Agent 与多 Agent 的 initial/edit 路径统一接入，记录 `spec.generated` / `spec.generation.fallback` 事件，并将模型 spec 的 `specSource/specModel` 写入 Alex 消息/提案 payload；初始模型 spec 替换 baseline 后清理旧实体种子记录。
- 行为：模型对普通需求生成结构化 AppSpec（页面/实体/字段/主题按 prompt），编辑时可整体重写/局部更新并保留未涉及部分；模型不可用/非法 JSON 时现有确定性模板/`applyChatEdit` 继续兜底；模型 `changed:false` 但确定性规则能识别出主题/文案改动时以确定性修改为准。

**C. 需求 → React/HTML 代码 + npm 构建沙箱**

- `apps/server/src/agents/code-generator.ts`：`detectCodeRequest` 识别显式 React/HTML/JS/CSS/游戏/2048/计算器/动画等需求；模型返回受限 JSON `{name, files}`（仅 `index.html` 与 `src/**/*.{ts,tsx,js,jsx,css}`，禁止 package/config/dotfile、禁止外部网络/远程资源、仅 react/react-dom），带一次纠错重试与脱敏回退；离线/模型失败时对 2048 需求返回确定性 React 2048 源码（`code-templates/react-2048.ts`：方向键/WASD/按钮移动、合并、分数/最高分、重新开始、终局/达成 2048 状态、localStorage 保护、390px 响应式）。代码编辑 `generateEditedCodeFiles` 在模型可用时返回完整更新文件集，失败/离线保持当前版本不变并在聊天中说明。
- `apps/server/src/services/code-sandbox-service.ts`：仅接受白名单文本文件（每文件 120k 字符、总计 500k、≤40 文件、必须含 `index.html`）；在 `data/code-builds/<buildId>/source` 临时工作区写入源码与固定受信 `package.json`/`vite.config.mjs`（React 19 + Vite 7 + fixed build 脚本、`base:'./'`、单 chunk、资源内联），symlink 本地 `apps/web/node_modules` 后以净化环境（仅 PATH/HOME/CI/offline flags）执行 `npm run build`，60s 硬超时、输出上限 16k、构建后校验 dist（≤120 文件 / ≤8MB）；把 JS/CSS 内联进 `index.html` 并移除外部资源引用，保存 manifest；任何失败清理工作区并返回受限日志（敏感路径脱敏）。服务端仅静态返回构建产物，绝不执行生成代码。
- 持久化与路由：Prisma `AppVersion` 增加 `artifactKind/codeFilesJson/codeBuildStatus/codeBuildLog/codeBuildId`；`createVersion` 支持 code artifact，`restoreVersion` 与公开 Remix 复制 artifact；新增 `GET /api/projects/:id/artifact`（appspec/code 视图 + code preview URL/文件清单）、`GET /api/projects/:id/code-preview/*`、`GET /api/public/sites/:slug/code/*`，所有代码响应带 `Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'`、`nosniff`、`Referrer-Policy: no-referrer`；`/api/public/sites/:slug` 返回 `artifactKind` 与 code 预览信息；发布检查对 code 版本校验构建成功。
- 生成编排：orchestrator 初始 Run 对显式代码/游戏需求先尝试代码生成与沙箱构建；成功则创建 `artifactKind:'code'` 版本并记录 `code.generated`（或 `code.generation.fallback` / `code.build.failed`）；代码生成无结果或构建失败则回退 AppSpec 模型生成/确定性 baseline。代码项目的后续聊天编辑走代码模型编辑+重建，离线时保持当前代码版本不变，避免被 AppSpec patch 覆盖。
- 前端：新增 `useProjectArtifact` 与 `lib/code-artifact.ts`；`PreviewPage`、Studio `PreviewPane`、`PublicSitePage` 在 code 场景以 `sandbox="allow-scripts allow-forms allow-modals allow-popups"`（无 `allow-same-origin`）iframe 渲染构建产物，AppSpec 场景保持原通用 Runtime；Studio 隐藏代码项目的页面选择/可视化编辑，运行流与恢复后同步 invalidate artifact 查询；新增 `生成代码预览/生成代码应用` 英文词条与 `code.generated/code.generation.fallback/code.build.failed` Run 事件标签/中文展示。

**D. 验证证据**

- 新增测试：`appspec-generator.test.ts`（15：JSON 提取、归一/上限/未知区块/悬挂实体拒绝、模型成功/一次纠错/超限与错误回退/脱敏/编辑成功/确定性回退/对话不变/同构 no-op）、`apps/server/test/appspec-generation.test.ts`（3：stub fetch 走真实 orchestrator 的初始模型 AppSpec、编辑模型 patch、非法 JSON 回退事件与种子清理）、`code-generator.test.ts`（9）、`code-sandbox-service.test.ts`（5：白名单/路径逃逸拒绝、真实 npm 沙箱构建 2048 与损坏代码失败）、`apps/server/test/code-artifact.test.ts`（3：离线 2048 构建→预览 CSP→编辑不变→发布→Remix；模型代码构建；构建失败回退 AppSpec）；`shared.test.ts` 增加需求合成 4 条；`e2e/game2048.spec.ts` 重写为 iframe 真实交互（方向键/按钮/重新开始、Studio 预览与公开 `/p/:slug`）。
- 全量门禁：`pnpm typecheck`（5 个 TS 工程）退出 0；**Vitest 339/339，34 文件，12.83s**；`pnpm build` 成功（Web `index-DWbuBTF-.js`）；**Playwright 42/42，15 spec，1.2 分钟（E2E_PORT=8901，独立 `/tmp/atomkit-playwright.db`）**。E2E 使用真实沙箱构建（每项目约 0.7s），不使用外部网络。
- 修复代码应用未变更编辑的聊天摘要：`chat-transcript-service` 原先对无版本 Run 固定输出「未检测到需要写入 AppSpec 的语义修改」，即使代码项目模型已给出实际回复；现在优先展示最近 Agent 决策/消息正文（去除英文 no-op 尾注），代码项目使用代码语义兜底文案，`completeUnchangedEditRun` 使用 `No generated code files…` 尾注与 `No generated code change needed` 步骤；新增集成测试覆盖对话式未变更回复与模型代码修改重建 v2。全量 339/339 Vitest。
- Studio 对话体验修复：`WorkingProcess` 改为在 `.chat-scroll` 内 `position: sticky; top: 0`（展开时 `.process-body` 限制 `max-height: min(44vh, 380px)` 内部滚动），滚动聊天时 Agent 状态与人物过程始终可见；消息卡片「查看该 Run 的 Agent 过程」点击时切换 Run、展开工作过程并平滑回滚到聊天顶部，点击当前 Run 也有明确反馈；新增 Playwright 用例验证粘性定位与点击行为。
- CTA/锚点链接修复与 AppSpec→代码迁移：`validateAppSpec` 新增 CTA/按钮/footer/navbar 链接校验（缺失 pageId 或 `#anchor` 不匹配任何 block id 报 error，促使模型纠错重试）；`RuntimeLink` 支持 `href="#blockId"` 平滑滚动及 `action:{type:"anchor",target}` 形态，目标不存在时渲染禁用态；编辑模式下 AppSpec 项目收到显式 React/HTML/游戏需求时改为生成新的 npm 沙箱代码产物版本（旧版本仍可恢复），代码生成 token 预算提升到 10000（重试 14000）并提示紧凑输出，修复长代码 JSON 截断；代码产物基线 spec 无效时用干净确定性 spec 兜底以保证版本/发布校验通过。已将线上数独项目 `cmy5e0og00000y10c1ub9x307` 通过该路径生成 v5 代码产物（真实模型 4 文件、沙箱构建、iframe 可玩 9×9 数独）。新增/更新共享校验与集成测试；全量 339/339 Vitest。
- 未选择模板时的待定预览页：`Project` 新增 `templateSelected` 标记（创建时是否有显式 templateId），DTO/前端类型同步；自由 prompt 项目在首个版本生成前（`currentVersionId` 为空）Studio 与 `/preview/:id` 不再渲染自动探测的兜底模板，而是显示「美好即将展现 / 正在按你的需求生成应用，请稍候…」待定页面（生成失败/停止时给出重试提示），首个版本完成后自动切换为真实 AppSpec 或代码产物；模板选择项目仍立即渲染所选模板。新增 `e2e/pending-preview.spec.ts` 两条用例验证自由 prompt 待定页与选模板不显示待定页。
- 大代码库按文件并行修改：代码编辑在现有文件总字符 > 8000 或需求说明 > 500 字时改为每文件独立模型调用（4 文件并行，返回 `{changed, reply, content?}`，按文件大小动态 token 预算 3000–16000、截断时单文件 20000 重试，用法汇总），避免在大 App（如 35k 字符 Sudoku）一次性返回整份文件映射时被 `max_tokens` 截断（实测 `finish_reason=length` 且 JSON 不完整）；小文件编辑保留原单次全量协议。新增 2 条 code-generator 单测（分文件成功与截断重试）；线上项目 `cmy5j42kd0014y1oznx6uithk` 重发多端设计 brief 后 Run 成功（141s、56209 tokens、生成 v3 代码产物 built）。全量 339/339 Vitest。
- 预览验证与 agent 团队结论 + sandbox 不兼容 API 修复：定位数独项目预览空白根因是模型生成的 PWA 代码在 sandbox iframe（无 allow-same-origin、opaque origin）中访问 `navigator.serviceWorker` 抛 SecurityError 导致 React 崩溃；`code-sandbox-service` 增加 sandbox 兼容性校验（拒绝 serviceWorker/PWA install、localStorage/sessionStorage/indexedDB、document.cookie、Notification/Cache Storage 等 API，确定性 2048 也改为纯内存最高分），代码生成/编辑提示明确禁止这些 API；新增 `preview-verification-service`（code：构建 + 产物内联 + sandbox 兼容检查；appspec：schema/语义/链接 + 可渲染检查），代码构建后未通过验证不创建版本，编辑失败回复带「问题尚未解决」；`orchestrator` 记录 `preview.verified` / `preview.failed` 事件并在单/多 Agent 最终 decision 消息追加「验证结论：本次需求已处理并通过服务端预览检查…」；`chat-transcript-service` 的 run-summary 展示验证结论；Web 增加预览事件标签。新增 sandbox API 拒绝与验证结论断言测试；线上多端数独项目经修复消息生成 v6（run `cmy5k3eg60003y16anpi0wo62`，70.7s），`preview.verified` 通过，浏览器实测 iframe 正常渲染 9×9 数独、无 pageerror，主聊天显示验证结论。全量 339/339 Vitest。
- 我的项目删除入口与确认弹层：`/my-projects` 卡片新增可见「删除」按钮（保留操作菜单内的删除），删除确认由原生 `window.confirm` 改为应用内 `Modal` 确认（显示项目名与不可恢复说明、`确认删除` 危险按钮）；服务端 `DELETE /api/projects/:id` 在级联删除项目/版本/记录/公开站点后，清理不再被任何版本引用的生成代码构建目录（`data/code-builds/<buildId>`，Remix 共享 buildId 时保留）；新增 `projects-library.spec.ts` 删除 E2E（卡片按钮 → 确认弹层 → 卡片消失 → API 404）。全量 339 Vitest、42 Playwright。
- 大需求编辑先规划再逐文件改写（Rooftop Escape → 街区狂飙）：排查用户反馈「Agent 没有按需求实现」：v3 仅替换 CSS（App.tsx 未变）——每文件编辑按旧文件长度给 6,978 tokens 预算，重写 10.7k 字符 App.tsx 时 `finish_reason=length` 截断；并行 4 文件调用下模型对 App.tsx 返回 no-op，仍凭 CSS 变更通过构建/静态预览检查并误报「需求已处理」；Alex 摘要还误用 baseline AppSpec 的「2 pages, 1 entity」上下文。修复：①大文件每文件预算统一 16000（重试 20000）且改用**先规划（`summary + files[{path,action,instructions}]`）→ 仅编辑计划要求变更的文件 → 顺序调用**；计划要求变更的文件若模型返回 `changed=false` 或内容不变会重试并最终报错（不再静默 CSS-only 成功）；②`CodeGenerationOutcome.changedFiles` 贯穿 code.generated 事件/结论；验证结论列出实际更新文件，并对含 3D/iOS/Android/PWA 的需求追加「当前预览为沙盒内 React Web 实现，原生/3D/PWA 未实现」的诚实说明；③单 Agent/多 Agent 代码产物的大脑上下文改为 code 事实（changedFiles/build/verification），不再喂 baseline AppSpec pages/entities。线上项目 `cmy5kk5e0002jy16a1qe2kgge` 重发 brief 后 Run `cmy5kzqkn0003y11b5gp3dcnk` 成功（104.8s、42,228 tokens），v5 更新 `index.html、src/App.tsx、src/styles.css`（App.tsx 10.7k→41k 字符），结论明确列出更新文件与平台限制；浏览器实测 iframe 渲染「街区狂飙」跑酷/角色滑板/道具升级/护盾/开始跑酷且无 pageerror。新增规划拒绝静默 no-op 的测试；全量 339/339 Vitest。
- Code 面板展示真实生成源码：代码产物项目（如 `cmy5kk5e0002jy16a1qe2kgge`）的 `/api/projects/:id/files` 与 `/files/content` 改为返回当前版本真实生成源码（`index.html`、`src/App.tsx`、`src/main.tsx`、`src/styles.css`，带 language/size/content），`/export` 也导出真实源码 map；AppSpec 项目继续返回派生的只读虚拟工件。Studio `CodeWorkspace` 接收 `artifactKind`，代码产物默认打开 `src/App.tsx`、不显示 `app.spec.json`，搜索/复制/导出均作用于真实源码，并在运行完成/恢复时 invalidate files 查询；新增代码产物 files/content/export API 断言与 2048 E2E Code 面板断言。全量 339 Vitest、42 Playwright。
- Agent 技能挂载：通过 `npx skills add https://github.com/anthropics/skills --skill ...` 将 6 个官方技能安装到 `.agents/skills`（保留 `skills-lock.json`，删除重复的 `.claude/skills` 副本），映射 Mike→`internal-comms`、Emma→`doc-coauthoring`、Bob→`web-artifacts-builder`、Alex→`frontend-design`+`theme-factory`、Validator→`webapp-testing`；`agent-skills.ts` 读取 `SKILL.md`（frontmatter 描述 + 正文，路径白名单/截断/缓存/缺失降级），注入 `model-brain` 对应角色 system prompt、AppSpec 生成/编辑 prompt 与代码生成/编辑/规划 prompt，并明确技能脚本仅为参考、不在服务端执行；新增 `GET /api/agent-skills` 与 Settings「Agent 技能挂载」面板（中英 i18n + 测试）。全量 339 Vitest（34 文件）、42 Playwright（15 spec）。









- 8899 本地生产式服务（`/tmp/atomkit-local.db`，`prisma db push` 补齐新列后重启）：真实 Ark Key 下以 `teamMode:false` 冒烟 2048 prompt——模型生成 4 个源码文件（`code.generated source=model`）、沙箱构建 `built`、Run succeeded（7096 tokens）、`/api/projects/:id/code-preview/index.html` 返回内联可玩 2048（CSP 正确），发布后 `/api/public/sites/:slug/code/index.html` 返回 200；另一条读书笔记 prompt 由模型生成 `读书笔记` AppSpec（2 页、6 区块、Book 实体 title/author/status/note，3219 tokens）并创建 v1。

**E. 边界与未做**

- 构建沙箱是单进程、本地工具链的进程级沙箱（文件/配置白名单 + 受信构建 + 超时/体积上限 + CSP/iframe 隔离），**不是**容器/microVM 隔离；不执行 `npm install` 任意依赖、不提供出站网络隔离；生产部署应替换为容器/microVM 构建与资源配额。
- 生成代码仅限 `index.html` + `src/**` 文本文件（React/react-dom），不支持任意 npm 依赖、后端服务或多页面路由；模型输出失败时只有 2048 有确定性代码回退，其余回退到 AppSpec 管线；代码项目的离线编辑保持原版本并给出说明。
- 旧项目 `cmy5e0og70000y10c1ub9x307` 仍保留原 Nova v1（未做数据迁移）；重新提交同一 prompt 即可得到修复后的结果。运行时沙箱产物目录 `data/code-builds` 为本地磁盘（`.gitignore` 忽略），未做自动清理策略。
- 本轮改动尚未提交（HEAD `f639348`，本地/远端 main 尚未包含本轮修改）；未执行 push、部署或飞书更新。

### 3.5 手工验收清单

部署后必须由人真实点一遍：

- [ ] `/dashboard` 与各一级页面在 1440px 无横向滚动；390px 下 App Shell 可通过抽屉导航。
- [ ] 示例 Prompt 可生成；自由输入一个非模板 Prompt 也不会白屏。
- [ ] `/my-projects`、`/discover`、`/templates`、`/automations`、`/settings/account` 的加载、空态、错误/重试（如适用）和主要按钮均有可见反馈。
- [ ] Agent 事件顺序合理，终态与 UI 一致。
- [ ] Preview 中所有主按钮都有响应，无死按钮。
- [ ] 表单校验错误清晰，提交成功后有关闭/刷新/提示。
- [ ] 刷新后数据存在。
- [ ] Chat 修改后 Preview 更新，版本列表新增。
- [ ] Restore 后 Preview 切到旧内容，且版本号新增而非覆盖。
- [ ] Publish 后无痕窗口可访问。
- [ ] 公开页刷新不 404。
- [ ] 手机视口下导航、表单、表格/卡片可用。
- [ ] Remix 后的新项目与原项目数据隔离或按复制策略展示。
- [ ] 重启服务后 SQLite Volume 数据仍在。
- [ ] Console 无未捕获异常；SSE 断连时有轮询或重连降级。

---

## 4. 本地开发与常用命令

README 中建议提供如下命令，实际包名/脚本以脚手架为准：

```bash
# 1. 环境
node -v          # 推荐 20/22 LTS
pnpm -v          # 推荐 pnpm 10

# 2. 安装
pnpm install

# 3. 环境变量
cp .env.example apps/server/.env

# 4. 数据库
pnpm db:migrate
pnpm db:seed

# 5. 开发
pnpm dev
# Web: http://localhost:5173
# API: http://localhost:8787
```

生产模式本地验证：

```bash
pnpm build
NODE_ENV=production \
DATABASE_URL=file:./data/atomkit.db \
WEB_DIST_DIR=../../apps/web/dist \
PORT=8787 \
pnpm --filter @atomkit/server start
```

然后访问 `http://localhost:8787/`，确认 Fastify 同时提供 SPA 和 API。

---

## 5. 容器化与部署 Runbook

### 5.1 `.dockerignore`

```gitignore
**/node_modules
**/dist
**/.turbo
**/coverage
**/playwright-report
**/test-results
**/*.db
**/*.db-journal
**/.env
**/.env.*
!**/.env.example
.git
docs
```

> 如果希望 Docker 镜像内包含设计文档，可移除 `docs`；通常运行镜像不需要。

### 5.2 参考 Dockerfile

以下是单容器、单 SQLite Volume 的参考实现；实际路径和启动脚本需按最终 monorepo 包名微调。

```dockerfile
# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@10.32.1 --activate
WORKDIR /app

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm --filter @atomkit/shared build
RUN pnpm --filter @atomkit/web build
RUN pnpm --filter @atomkit/server build
RUN pnpm --filter @atomkit/server prisma generate

FROM base AS runtime
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl curl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=8787
ENV DATABASE_URL=file:/data/atomkit.db
ENV WEB_DIST_DIR=/app/apps/web/dist

WORKDIR /app
COPY --from=build /app ./

RUN mkdir -p /data && chmod -R 777 /data
VOLUME ["/data"]

EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:${PORT}/api/health || exit 1

CMD ["sh", "-c", "pnpm --filter @atomkit/server prisma migrate deploy && node apps/server/dist/main.js"]
```

注意：

- 如果 server 的编译产物入口是 `dist/server/src/main.js` 或其他路径，以实际 `package.json/main` 为准。
- 若生产镜像清理 devDependencies 导致 Prisma CLI 不可用，可把 `prisma` 放在 `dependencies`，或在启动前用 init container / release command 执行 migration。
- 平台注入的 `PORT` 优先级高于 Dockerfile 默认值；配置代码应读取 `process.env.PORT`。
- `DATABASE_URL` 必须指向 `/data` 下的持久化 Volume，而不是容器临时层。

### 5.3 平台部署步骤（Railway/Render/Fly 通用）

1. 将代码推到 public GitHub 仓库。
2. 在平台选择 “Deploy from GitHub repo”，选择仓库和分支。
3. 选择 Docker 或根目录 Dockerfile。
4. 添加 Volume：
   - Mount path：`/data`
   - 用途：SQLite 数据库和可选备份。
5. 配置环境变量：

```env
NODE_ENV=production
HOST=0.0.0.0
PORT=8787
DATABASE_URL=file:/data/atomkit.db
WEB_DIST_DIR=/app/apps/web/dist
PUBLIC_BASE_URL=https://your-demo.example.com

# Provider / 多 Agent（v1.2）
MULTI_AGENT_MODE=auto
MODEL_PROVIDER=ark-agent-plan
ARK_BASE_URL=https://ark.cn-beijing.volces.com/api/plan/v3
ARK_API_KEY=
ARK_MODEL=ark-code-latest
OPENAI_BASE_URL=
OPENAI_API_KEY=
OPENAI_MODEL=
AI_VERSION_SUMMARY=true
AGENT_MAX_TURNS=16
AGENT_MAX_REVISION_ROUNDS=3
MODEL_TIMEOUT_MS=30000
PROVIDER_MAX_CONCURRENCY=2
PROVIDER_ALLOW_BROWSER_KEY=true
PROVIDER_ALLOW_CUSTOM_BASE_URL=false
PROVIDER_ALLOW_LOOPBACK_BASE_URL=false
PROVIDER_CREDENTIAL_TTL_MS=1800000
PROVIDER_CONFIG_ENCRYPTION_KEY=
ADMIN_TOKEN=

CORS_ORIGIN=https://your-demo.example.com
RATE_LIMIT_MAX=120
LOG_LEVEL=info
```

6. 配置健康检查路径 `/api/health`。
7. 首次部署查看日志，确认：
   - `prisma migrate deploy` 成功。
   - Fastify 监听 `0.0.0.0:$PORT`。
   - 静态目录存在。
8. 部署后绑定平台默认 HTTPS 域名；如有自定义域名再按平台文档配置。

### 5.4 部署后公网冒烟

按顺序验证：

```bash
curl -i https://your-demo.example.com/api/health
curl -s https://your-demo.example.com/api/provider/status
curl -I https://your-demo.example.com/
curl -I https://your-demo.example.com/p/known-slug
```

浏览器验证：

- [ ] `/dashboard` 与根路径重定向后的 CSS/JS 加载成功，无白屏。
- [ ] 创建 CRM 项目成功，Provider Status 与 Run 记录显示真实模型或离线规则模式。
- [ ] SSE 或轮询能看到 Run 完成，刷新后 Agent 消息/协商记录仍可恢复。
- [ ] Question 可回答并在刷新后保持只读已答状态；Queue 可新增、删除和自动排空。
- [ ] 新增记录成功并在刷新后存在。
- [ ] History Drawer 可打开，版本描述/Diff/AI 摘要状态和 Restore 行为正常。
- [ ] Code 工作区文件树、搜索、Tab、复制和导出可用。
- [ ] Publish Popover 成功发布，无痕窗口打开 `/p/:slug`。
- [ ] 公开页可写数据。
- [ ] Remix 成功。
- [ ] 在平台重启/重新部署一次服务，再确认 `/data/atomkit.db` 数据仍在。

### 5.5 SQLite 备份与恢复

备份（在有 Volume 访问能力的平台或 SSH 中）：

```bash
mkdir -p /data/backups
sqlite3 /data/atomkit.db ".backup '/data/backups/atomkit-$(date +%Y%m%d-%H%M%S).db'"
```

恢复：

```bash
cp /data/backups/atomkit-YYYYMMDD-HHMMSS.db /data/atomkit.db
```

若平台不提供 SSH，至少在重要演示前通过平台 Volume Snapshot 或下载数据库文件备份。

### 5.6 常见部署问题

| 问题 | 排查与处理 |
|---|---|
| 刷新 `/p/:slug` 404 | Fastify SPA fallback 未生效；非 `/api` GET 且静态文件不存在时返回 `index.html` |
| 数据库重启后丢失 | `DATABASE_URL` 未指向 Volume，或 Volume 未挂载到 `/data` |
| Prisma migration 失败 | 确认 Schema 已复制进镜像、`DATABASE_URL` 正确、启动命令执行 `prisma migrate deploy` |
| 前端请求 `/api` 404 | 生产同源时使用相对 `/api`，不要写死 `http://localhost:8787` |
| SSE 一直 pending 或被缓冲 | 设置 `X-Accel-Buffering: no`、心跳；前端实现轮询降级 |
| 平台 `PORT` 不匹配 | 监听 `process.env.PORT`，不要硬编码 8787 |
| 页面白屏且资源 404 | Vite `base` 应为 `./` 或 `/`，并确认 Fastify 静态前缀与构建产物一致 |
| 公网写入被 Rate Limit | 演示前适当调高限流，或将评审 IP 加入临时白名单；不要完全关闭限流 |

---

## 6. README 写作大纲

README 是评委快速理解项目的入口，建议包含以下部分：

```markdown
# AtomKit Studio — Agent-driven App Generation Demo

[在线 Demo] [公开应用示例] [演示视频/GIF]

## 一句话介绍
输入自然语言 → Agent 生成经校验的 AppSpec → 通用 Runtime 渲染真实可交互应用 →
SQLite 持久化 → 版本管理 → 公开发布与 Remix。

## 快速体验
1. 打开 Online Demo。
2. 点击“客户 CRM”示例并生成。
3. 在 Preview 中新增客户并刷新。
4. 用自然语言修改主题/标题。
5. Publish 后在无痕窗口打开 /p/:slug。
6. Remix 公开应用。

## 已实现功能
- 无注册 Home/示例 Prompt/模板选择
- 可配置 Provider：Ark Agent Plan OpenAI-compatible 预设、自定义 OpenAI-compatible、离线 Deterministic/Rule Provider 与 `/api/provider/status`
- 后端持久化多 Agent 协商：Mike/Emma/Bob/Alex 的消息、提案、批评、修订、仲裁/共识与 SSE/REST 恢复
- Agent 事件流、Working Process、工具卡、Question Card、持久化 Prompt Queue 和 Stop
- AppSpec + Zod/语义校验 + 通用 AppRuntime
- 动态表单、表格、搜索、分页和 CRUD
- SQLite 持久化与基础 Data Studio
- Chat/Visual Editor 迭代、不可变版本、确定性 Diff/描述、AI 变更摘要、非破坏式 Restore
- Dev Mode：`/chat/:id` 兼容路由、Code 文件树/搜索/Tab/只读工件/导出、Preview 设备/页面工具栏、History Drawer、Publish Popover
- Publish/Update/Unpublish、公开访问、Discover、Remix
- Docker 单容器部署、Volume 持久化、健康检查

## 未实现 / 有意裁剪
- 注册登录、多用户权限、协作和真实计费/Credits
- 任意 React/Node 代码生成、在线编译、npm install、终端与代码沙箱；Code 模式展示派生只读工件和 JSON/ZIP 导出
- 通用开放 Agent Harness、无边界自治或与 Atoms socket.io 协议完全兼容；本项目只在 AppSpec 受控域内实现多 Agent 协商
- 服务端托管的多租户 Provider Key；浏览器 BYOK 仅按单次 Run/短期内存保存，可选加密 Admin ProviderConfig 需额外配置
- Dev/Prod 双数据库环境、CSV 导入、自定义域名、SSL 管理和完整分析
- 移动端 Studio 完整工作台（生成应用支持移动端响应式）

## 关键架构决策
### 为什么使用 AppSpec + Runtime，而不是让 LLM 直接写任意代码？
稳定性、安全性、可测试性和 6–8h 交付确定性。

### 为什么默认 Ark 预设，同时保留离线规则 Agent？
系统默认提供火山方舟 Agent Plan 的 OpenAI-compatible 配置，部署者配置 `ARK_API_KEY` 后可使用真实模型协商与 AI 摘要；无 Key、网络波动、配额/模型错误或自动化测试时，Auto 模式降级到走同一协商协议的离线规则 Agent/确定性生成器。Provider Status、Run 记录和 UI 会标明实际模式与降级原因，评审主流程不依赖外部服务可用性。

### 为什么使用 SQLite + 单 Fastify 服务？
零外部依赖、易部署、可挂 Volume 持久化；模块边界保留未来迁移 PostgreSQL/独立 Worker 的可能。

### 工作稿、版本和发布版本如何区分？
Project.workingSpecJson、不可变 AppVersion、PublishedSite.publishedVersionId。

## 本地开发
（环境要求、安装、迁移、启动、测试命令）

## 测试
- Unit：Schema/Analyzer/Patcher/Slug/Record/Version/Diff/Provider/Negotiation/Queue
- API：Fastify inject 全链路、Mock Ark/OpenAI Adapter、Scripted Agent Provider
- E2E：Playwright generate → negotiation/question/queue/history/code → CRUD → publish → remix

## 部署
Docker、Volume、环境变量、migration、健康检查和备份。

## 安全说明
- 无登录 Demo，不要存储敏感数据。
- AI 只能生成受 Zod/语义校验的 JSON Spec，不能执行 Shell/SQL/任意脚本。
- 公开 Data API 只允许访问已发布 Spec 声明的实体。

## AI 协作说明（可选但建议）
说明使用了哪些 AI 工具、用于调研/设计/编码/测试/文档的哪些环节，以及如何人工验证。
如有账单，可按笔试要求附金额；没有账单不要编造。

## 致谢与资料边界
参考 Atoms 公开网站和帮助中心的产品概念；本项目为独立笔试 Demo，不复制其专有代码、Logo 或私有文档内容。
```

README 顶部应直接给出：

- Online Demo URL（建议直接提供 `/dashboard`，根路径自动重定向）。
- 一个已发布的 `/p/:slug` 示例应用。
- GitHub 仓库链接。
- 30–60 秒 GIF 或多张截图。

---

## 7. Public GitHub 提交清单

### 7.1 必须排除的文件

`.gitignore` 至少包含：

```gitignore
node_modules/
dist/
build/
coverage/
.env
.env.*
!.env.example
*.db
*.db-journal
*.sqlite
*.sqlite3
data/
.playwright-cli/
playwright-report/
test-results/
.DS_Store
*.log
```

特别注意不要提交：

- 飞书笔试文档原文导出、截图中包含候选人/HR 隐私信息的文件。
- HR 手机号、私人微信、邮箱、Token、Cookie、Chrome Profile。
- 复制的浏览器 Profile、Cookie 目录、临时抓取脚本产物和任何登录态。
- 平台部署密钥、数据库文件、`.env`、Service Account JSON。
- 任何包含真实个人数据的 SQLite 数据库。

### 7.2 公开前检查

```bash
git status --short
git log --oneline --decorate -5
git grep -nE "sk-[A-Za-z0-9_-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|api[_-]?key\s*[:=]|token\s*[:=]|password\s*[:=]" -- . ':!pnpm-lock.yaml' || true
```

如有 `gitleaks`，可运行：

```bash
gitleaks detect --source . --no-git || true
```

检查仓库历史中是否曾误提交 `.env` 或数据库；如果有，不能只删除当前文件，应清理历史或重新初始化一个干净仓库后再推送。

### 7.3 仓库元信息

- 仓库名建议：`atoms-demo`、`atomkit-studio` 或 `ai-app-generator-demo`。
- Visibility：**Public**。
- Description 用一句话说明项目。
- Topics 可加：`ai-agent`、`low-code`、`app-builder`、`react`、`fastify`、`prisma`、`sqlite`、`playwright`。
- 提交历史不必追求完美，但应有清晰的 `feat/test/docs/chore` 提交。
- 推送后用未登录浏览器窗口确认 README、代码和截图可见。

---

## 8. 飞书笔试文档副本填写模板

> 以下为可直接粘贴到笔试文档副本“4.【笔试结果回收】”附近的中文模板。所有 `【】` 占位必须替换；不要把私有笔试原文、HR 手机号或内部抓取过程写入 public GitHub。

### 8.1 链接区

```text
在线 Demo（`/dashboard`，无需注册）：
【https://your-demo.example.com】

已发布示例应用（/p/:slug）：
【https://your-demo.example.com/p/your-live-slug】

GitHub 源代码（Public）：
【https://github.com/your-name/atoms-demo】

演示视频 / 截图（可选）：
【https://...】
```

### 8.2 实现思路

```text
本 Demo 聚焦 Atoms 的核心闭环：自然语言描述需求 → Mike/Emma/Bob/Alex 在受控 AppSpec
领域内进行持久化提案、批评、修订和仲裁/共识 → 生成经过 Zod 和语义校验的 AppSpec →
通用 AppRuntime 渲染真实可交互应用 → SQLite 持久化业务数据 → 版本描述/Diff/AI 摘要与
非破坏式恢复 → 公开发布 → 访客使用与 Remix。Dev Mode 还提供 Questions、Queue、
Working Process、Code 工件、History Drawer、Publish Popover 和基础 Visual Editor。

系统采用 pnpm monorepo：React + Vite 前端，Fastify + TypeScript + Prisma + SQLite
后端，packages/shared 共享 AppSpec、Provider、Negotiation、Queue、Interaction 和
VersionSummary 类型与校验。生产环境由单个 Fastify 服务同源托管 API、SSE 和前端静态资源，
SQLite 文件挂载到持久化 Volume。

Provider Registry 默认内置火山方舟 Agent Plan 的 OpenAI-compatible 预设
（Base URL: https://ark.cn-beijing.volces.com/api/plan/v3，默认模型: ark-code-latest），
也支持自定义 OpenAI-compatible Provider 和离线 Deterministic Provider。配置 Key 且模式为
real/auto 时可运行真实模型 Brain 与 AI 摘要；无 Key、故障或测试环境下，Auto 模式降级为
走同一协商协议的规则 Agent。UI、Provider Status、Run 记录和 README 会标明实际模式，
不把离线协议演练表述成真实 LLM 自主协商。所有 Agent/模型只能输出受校验的 AppSpec 或
受控工具动作，不能执行任意 Shell、SQL 或脚本，以降低代码执行和数据安全风险。
```

### 8.3 关键取舍

```text
1. AppSpec + 通用 Runtime，而不是让模型直接生成任意 React/HTML 并执行：
   牺牲部分生成自由度，换取 6–8 小时内的稳定性、安全性、可测试性和一致 CRUD 体验。

2. 默认 Ark/OpenAI-compatible Provider 预设 + 离线规则 Agent 兜底，而不是强依赖在线大模型：
   部署者配置 Key 后可展示真实模型协商和 AI 版本摘要；无 Key、网络/配额异常或自动化测试时，
   Auto 模式使用同一 Negotiation Protocol 的 Rule Brain/Deterministic Generator，保证评审链接
   随时可跑。实际模式、Token 用量和 fallback reason 通过 Provider Status/Run 记录透明展示。

3. SQLite + 单 Fastify 服务 + Volume，而不是微服务/外部数据库/前端分离部署：
   减少部署和网络变量，满足 Demo 持久化；模块边界保留未来迁移 PostgreSQL 和独立 Worker 的空间。

4. 无注册、随机 Project ID/Slug，而不是完整 Auth/Workspace：
   响应题目“无需注册功能”的要求，把时间投入生成、交互、数据、版本、发布和 Remix 闭环；
   README 明确无认证 Demo 不应存储敏感数据。

5. 工作稿、不可变版本、Published Version 三态分离：
   Chat/Theme/Visual Editor 修改先产生新版本和工作稿，只有显式 Publish/Update 才改变公开链接，
   Restore 通过复制旧 Spec 为新版本实现非破坏式回滚。

6. 高保真 Dev Mode 建立在自有 AppSpec Runtime 上，而不是伪造真实代码沙箱：
   Code 模式展示从 Spec 派生的只读工程工件和导出；Preview/Visual Editor 直接操作自有 Runtime 的
   语义选择器与校验 Patch。这样可实现文件树、搜索、Tab、History、Queue、Question、Publish Popover
   等产品交互，同时明确不声称在线编译/运行任意 Vite/React 项目。
```

### 8.4 当前完成程度

```text
本地已完成并经自动化验证（2026-12-27 最新：`pnpm typecheck`（含 server 测试 tsconfig 与 E2E TS，共 5 个 TS 工程）、**339/339 Vitest（34 个测试文件）**、`pnpm build`（Web 产物 `index-DWbuBTF-.js`）、**全量 42/42 Playwright/Chrome（15 个 spec，约 1.2 分钟，production topology 指向 8899 生产式 Server）**；先后完成移动端/无障碍优化、聊天历史/进度询问/live Run 查看状态/失效深链恢复、首页标题碎片与全站排版裁切审计、全局中英文切换与 Starred 筛选修复、模板直达预览/手动 Automations/多工作区、全站中文化扫尾、真实 Ark Model Brain 接通修复（commit `abfac71`）、运行时 AI Assist（commit `f639348`），以及最新的需求驱动生成：2048 需求合成、模型驱动 AppSpec 初始/编辑生成、React/HTML 代码生成 + npm 构建沙箱 + 安全 iframe 预览/发布/Remix（工作树待提交），详见 §3.4.1–§3.4.9）：
- 无注册 `/dashboard`、App Shell、示例 Prompt、模板选择和项目创建
- Provider Registry、Ark Agent Plan 默认预设、OpenAI-compatible/Deterministic Provider 与 `/api/provider/status`；BYOK 原始 Key 仅走项目作用域 TTL 内存凭证交接，Queue 入队即校验 Provider 安全边界，错误/日志/嵌套 details/响应统一脱敏（含全部 Cookie 键值对与请求 URL 敏感 query），Base URL 拒绝 userinfo/query/fragment 凭证，生产默认关闭 Loopback Origin，Provider Fetch 禁止 Redirect  pivot，自定义 Origin 不继承服务端 Key
- 后端持久化多 Agent 协商：AgentMessage/Proposal/Critique/Decision/Interaction/Queue 与 SSE/REST 恢复；Team-off Solo 快速路径保留独立 `single-agent` 身份
- Working Process、工具卡、Question Card（含刷新/重放恢复）、Prompt Queue Dock（暂停/编辑/删除/恢复/排空）、Stop/失败状态；主聊天合并展示持久化消息与每个 Run 的确定性摘要，可跳转到对应 Run 的 Agent 过程，查看历史 Run 时仍保留 live Run 控制与返回入口
- CRM/任务/学习等模板核心场景，以及通用 Runtime、导航、Hero、Features、Stats、表格、动态表单、FAQ、CTA、Footer 等区块
- 记录新增、查询、编辑、删除、搜索、分页、校验与 SQLite 持久化；Studio Data Panel 提供基础数据管理
- Chat/Visual Editor 迭代、主题/文案/字段/语义样式修改、高置信进度/状态只读问答、无法识别指令的 no-op Run 保护、不可变版本、确定性 Diff/描述、AI 摘要失败兜底和非破坏式恢复
- `/chat/:projectId?block=Editor|Preview|History|Data` 兼容路由、Code 只读工件工作区、History Drawer、Publish Popover
- Publish/Update/Unpublish、公开 `/p/:slug`、公开 CRUD、Discover 和 Remix
- Dockerfile/Compose、持久化 Volume、`/api/health` 与单服务同源托管配置；但当前工作区无 Docker CLI/daemon，镜像构建尚未实际验证
- 339 个单元/API/前端辅助测试（34 个 Vitest 文件，覆盖意图分类、Automation、错误脱敏、工作区、模板预览存储、i18n 完整性、Run 轮询、运行时 AI、2048 游戏逻辑、需求合成、模型驱动 AppSpec 生成/编辑、代码生成、npm 沙箱构建与代码产物 API）与 42 条 Playwright E2E 测试（15 个 spec：评审主流程、390px 响应式/无障碍、排版/裁切、Starred 筛选、中英文切换、模板直达预览、工作区/Automations、运行时 AI，以及提示词驱动 React 2048 代码沙箱预览/发布，详见 [§3.4.8](#348-2026-12-26-真实-model-brain-接通修复与运行时-ai-assist-切片) 与 [§3.4.9](#349-2026-12-27-需求--appspec-模型生成与-reacthtml-代码-npm-构建沙箱)）；README 含本地运行、测试、环境变量、部署、安全边界和诚实完成度说明
- 2026-12-26 完成首页标题碎片修复与全站排版/裁切审计：移除脆弱的 `::first-line` 渐变裁切契约，改显式 accent span + CJK 安全行距；修复 390px 下 Dashboard View all 与 Studio Working Process 两处真实裁切，并预防性加固生成应用 Runtime 与 404 标记排版
- 2026-12-26 模板直达预览：`/templates/:templateId` 可直接浏览器访问/分享，无状态 `POST /api/templates/preview-spec` 生成 AppSpec，第三类 DataScope（template）+ 内存预览存储支撑同一个真实 Runtime 的导航与记录 CRUD，`使用此模板` 预填 Dashboard Composer
- 2026-12-26 手动 Automations 全栈：截图契约的手动创建/编辑 Modal（任务、new/existing chat 单选卡与真实 Chat 下拉、Custom/Daily/间隔步进/时间/时区/通知、校验前禁用提交），`Automation/AutomationRun` 持久化，真实 run-now（202）与 `main.ts` 内调度器（`AUTOMATION_SCHEDULER_ENABLED/INTERVAL_MS`，到期 CAS 认领 + 提前推进 `nextRunAt` 防重复触发），new_chat 创建真实 Project+初始 Run，existing_chat 走编辑 Run 或持久化 Queue，AutomationRun 由真实 AgentRun 终态结算，历史深链进入 `/projects/:id?run=<agentRunId>`
- 2026-12-26 多工作区：`Workspace` 模型与 `/api/workspaces` CRUD，AppShell chip + Dashboard 工作区条 + 720px 管理 Modal 支持创建/编辑/删除多个工作区并绑定 agentMode（system/solo/team）、model 与 Agent 子集；未绑定/未知/空 id 经 `resolveWorkspaceRuntime` 回退内置受保护的 `local` 与系统默认；选择经 `atomkit.workspaceId` 跨刷新持久化；删除工作区不级联其松散关联的 Project/Automation

尚未完成、未验证或有意简化：
- Public GitHub 仓库已按明确授权创建并推送至 `https://github.com/xifengdai/atomkit-studio`（main，公开）；Online Demo URL、公网无痕/手机冒烟和飞书最终提交仍待明确批准。最新需求驱动生成/代码沙箱改动仍在本地工作树未提交（HEAD `f639348`），尚未推送
- 真实模型生成能力（2026-12-27 更新）：已配置服务端 `ARK_API_KEY` 并在 8899 生产式服务上真实跑通 Model Brain 协商、AI 版本摘要、**模型驱动 AppSpec 初始/编辑生成**（读书笔记 prompt → 读书笔记 AppSpec/Book 实体）与 **模型驱动的 React/HTML 代码生成 + npm 沙箱构建**（2048 prompt → 4 个源码文件 → 构建成功并可在 sandboxed iframe 预览/发布）；模型输出均经 Zod+语义校验与上限/裁剪，任何失败回退确定性结果并记录脱敏原因。浏览器 BYOK 仍未接入 Run（设置页 Key 仅用于连通测试）
- 运行时 AI Assist：生成应用支持可选「AI 摘要 / 智能分类 / 应用内助手」（`AppSpec.ai` 可关，旧 Spec 默认开），全部经服务端代理、派生动作白名单与内存固定窗口配额（项目 200 次/日 + 120k tokens/日；公开每站点 100 次/日 + 每 IP 20 次/小时，IP 仅存加盐哈希），远程失败静默降级确定性本地引擎；配额重启重置、非分布式，公开 `/p` 端点无登录且 Quick Tunnel 仍按用户选择保持运行；助手只读第一个实体且不执行写操作；模板内嵌预览不显示 AI 入口
- README/仓库尚未包含真实截图或 GIF；不要在提交材料中声称已有在线地址、截图或 Docker 镜像验证
- 完整注册登录、多用户权限、协作、真实计费/Credits 和审计；匿名 Demo 数据池不是安全边界
- 代码生成与沙箱的边界：支持生成受限 React/HTML 源码（`index.html` + `src/**`，仅 react/react-dom）并在本地进程级 npm 构建沙箱（固定受信 Vite 配置、白名单文件、离线本地依赖、超时/体积上限）编译，产物在无同源权限 sandboxed iframe + 严格 CSP 中预览/发布；不支持任意 npm 依赖安装、出站网络沙箱、容器/microVM 级隔离、终端或后端代码生成。Code 面板对 AppSpec 项目仍为派生只读工件与导出
- 通用开放 Agent Harness、无边界自主 Agent，或与 Atoms socket.io 私有协议/真实 Dev Mode 工程会话完全兼容
- 服务端多租户 Provider Key 管理、完整加密 Admin ProviderConfig、浏览器 BYOK 跨设备同步；Settings 仅有显式 opt-in 的本机 12 小时 localStorage 便利副本
- 多副本部署、分布式锁/凭证共享、PostgreSQL 迁移、Dev/Prod 数据环境隔离、CSV 导入导出、完整 Cloud Database 控制台
- 自定义域名、SSL 自动化、SEO/Ads/Analytics、支付和第三方 OAuth/MCP 集成
- Queue 拖拽排序、Visual Editor 多选/高级属性、ZIP 导入导出、Message Feedback 分析等未完成的 P1
- Studio 移动端已修复首屏/聊天/Preview/Public 顶栏横向溢出，补齐关键图标按钮 Accessible Name，并通过 Playwright 覆盖 Preview/Code/Data 切换、More/Provider/Publish 弹层开关与无 `pageerror`；扩展回归还修复了 Studio Data 面板缺少可选 DataScope 上下文导致的崩溃。History/Visual Editor/Code 深度编辑/Data 表格复杂编辑等小屏深度操作与完整手势体验仍需继续打磨，生成的公开应用已支持移动端响应式
```

> 提交前必须按真实代码修改这一段，不能把设计文档中的 P0/P1 全部写成“已完成”。未实现项明确写出，比夸大完成度更符合工程交付评分。

### 8.5 如果继续投入时间，扩展优先级

```text
P0（继续打磨评审主路径）：
1. 补充更多 E2E 和边界测试，修复移动端表格/表单细节。
2. 完善演示数据、空态、错误态、Loading 和无障碍。
3. 增加一键演示脚本/种子数据，保证公开链接重启后仍有稳定内容。

P1（增强产品亮点）：
1. 扩展 Provider 测试连接、加密 Admin ProviderConfig、Token/成本图表、更多模型预设和 Structured Output 稳定性。
2. 完善 Visual Editor：多选、对齐/间距/字号/阴影等属性、样式 Draft 与 Ask context 的完整往返。
3. 增强 Queue：拖拽排序、内联编辑、Pause/Resume、Send now 和并发去重；完善 Message Feedback。
4. 增强 History：版本缩略图、版本对比、AI Summary 重新生成、分享/比较和回滚到线上版本。
5. 增强 Data Studio：CSV 导入导出、筛选视图、字段管理和 Dev/Prod 环境。
6. 增加访问统计、错误监控和发布版本 diff。

P2（平台化能力）：
1. Auth/Workspace/权限/协作与审计日志。
2. PostgreSQL、对象存储、异步 Run Worker 和分布式 SSE Pub/Sub。
3. 安全代码沙箱，支持有限依赖的真实代码产物预览。
4. 自定义域名、SEO/OG、Analytics、Stripe/Credits、OAuth/MCP 集成。
5. 模板市场、Remix 来源谱系、评论和社区治理。
```

### 8.6 测试与验证说明

```text
本地验证：
- pnpm install
- pnpm db:migrate
- pnpm test
- pnpm test:e2e
- pnpm build

线上验证：
- /api/health 返回数据库正常
- `/dashboard` 创建项目 → Agent 生成 → CRUD → 刷新持久化
- Chat 修改 → 新版本 → Restore
- Publish → 无痕窗口打开 /p/:slug → 提交数据 → Remix
- 重启/重新部署服务后 Volume 中数据仍存在
- 390px 移动视口下公开应用核心流程可用
```

### 8.7 AI 工具账单（可选加分材料）

如笔试允许附 AI Coding 工具账单，按真实情况填写：

```text
AI 工具使用说明：
- 工具名称：【Claude Code / Cursor / Codex / 其他】
- 使用方式：【需求梳理、架构设计、代码生成、测试编写、文档整理、代码审查】
- 订阅/账单金额：【如实填写币种和金额，例如 USD 20/月】
- 账单截图或导出材料：【作为附件/链接，注意遮盖订单号、支付账号等隐私】
```

没有账单或不方便提供时不要虚构金额；可只说明 AI 协作方式和人工验证过程。

---

## 9. 最终人工提交检查

### 9.1 链接

- [ ] Online Demo 在无痕窗口可打开。
- [ ] 已发布示例 `/p/:slug` 在无痕窗口可打开。
- [ ] GitHub 仓库未登录可访问，且不是 private。
- [ ] README 中所有链接有效。
- [ ] 飞书文档副本链接权限允许 HR/面试官查看（按飞书要求设置）。

### 9.2 内容真实性

- [ ] README 和飞书说明中的功能均能在线演示。
- [ ] 未把计划中但未实现的功能写成已完成。
- [ ] 在线 Demo 没有明显测试垃圾数据或隐私数据。
- [ ] GitHub 中没有私有笔试原文、HR 手机号、Cookie、Token、`.env` 或数据库文件。
- [ ] 截图/GIF 中没有浏览器书签、个人账号、通知或敏感信息。

### 9.3 稳定性最后一轮

- [ ] 重新部署后健康检查通过。
- [ ] 服务重启后数据仍在。
- [ ] 公开链接刷新不 404。
- [ ] 手机视口可完成导航和表单提交。
- [ ] `/dashboard` 冷启动加载时间可接受（建议首屏资源尽量精简）。
- [ ] 演示前准备好备用录屏/GIF，防止现场网络或平台故障。

### 9.4 提交动作

1. 确认飞书副本标题包含姓名。
2. 在“4.【笔试结果回收】”指定位置粘贴 Online Demo 和 GitHub 链接。
3. 粘贴实现思路、完成程度、后续扩展、测试说明。
4. 按要求检查是否需要附上 AI 账单。
5. 保存并重新打开副本，确认格式和链接无误。
6. 将笔试文档链接发送给对接 HR。
7. 提交后不要立即对线上 Demo 做高风险重构；如必须修复，只做热修并再次跑主路径。

---

## 10. 实现期间的风险控制原则

1. **主链路优先于亮点**：生成、CRUD、持久化、版本、发布、Remix 必须先稳定。
2. **每 30–60 分钟提交一次可运行代码**：避免最后无法回滚。
3. **先写最薄端到端骨架**：创建项目 → 固定 Spec → Runtime 渲染 → 发布，再逐步替换为真实生成和完整区块。
4. **不要中途更换核心架构**：AppSpec/Runtime 方案一旦开始实现，就不要在时间压力下重写为任意 HTML 沙箱或 Next.js 全栈，除非当前方案被证明无法运行。
5. **所有外部依赖都要有降级**：LLM、SSE、图片、字体、图表库失败时，主流程仍可用。
6. **安全边界不能省**：即使无登录，也要做输入校验、实体白名单、Slug 保留词、Body Limit、密钥扫描和公开 API 范围控制。
7. **部署要尽早验证**：建议在第 4–5 小时就完成一次测试环境部署，不要等到最后 30 分钟才第一次接触 Volume、Docker 和平台端口。
8. **诚实描述 AI/Agent 能力**：离线规则协商就标明 `multi-agent-local/deterministic`，真实模型驱动才写 `multi-agent-real`；已实现的受控多 Agent 协商、Provider 和 AI 摘要可以陈述，未实现的通用 Agent Harness/任意代码沙箱不得夸大。
