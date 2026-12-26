# 02 · 系统架构与工程结构

## 1. 架构目标与约束

### 1.1 必须满足

- 6–8 小时内可完成核心闭环，并预留 Buffer 处理部署和测试问题。
- 单一公网 URL 可访问；无需注册即可创建项目。
- 刷新页面、重启服务后，项目、版本、消息和业务数据不丢失。
- AI 生成结果必须可校验、可渲染、可测试，不能依赖“模型可能写出能运行的代码”。
- 生产部署尽量只依赖一个 Web Service + 一个持久化 Volume，不强制 Docker Compose、K8s、外部数据库或多个密钥。
- 前后端共享 `AppSpec` 类型和 Zod Schema，减少协议漂移。

### 1.2 明确约束

- 首版只运行**单实例**。AgentRun 使用进程内异步编排 + 数据库事件表；不实现分布式任务队列。
- SQLite 是单文件数据库，适合 Demo 和低并发评审；不要在文档中宣称支持多实例水平扩展。
- 不做任意代码执行、容器构建、npm install 或用户上传可执行文件。
- 无登录意味着任何拿到随机 Project ID / Slug 的人可访问对应 Demo；因此不能存放真实密钥或敏感业务数据。

---

## 2. 总体架构

```mermaid
flowchart TB
  subgraph Browser[浏览器 React SPA]
    Home[Home / Templates / Discover]
    Studio[Studio 三栏工作台]
    Runtime[AppRuntime 通用渲染器]
    Public[Public App / Remix]
    Query[TanStack Query + API Client]
  end

  subgraph Server[Fastify 单服务]
    Static[@fastify/static 托管 Web Dist]
    Routes[REST + SSE Routes]
    ProjectSvc[Project/Version Service]
    RunSvc[Run/Event + Negotiation Orchestrator]
    Agents[Multi-Agent Runtime / Tool Gateway]
    Generator[Spec Generator + Diff/Summary]
    Provider[ModelProvider: Ark / OpenAI-compatible / Deterministic]
    RecordSvc[Record Validation Service]
    PublishSvc[Publish/Remix Service]
    Bus[In-process Event Bus]
  end

  subgraph Persistence[持久化 Volume]
    SQLite[(SQLite via Prisma)]
    Files[可选上传/导出目录]
  end

  Home --> Query
  Studio --> Query
  Runtime --> Query
  Public --> Query
  Query -->|/api/* JSON/SSE| Routes
  Routes --> ProjectSvc
  Routes --> RunSvc
  Routes --> RecordSvc
  Routes --> PublishSvc
  RunSvc --> Agents
  Agents --> Generator
  Agents --> Provider
  Generator --> Provider
  RunSvc --> Bus
  Bus -->|SSE| Routes
  ProjectSvc --> SQLite
  RunSvc --> SQLite
  RecordSvc --> SQLite
  PublishSvc --> SQLite
  Static --> Browser
```

### 2.1 为什么采用单体式模块化架构

评审最在意的是**完整产品闭环和稳定性**，不是微服务数量。将 Web 静态资源、API、SSE 和 Agent 编排放在一个 Fastify 服务中：

- 本地只需要启动一个后端和一个 Vite Dev Server。
- 生产只部署一个服务和一个 SQLite Volume。
- 同源访问避免 CORS、Cookie、SSE 代理和多域名环境变量问题。
- 模块仍按领域拆分，后续可把 Run Worker、Record API 或 Runtime 独立出去。

---

## 3. 技术选型

| 层 | 推荐选型 | 版本/约束 | 选择理由 |
|---|---|---|---|
| 包管理 | pnpm workspace | pnpm 10.x；Node 20+，推荐 Node 22 LTS | 共享包、脚本和依赖缓存效率高；本机已有 pnpm 10.32 |
| 前端 | React + TypeScript + Vite | React 18/19 稳定版，Vite 5/6/7 按模板兼容选择 | 生态成熟、构建快、适合复杂工作台 |
| 路由 | React Router | v6/v7 | Home、Studio、Preview、Public 路由清晰 |
| 服务端状态 | TanStack Query | v5 | 处理加载/错误/缓存/失效，减少手写 useEffect |
| 样式 | Tailwind CSS + CSS Variables | 与 Vite 插件版本匹配 | 快速构建 Studio；主题 Token 用 CSS 变量驱动 Runtime |
| 图标 | lucide-react | 稳定版 | 轻量、统一，避免复制 Atoms 专有素材 |
| 表单 | react-hook-form + Zod | 可选；动态表单也可先手写 | 提升校验和可访问性 |
| 后端 | Fastify + TypeScript | Fastify 4/5 按插件兼容性选择 | 内置 Schema、日志、插件体系，适合 SSE 和静态托管 |
| 校验 | Zod | v3 稳定版 | 前后端共享 AppSpec、API Body 和动态实体字段校验 |
| ORM | Prisma | v6 左右稳定版 | Schema 清晰、迁移可复现、SQLite 零外部服务 |
| 数据库 | SQLite | 部署路径挂 Volume | 持久化、备份简单，满足 Demo 并发量 |
| 测试 | Vitest + Supertest/Fastify inject + Playwright | 最新稳定版 | 单元、API、E2E 分层 |
| 部署 | Docker + Railway/Render/Fly Volume | 单容器 | 保证本地与线上环境一致，支持持久化文件 |
| Model Provider | Provider Registry + Ark/OpenAI-compatible Adapter + Deterministic Brain | Ark Agent Plan 预设默认，Key 可选 | 有 Key 时真实模型协商；无 Key/故障时离线规则 Agent 仍可完整演示和测试 |

> 实现时先以 `pnpm create vite` 和 `pnpm add fastify zod @prisma/client` 等官方当前稳定模板为准；若某个主版本存在插件兼容问题，优先降级到上一稳定主版本，不要在笔试中追逐最新大版本。

---

## 4. 推荐代码结构

```text
my-atoms-demo/
├── README.md
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── .nvmrc
├── .env.example
├── .gitignore
├── Dockerfile
├── .dockerignore
├── railway.json                 # 或 render.yaml / fly.toml，按实际平台选择
├── docs/
│   └── atoms-demo-design/       # 本设计文档
├── packages/
│   └── shared/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           ├── app-spec.ts      # AppSpec 类型 + Zod Schema
│           ├── api-types.ts     # DTO、Envelope、SSE 事件类型
│           ├── templates.ts     # 模板 ID 与模板元数据类型
│           ├── slug.ts          # Slug/ID 校验
│           └── validation.ts    # 跨字段语义校验
├── apps/
│   ├── server/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── prisma/
│   │   │   ├── schema.prisma
│   │   │   ├── migrations/
│   │   │   └── seed.ts
│   │   └── src/
│   │       ├── main.ts          # 启动 HTTP、健康检查、关闭钩子
│   │       ├── app.ts           # Fastify 实例、插件、路由、错误处理
│   │       ├── config.ts        # env 解析与启动校验
│   │       ├── db.ts            # PrismaClient 单例
│   │       ├── logger.ts
│   │       ├── errors.ts        # AppError / 错误码
│   │       ├── http/
│   │       │   ├── envelope.ts
│   │       │   ├── projects.routes.ts
│   │       │   ├── folders.routes.ts        # P1 Demo enhancement
│   │       │   ├── runs.routes.ts
│   │       │   ├── versions.routes.ts
│   │       │   ├── records.routes.ts
│   │       │   ├── publish.routes.ts
│   │       │   ├── discover.routes.ts
│   │       │   ├── templates.routes.ts
│   │       │   ├── automations.routes.ts
│   │       │   ├── settings.routes.ts
│   │       │   └── health.routes.ts
│   │       ├── modules/
│   │       │   ├── projects/project.service.ts
│   │       │   ├── folders/folder.service.ts # P1 Demo enhancement
│   │       │   ├── messages/message.service.ts
│   │       │   ├── versions/version.service.ts
│   │       │   ├── runs/
│   │       │   │   ├── run.service.ts
│   │       │   │   ├── plan.service.ts
│   │       │   │   ├── event.service.ts
│   │       │   │   ├── event-bus.ts
│   │       │   │   ├── queue.service.ts
│   │       │   │   └── orchestrator.ts
│   │       │   ├── agents/
│   │       │   │   ├── agent-runtime.ts
│   │       │   │   ├── agent-definitions.ts
│   │       │   │   ├── blackboard.ts
│   │       │   │   ├── negotiation.engine.ts
│   │       │   │   ├── tool-gateway.ts
│   │       │   │   ├── agent-message.service.ts
│   │       │   │   └── brains/
│   │       │   │       ├── model-agent-brain.ts
│   │       │   │       └── rule-agent-brain.ts
│   │       │   ├── providers/
│   │       │   │   ├── provider.port.ts
│   │       │   │   ├── provider.registry.ts
│   │       │   │   ├── ark-agent-plan.provider.ts
│   │       │   │   ├── openai-compatible.provider.ts
│   │       │   │   ├── deterministic.provider.ts
│   │       │   │   └── credential-vault.ts
│   │       │   ├── generator/
│   │       │   │   ├── generator.port.ts
│   │       │   │   ├── deterministic-generator.ts
│   │       │   │   ├── prompt-analyzer.ts
│   │       │   │   ├── initial-spec.builder.ts
│   │       │   │   ├── spec-patcher.ts
│   │       │   │   ├── version-diff.ts
│   │       │   │   ├── version-summary.service.ts
│   │       │   │   ├── artifact.builder.ts
│   │       │   │   ├── templates/
│   │       │   │   │   ├── crm.ts
│   │       │   │   │   ├── booking.ts
│   │       │   │   │   ├── cafe.ts
│   │       │   │   │   ├── task-board.ts
│   │       │   │   │   ├── feedback.ts
│   │       │   │   │   ├── portfolio.ts
│   │       │   │   │   └── generic-tool.ts
│   │       │   │   └── llm/
│   │       │   │       └── json-action.parser.ts
│   │       │   ├── records/record.service.ts
│   │       │   ├── publish/publish.service.ts
│   │       │   ├── discover/discover.service.ts
│   │       │   ├── automations/
│   │       │   │   ├── automation.service.ts
│   │       │   │   └── automation-simulator.ts
│   │       │   └── settings/settings.service.ts
│   │       └── tests/
│   │           ├── generator.test.ts
│   │           ├── spec-validation.test.ts
│   │           ├── records.api.test.ts
│   │           └── project-flow.api.test.ts
│   └── web/
│       ├── package.json
│       ├── tsconfig.json
│       ├── vite.config.ts
│       ├── index.html
│       ├── playwright.config.ts
│       ├── e2e/
│       │   ├── shell-and-galleries.spec.ts
│       │   ├── generate-crud-publish-remix.spec.ts
│       │   └── responsive-preview.spec.ts
│       └── src/
│           ├── main.tsx
│           ├── App.tsx
│           ├── router.tsx
│           ├── styles/
│           │   ├── index.css
│           │   ├── studio.css
│           │   └── runtime.css
│           ├── lib/
│           │   ├── api-client.ts
│           │   ├── query-client.ts
│           │   └── format.ts
│           ├── components/shell/
│           │   ├── AppShell.tsx
│           │   ├── SideNav.tsx
│           │   ├── MobileNavDrawer.tsx
│           │   └── DemoRoadmapPopover.tsx
│           ├── pages/
│           │   ├── DashboardPage.tsx
│           │   ├── MyProjectsPage.tsx
│           │   ├── DiscoverPage.tsx
│           │   ├── DiscoverDetailPage.tsx
│           │   ├── TemplatesPage.tsx
│           │   ├── TemplateDetailPage.tsx
│           │   ├── AutomationsPage.tsx
│           │   ├── SettingsPage.tsx
│           │   ├── StudioPage.tsx
│           │   ├── FullPreviewPage.tsx
│           │   ├── PublicAppPage.tsx
│           │   └── NotFoundPage.tsx
│           ├── dashboard/
│           │   ├── DashboardComposer.tsx
│           │   ├── BuildPlanModeSelect.tsx
│           │   ├── TeamModeSwitch.tsx
│           │   ├── PromptSuggestions.tsx
│           │   └── DashboardGalleryTabs.tsx
│           ├── projects/
│           │   ├── ProjectCard.tsx
│           │   ├── ProjectCardMenu.tsx
│           │   └── EmptyProjectsState.tsx
│           ├── gallery/
│           │   ├── GalleryGrid.tsx
│           │   ├── GalleryCard.tsx
│           │   ├── CategoryPills.tsx
│           │   └── TemplateSceneNav.tsx
│           ├── automations/
│           │   ├── AutomationList.tsx
│           │   ├── AutomationEditorDrawer.tsx
│           │   └── AutomationRunHistory.tsx
│           ├── settings/
│           │   ├── SettingsNav.tsx
│           │   └── sections/*.tsx
│           ├── studio/
│           │   ├── StudioTopBar.tsx
│           │   ├── ChatPanel.tsx
│           │   ├── MessageList.tsx
│           │   ├── AgentEventCard.tsx
│           │   ├── PlanApprovalCard.tsx
│           │   ├── QuestionCard.tsx
│           │   ├── VersionCard.tsx
│           │   ├── PreviewCanvas.tsx
│           │   ├── InspectorPanel.tsx
│           │   ├── BuildPlanPanel.tsx
│           │   ├── DataStudioPanel.tsx
│           │   ├── ThemeStudioPanel.tsx
│           │   ├── VersionsPanel.tsx
│           │   └── PublishPanel.tsx
│           └── runtime/
│               ├── AppRuntime.tsx
│               ├── RuntimeContext.tsx
│               ├── runtime-data-client.ts
│               ├── ThemeVariables.ts
│               ├── blocks/
│               │   ├── NavbarBlock.tsx
│               │   ├── HeroBlock.tsx
│               │   ├── FeaturesBlock.tsx
│               │   ├── StatsBlock.tsx
│               │   ├── EntityTableBlock.tsx
│               │   ├── RecordFormBlock.tsx
│               │   ├── CardsBlock.tsx
│               │   ├── ChartBlock.tsx
│               │   ├── FaqBlock.tsx
│               │   ├── CtaBlock.tsx
│               │   └── FooterBlock.tsx
│               ├── fields/
│               │   ├── FieldRenderer.tsx
│               │   └── dynamic-record-schema.ts
│               └── components/
│                   ├── DataTable.tsx
│                   ├── RecordModal.tsx
│                   ├── AppNav.tsx
│                   ├── Chart.tsx
│                   └── StateView.tsx
```

文件数量较多，但每个文件应保持高内聚；单个文件建议 200–400 行，超过 800 行必须拆分。

---

## 5. 关键运行时时序

### 5.1 创建并生成项目

```mermaid
sequenceDiagram
  participant U as Browser
  participant API as Fastify
  participant PS as ProjectService
  participant RS as RunService/Orchestrator
  participant G as Generator
  participant DB as SQLite
  participant Bus as EventBus/SSE

  U->>API: POST /api/projects {prompt,templateId,inputMode,teamMode}
  API->>PS: createProjectWithMessage()
  PS->>DB: Project + UserMessage + AgentRun(queued)
  API-->>U: 201 {project,run:{id,status,eventsUrl}}
  U->>API: GET /api/runs/:runId/events
  RS->>DB: Run running + AgentEvent(run.started)
  RS->>Bus: event
  Bus-->>U: SSE run.started
  RS->>G: analyze + buildInitialSpec()
  G-->>RS: AppSpec
  RS->>DB: Zod/semantic validate + AppVersion v1
  RS->>DB: Project.workingSpec/currentVersionId
  RS->>Bus: version.created + run.completed
  Bus-->>U: SSE version.created
  U->>API: GET /api/projects/:projectId/working-spec
  API-->>U: AppSpec
  U->>API: GET /api/projects/:projectId/data/:entityName
  API-->>U: records
```

P1 完整 Plan 审批：当 `inputMode=plan` 时，Orchestrator 先顺序写入 `plan.draft` 与 `plan.ready`，在 `plan.ready`（`requiresApproval=true`）后把 Run 置为 `awaiting_approval` 并暂停；前端调用 `POST /api/runs/:runId/approve-plan` 后继续上图的生成阶段。P0 简化行为是：即使收到 `inputMode=plan`，也写入 `plan.draft`/`plan.ready` 信息卡后自动继续，不把评审主路径阻塞在人工审批上；默认 `inputMode=build` 同样不阻塞，只展示 Plan 摘要卡。

### 5.2 对话修改

1. 前端在 Run 进行中禁用主发送按钮，或把消息放入本地队列（P1）。
2. `POST /api/projects/:projectId/messages` 创建用户消息和新 Run。
3. Orchestrator 读取当前 `workingSpecJson`。
4. `SpecPatcher` 根据明确意图返回新 Spec；若配置 LLM，则先尝试 LLM，失败回退确定性规则。
5. 服务端重新校验完整 Spec。
6. `VersionService` 创建不可变版本，更新 Project 工作稿和当前版本。
7. SSE 推送 `version.created`，前端使 Spec、Version、Messages 查询失效并刷新预览。

### 5.3 发布与公开访问

```mermaid
sequenceDiagram
  participant U as Builder
  participant API as Server
  participant DB as DB
  participant V as Visitor

  U->>API: GET /api/projects/:projectId/publish/check
  API->>DB: 读取 workingSpec/版本/Slug
  API-->>U: checks + warnings
  U->>API: POST /api/projects/:projectId/publish {slug,versionId}
  API->>DB: Upsert PublishedSite(live, publishedVersionId)
  API-->>U: publicUrl=/p/:slug
  V->>API: GET /api/public/sites/:slug
  API->>DB: PublishedSite + 不可变 AppVersion.spec
  API-->>V: site + published AppSpec
  V->>API: GET /api/public/sites/:slug/data/:entity
  API-->>V: records
  V->>API: POST /api/public/sites/:slug/data/:entity
  API->>DB: 校验字段并写入
  API-->>V: created record
```

---

## 6. 后端模块职责

### 6.1 `routes` 层

只做：

- 解析 URL/Query/Body。
- 调用 Zod Schema 或 Service。
- 设置状态码和响应 Envelope。
- 处理 SSE 连接生命周期。

不写数据库查询和复杂业务规则。

### 6.2 `modules/projects` 与 `modules/folders`

- Project 模块负责创建项目、分页列表、查询项目、更新名称/Star/模式元数据、读取/更新 WorkingSpec；Folder 关联字段和 Folder 模块属于 P1 Demo enhancement。
- P0 列表查询支持 `workspaceId/filter/starred/page/pageSize`；P1 扩展 `folderId/q/sort/order`，其中 `folderId=uncategorized` 映射为 `folderId IS NULL`。
- P1 Folder 模块负责 Workspace 内分组 CRUD、排序和“只删除 Folder、不删除 Project”的解除关联语义。
- 保证 Project/Folder 属于同一 `workspaceId`，否则抛出 `NOT_FOUND` 或 `VALIDATION_ERROR`。
- Project Service 不直接解析 Prompt。

### 6.3 `modules/runs`

- `RunService`：创建 Run、状态迁移、取消标记、Plan/Question 审批状态、Provider/Token 元数据、查询 Run。
- `PlanService`/`InteractionService`：保存 Plan Draft 与 Question/Interaction，处理 approve/decline/answers，并把等待中的 Run 恢复为可调度状态。
- `QueueService`：持久化 PromptQueueItem，处理入队、排序、编辑、删除、Pause/Resume 和当前 Run 完成后的 drain。
- `EventService`：顺序写入事件、查询回放。
- `EventBus`：单进程发布订阅，用于 SSE 即时推送。
- `Orchestrator`/`NegotiationEngine`：驱动 Agent Turn、提案/批评/返修/共识、Tool Gateway、Provider 降级、版本和摘要落库，并捕获错误把 Run 标记为 failed。

状态迁移必须可控：

```text
queued → running → awaiting_approval → running → succeeded
                  ├────────────────────────────→ failed
                  └────────────────────────────→ stopped
running → stop requested → stopped（在步骤边界停止）
```

默认 Build 模式不进入长时间 Plan 审批。`inputMode=plan` 可先展示 Plan 事件卡并自动继续；显式审批编排开启后才在 Plan Ready 处暂停。Question Card 不同于 Plan 审批：当需求分支会显著改变结果（如只改文案 vs 完整 Rebrand）或用户进入 Guided 场景时，P0 可持久化并暂停等待答案；普通主路径必须提供推荐默认项或可跳过，确保评审不会被卡住。

### 6.4 `modules/agents`、`modules/providers` 与 `modules/generator`

- `agents/` 定义角色、Blackboard、结构化 Action、Tool Gateway 和协商状态机；Agent 不直接写数据库，而是通过受控工具与 Service 提交变更。
- `providers/` 提供统一 `ModelProvider`、Provider Registry、Ark Agent Plan 预设、通用 OpenAI-compatible Adapter、Deterministic Provider 和 Run 级内存 Credential Vault。
- `PromptAnalyzer`：从中英文 Prompt 中识别语言、业务类型、实体、主题色、风格、名称和是否存在需要提问的分支。
- `initial-spec.builder.ts`：选择模板并填充内容。
- `spec-patcher.ts`：基于当前 Spec 做不可变更新，也接受 Agent 生成的合法 Patch。
- `version-diff.ts` 与 `version-summary.service.ts`：生成结构化 Diff、确定性描述/亮点，并可选调用模型生成 AI 摘要。
- `artifact.builder.ts`：生成 AppSpec、SQL、API Contract、派生 `site.ts` 风格内容文件、Manifest、README 和 ZIP。
- `DeterministicGenerator`/`RuleAgentBrain`：实现离线生成与协商协议，无网络依赖。
- `ModelAgentBrain`/`OpenAICompatibleProvider`：要求模型返回受约束 JSON Action，并在服务端重新校验。

### 6.5 `modules/records`

- 根据 Project 的 WorkingSpec 或 Published Version 的 Spec 找到实体。
- 按 `EntityField` 白名单过滤输入。
- 校验 required、类型、枚举、长度、范围。
- 分页、搜索、排序。
- 所有数据库访问通过 Prisma 参数化接口完成，不拼接 SQL。

### 6.6 `modules/publish`

- Slug 唯一性和格式校验。
- 发布前检查：Spec 合法、首页存在、默认页存在、实体引用完整、标题/描述存在、疑似密钥扫描。
- Upsert `PublishedSite`。
- 维护 `live/paused/unpublished`、`visibility`、`showInDiscover`、访问数和 Remix 数。
- Remix 时复制 Spec、版本和可选记录，记录来源关系。

### 6.7 `modules/discover` 与 `modules/templates`

- Discover Service 只返回已发布、状态可访问且 `showInDiscover=true` 的公开卡片，支持分类、搜索、排序和分页。
- P1 名片详情复用 `GET /api/public/sites/:slug` 的公开投影（或在 `DiscoverService` 上增加同 DTO 的 `GET /api/discover/:slug`，但不能维护第二套字段口径）；返回公开名片元数据、当前发布版本摘要和访问计数，不能暴露未发布 Project、私有 WorkingSpec 或管理字段。
- Template 模块维护内置模板目录、示例 Prompt、分类和 `templateId`；模板详情可返回页面/实体/区块摘要，但不要求服务端模板表。

### 6.8 `modules/automations`

- 管理 Workspace 级 Automation 与 AutomationRun 的本地 CRUD、筛选、搜索和 Run 历史。
- `AutomationSimulator` 根据模板和配置生成确定性 Brief；不默认启动真实 cron、外部抓取、邮件或 Webhook。
- 如果未来接入调度器，应通过 `AutomationRunnerPort` 隔离，保持 API 和前端状态机不变。

### 6.9 `modules/settings`

- 保存 Demo 本地 Profile、Workspace General、Preferences 等低风险设置；P0 也可只用 `localStorage`，若需要刷新/多端一致再落 SQLite。
- Provider 设置分为“服务端环境变量默认值（只读状态 + 掩码）”和“浏览器 Run 级 BYOK（localStorage/请求体，不落明文）”；P1 可增加 `ProviderConfig` 加密表和 `ADMIN_TOKEN` 保护的管理 API。
- Build Credits、Cloud Balance、Billing、Disk、Connectors 等只读 Mock 数据由服务端或前端 fixture 明确标记为 Demo data；Credits 条替换为真实 Token/Rate Limit/离线模式状态，不接入真实支付/OAuth。

---

## 7. 前端架构

### 7.1 路由分层

| 路由 | 用途 | 数据来源 |
|---|---|---|
| `/` | 重定向到 `/dashboard` | 路由配置 |
| `/dashboard` | Atoms-like App Shell、中央 Composer、Build/Plan 与 Team 模式、底部 Discover/Projects/Templates Tabs | Templates API、Discover API、Projects API、localStorage 草稿 |
| `/my-projects` | All/Starred 项目卡片、卡片菜单、Show More；搜索/Folder 为增强项 | `GET /api/projects`、Folders API |
| `/appworld` | 历史 IA 兼容重定向到 `/discover`、`/templates` 或 `/my-projects` | 前端路由 |
| `/discover` | Resources Shell 下的公开作品画廊、分类/搜索/排序 | `GET /api/discover` |
| `/discover/:category/:appSlug` | 公开作品名片详情（P1） | `GET /api/public/sites/:slug`（或同投影的可选 `GET /api/discover/:slug`） |
| `/templates` | 模板画廊和分类导航 | Templates API/静态 Catalog |
| `/templates/:category/:templateId` | 模板详情与“填入 Composer”（P1） | Template Catalog |
| `/automations` | Automation 列表、推荐模板、编辑器、模拟 Run 历史 | Automations API |
| `/settings/account` | 设置 Shell，`?settings=<section>` 控制面板 | Settings API/localStorage + Mock 用量 |
| `/settings/workspace` | Workspace scope 的同构设置入口（可重用到同一 Shell） | Settings API/localStorage |
| `/projects/:projectId` | Studio/Dev Mode 工作台（canonical；等价真实 Atoms `/chat/:chatId`），支持 `?panel=preview|code|data|versions|publish&drawer=history` | Project、WorkingSpec、Messages、Runs、Negotiation、Queue、Versions、Files、Records |
| `/chat/:projectId` | Atoms 风格兼容别名：重定向/渲染同一 Studio，`block=Editor|Preview|History|Data` 映射到 canonical query | 同上 |
| `/preview/:projectId` | 无工作台外壳的工作稿完整预览 | WorkingSpec + Project Data API |
| `/p/:slug` | 公开已发布应用 | Public Site API + Public Data API |
| `/p/:slug?remix=1` | 公开页 Remix 确认/触发 | Remix API |
| `*` | 友好 404 | 本地 |

所有登录后产品页统一包裹 `AppShell`；`/preview/:projectId` 与 `/p/:slug` 不显示工作台侧栏，保证生成应用本身的视觉完整度。

### 7.2 状态管理原则

- **服务端状态**交给 TanStack Query：项目、消息、版本、记录、发布信息。
- **本地 UI 状态**用 React `useState/useReducer`：当前 Tab、设备宽度、预览页、折叠面板、未保存主题草稿。
- **Spec 编辑**遵循不可变更新：所有 Patch 返回新 Spec，不直接修改 React State 或缓存对象。
- SSE 只负责通知和追加事件；关键结果仍通过 Query 失效后重新拉取，避免事件丢消息导致界面不一致。
- Query Key 规范化：

```ts
export const queryKeys = {
  templates: ['templates'] as const,
  projects: (filters: unknown) => ['projects', filters] as const,
  folders: (workspaceId: string) => ['folders', workspaceId] as const,
  discover: (filters: unknown) => ['discover', filters] as const,
  automations: (filters: unknown) => ['automations', filters] as const,
  automationRuns: (id: string) => ['automations', id, 'runs'] as const,
  settings: (scope: string) => ['settings', scope] as const,
  project: (id: string) => ['project', id] as const,
  spec: (id: string) => ['project', id, 'spec'] as const,
  messages: (id: string) => ['project', id, 'messages'] as const,
  versions: (id: string) => ['project', id, 'versions'] as const,
  records: (id: string, entity: string) =>
    ['project', id, 'records', entity] as const,
  publicSite: (slug: string) => ['public-site', slug] as const,
  publicRecords: (slug: string, entity: string) =>
    ['public-site', slug, 'records', entity] as const,
};
```

### 7.3 Runtime 与 Studio 解耦

`AppRuntime` 只依赖两个端口：

```ts
interface RuntimeDataClient {
  list(entity: string, query?: RecordQuery): Promise<RecordListResponse>;
  create(entity: string, input: RecordInput): Promise<EntityRecordDTO>;
  update(entity: string, id: string, input: Partial<RecordInput>): Promise<EntityRecordDTO>;
  remove(entity: string, id: string): Promise<{ id: string; deleted: true }>;
}

interface RuntimeNavigation {
  navigate(pageId: string): void;
}
```

Studio 预览传入 Project Data Client；Public 页面传入 Public Slug Data Client。区块组件不知道自己运行在编辑器还是公开站，从而保证 Preview 与 Live 渲染一致。

---

## 8. 安全与输入校验

### 8.1 AI 产物安全

- LLM 和确定性生成器都不能直接写文件、执行 Shell、执行 SQL 或返回可执行脚本。
- 唯一产物是 `AppSpec` JSON；经 Zod Strict Schema 和跨字段语义校验后才能落库。
- React 默认转义文本；禁止 `dangerouslySetInnerHTML`，如必须渲染富文本，后续应引入白名单 Sanitizer。
- 所有图片/链接 URL 只允许 `http:`、`https:`、`mailto:`、`tel:` 或站内 Hash 路由；拒绝 `javascript:`、`data:text/html`。
- 动态样式只接受颜色、枚举、数字范围等 Token，不接受任意 CSS 选择器或样式表文本。

### 8.2 API 安全

- 所有 Body 在边界用 Zod 校验；Query 参数显式转换和限制最大值。
- Fastify 设置 `bodyLimit`（建议 1 MB，记录批量导入另走受控接口）。
- 使用 `@fastify/helmet` 设置安全响应头；生产同源托管时 CSP 先以不阻断 Vite 产物为前提配置。
- 使用 `@fastify/rate-limit` 限制 `/api/projects`、Messages、Public Writes 和 Remix，例如单 IP 每分钟 20–60 次，按部署平台调整。
- 统一错误响应不泄露堆栈、SQL、环境变量或绝对路径；服务端日志保留详细上下文。
- 公开 Data API 只能访问已发布 Slug 对应 Spec 中声明的实体；不能通过任意 `entityName` 读取其他集合。
- 不把复制来的浏览器 Cookie、飞书凭证、个人 Token 放进仓库、Docker 镜像或前端 Bundle。

### 8.3 无认证 Demo 的风险控制

题目要求无需注册，因此首版不做 Auth，但应：

- Project ID 使用 21+ 字符随机 ID，Slug 不可遍历猜测。
- `GET /api/projects` 必须限定单个 Demo Workspace 分区（默认 `local`；也可由浏览器生成并保存 `workspaceId` 后通过 query/`x-workspace-id` 传递），只支持分页和过滤；不提供跨 Workspace 列出全部项目的管理接口。匿名分区不是安全边界，README 需说明公共 Demo 可能共享默认 `local` 数据、不要存储敏感数据。
- 不提供公开删除任意项目、导出全部数据或执行管理操作的接口；项目写接口依赖不可枚举 Project ID，公开侧只暴露 `/p/:slug` 所需能力。
- Publish 前做疑似密钥扫描，如 `sk-`、`-----BEGIN ... PRIVATE KEY-----`、`password=`、`token=`。
- README 明确这是无认证 Demo，不应存储真实个人/商业敏感数据。
- 若部署平台支持，可加平台级访问密码做评审保护？这会影响“在线可测试链接”和无痕访问，默认不加；如加，必须在提交说明中提供密码。

---

## 9. 配置与环境变量

### 9.1 `.env.example`

```env
# Server
NODE_ENV=development
HOST=0.0.0.0
PORT=8787
DATABASE_URL=file:./atomkit.db

# Production static web build
WEB_DIST_DIR=../../apps/web/dist
PUBLIC_BASE_URL=http://localhost:5173

# Provider / multi-agent runtime
# auto: real model when key exists, otherwise offline rule agents; real | deterministic
MULTI_AGENT_MODE=auto
MODEL_PROVIDER=ark-agent-plan
ARK_BASE_URL=https://ark.cn-beijing.volces.com/api/plan/v3
ARK_API_KEY=
ARK_MODEL=ark-code-latest

# Generic OpenAI-compatible fallback/override; old LLM_* vars remain compatible
OPENAI_BASE_URL=
OPENAI_API_KEY=
OPENAI_MODEL=
GENERATOR_MODE=

# Agent budgets / browser BYOK / public demo guardrails
AGENT_MAX_TURNS=16
AGENT_MAX_REVISION_ROUNDS=3
MODEL_TIMEOUT_MS=30000
PROVIDER_MAX_CONCURRENCY=2
PROVIDER_ALLOW_BROWSER_KEY=true
PROVIDER_ALLOW_CUSTOM_BASE_URL=false
PROVIDER_ALLOW_LOOPBACK_BASE_URL=false
PROVIDER_CREDENTIAL_TTL_MS=1800000
AI_VERSION_SUMMARY=true

# Optional admin-managed encrypted ProviderConfig
PROVIDER_CONFIG_ENCRYPTION_KEY=
ADMIN_TOKEN=

# Optional security / ops
CORS_ORIGIN=http://localhost:5173
RATE_LIMIT_MAX=120
LOG_LEVEL=info

# Optional hosted error tracking; leave empty if unused
SENTRY_DSN=
```

### 9.2 配置校验

`config.ts` 启动时校验：

- `PORT` 为 1–65535。
- `DATABASE_URL` 非空，生产环境必须指向持久化路径。
- `MULTI_AGENT_MODE` 必须是 `auto|real|deterministic`；旧 `GENERATOR_MODE` 若存在则映射到兼容模式。
- `MODEL_PROVIDER` 必须是内置 Provider 预设或已配置的管理端 Provider；`ARK_BASE_URL` 默认指向 `https://ark.cn-beijing.volces.com/api/plan/v3`，`ARK_MODEL` 默认 `ark-code-latest`，但二者允许被环境变量覆盖。
- `MULTI_AGENT_MODE=real` 时必须能解析到非空 API Key 和 Model；`auto` 模式缺少 Key 时允许启动，但 Provider Status/Health 必须显示 offline/deterministic，并打印脱敏 Warning；`deterministic` 不要求 Key。
- 自定义 Base URL 默认只允许内置 HTTPS 预设；`PROVIDER_ALLOW_CUSTOM_BASE_URL=false` 时拒绝其他公网 Host，`PROVIDER_ALLOW_LOOPBACK_BASE_URL` 在生产默认关闭并单独控制本地 Loopback Mock；Base URL 不得包含 userinfo、query 或 fragment，Queue 入队边界即执行校验。更完整的私网/链路本地/DNS 重绑定校验属于生产化待补项，高安全部署应叠加出口代理或网络策略。
- `PUBLIC_BASE_URL` 必须是合法 URL，用于拼接公开链接和 SSE/健康检查。

---

## 10. 日志、错误处理与可观测性

### 10.1 统一错误类型

```ts
type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RUN_BUSY'
  | 'RUN_NOT_RUNNING'
  | 'SPEC_INVALID'
  | 'ENTITY_NOT_DECLARED'
  | 'FIELD_NOT_ALLOWED'
  | 'SLUG_UNAVAILABLE'
  | 'RATE_LIMITED'
  | 'INTERRUPTED_BY_RESTART'
  | 'INTERNAL_ERROR';
```

- `AppError` 携带 `statusCode`、`code`、`message`、`details`、可重试标记。
- Fastify `setErrorHandler` 将 ZodError 转成 `VALIDATION_ERROR` 和字段路径。
- 未知错误返回 500 + `requestId`；服务端记录经密钥脱敏的 message/stack，不把原始 error 对象或未脱敏 `details` 直接写入日志。

### 10.2 日志事件

关键结构化日志：

- `project.created`
- `run.started/completed/failed/stopped`
- `version.created/restored`
- `record.created/updated/deleted`
- `site.published/updated/unpublished`
- `site.remixed`

日志包含 `requestId/projectId/runId/versionId/slug`，但不记录请求体中的敏感字段值；Fastify 请求日志和 404 URL 会先脱敏敏感 query，错误 message、stack 与嵌套 `details` 也经过统一 redactor 处理。

### 10.3 健康检查

`GET /api/health`：

```json
{
  "ok": true,
  "service": "atomkit-server",
  "time": "2026-12-25T00:00:00.000Z",
  "checks": { "database": "ok", "provider": "ok | degraded | offline" },
  "provider": {
    "id": "ark-agent-plan",
    "mode": "multi-agent-auto | multi-agent-real | multi-agent-local",
    "model": "ark-code-latest",
    "keyConfigured": true
  },
  "version": "1.2.0"
}
```

数据库检查执行轻量 `SELECT 1`；失败时返回 503，供部署平台重启或告警。

---

## 11. 部署拓扑

### 11.1 推荐：单 Docker 容器 + 持久化 Volume

```text
Internet
   │
   ▼
Railway/Render/Fly HTTPS Proxy
   │
   ▼
Fastify Container :${PORT}
   ├── /api/*       REST/SSE
   ├── /assets/*    Vite static assets
   └── /*           index.html SPA fallback
                    │
                    └── /data/atomkit.db (Persistent Volume)
```

部署要点：

- 容器必须绑定 `0.0.0.0` 和平台注入的 `PORT`。
- 生产 `DATABASE_URL=file:/data/atomkit.db`，Volume 挂载到 `/data`。
- 发布前执行 `prisma migrate deploy`，然后启动服务。
- 静态资源由 Fastify `@fastify/static` 从 `WEB_DIST_DIR` 读取。
- 非 `/api` 的 GET 请求且文件不存在时返回 `index.html`，支持 `/projects/:projectId`、`/p/:slug` 直接刷新。
- SSE 响应设置 `X-Accel-Buffering: no`，并每 15 秒发送心跳注释，降低代理缓冲/空闲断连影响。

### 11.2 平台选择

| 平台 | 优点 | 注意事项 |
|---|---|---|
| Railway | 部署简单、支持 Volume、Docker/Nixpacks | 确认 Volume 挂载路径和环境变量；免费额度/休眠策略以平台当前规则为准 |
| Render | Docker Web Service + Disk 清晰 | 免费实例可能休眠；Disk 需付费实例；部署时间留足 |
| Fly.io | Volume、长连接和单实例控制强 | `fly.toml`、region、volume 创建步骤稍多 |
| Vercel/Netlify | 前端部署方便 | 不适合作为 SQLite 持久化和长 SSE 的主后端；首版不推荐拆分 |

### 11.3 备份与重启恢复

- 平台 Volume 定期快照（若支持）。
- 管理脚本可在维护窗口复制 SQLite 文件：`sqlite3 /data/atomkit.db ".backup '/data/backups/atomkit-YYYYMMDD.db'"`。
- 服务启动时把遗留 `queued/running` 的 Run 标记为 `failed`，错误码 `INTERRUPTED_BY_RESTART`；已持久化的消息、事件和版本不丢失。
- Seed 只在数据库为空时写入模板示例和 Discover 应用，不能每次启动重复插入。

---

## 12. 可扩展性设计

当前单体边界内保留未来拆分点：

1. **Generator Port**：可替换为 LLM、多模型 Race、远程 Agent 服务。
2. **Runtime Block Registry**：新增区块只需注册 Schema、默认 Props 和 React 组件。
3. **Field Registry**：新增 `select/date/relation/upload` 等字段类型时集中扩展校验和控件。
4. **Record Service**：未来可从 JSON 集合迁移到真实动态表或 PostgreSQL JSONB。
5. **Run/Event 表**：未来可替换为 Redis/BullMQ 或独立 Worker，SSE 事件协议不变。
6. **PublishedSite**：未来可扩展域名、SSL、CDN、SEO、Analytics 和访问权限。
7. **AppSpec 版本号 `schemaVersion`**：不兼容变更提供 migration 函数，将旧 Spec 升级到新版本。
