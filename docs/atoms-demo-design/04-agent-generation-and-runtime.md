# 04 · Agent 生成管线与应用运行时

## 1. 核心策略：受控生成，而不是让模型裸写不可控应用

Demo 中的 “Agent 驱动代码生成” 分为两层：

1. **智能规划与声明式代码生成**：Agent 分析需求，生成 `AppSpec`、数据库结构、API 契约和版本摘要。
2. **通用运行时执行**：固定的 `AppRuntime` 根据 `AppSpec` 渲染真实页面、表单、表格、图表和数据操作。

```mermaid
flowchart LR
  Prompt[用户自然语言] --> Analyzer[Prompt Analyzer]
  Analyzer --> Plan[Build Plan / Agent Events]
  Plan --> Builder[Initial Spec Builder / Spec Patcher]
  Builder --> Validator[Zod + Semantic Validator]
  Validator -->|valid| Version[Immutable AppVersion + Artifacts]
  Validator -->|invalid| Repair[一次修复/确定性兜底]
  Repair --> Validator
  Version --> Working[Project WorkingSpec]
  Working --> Runtime[AppRuntime]
  Runtime --> Records[(Record API / SQLite)]
```

这比“让 LLM 直接生成任意 HTML/React 并执行”更适合 6–8 小时交付：

- 每个模板和区块都由同一套 Runtime 支撑，生成结果默认具备交互。
- 数据 CRUD、校验、分页、错误态由统一代码保证。
- 模型输出被限制在 JSON Schema 内，不能注入脚本、SQL 或危险文件。
- 无 LLM API Key、模型超时或返回坏 JSON 时，确定性生成器仍可完成评审主流程。

同时，系统会从 `AppSpec` 派生并保存**可读代码工件**（如 `app.spec.json`、`database-schema.sql`、`api-contract.json`），在 Code/Files 面板展示，避免“只出现一个界面、看不到生成了什么”。

### 1.1 实时通道与真实 Atoms 的证据边界

本 Demo 设计的 **SSE + 持久化 `AgentEvent` + 内存 EventBus** 是自研简化方案，优势是单 Fastify 服务即可运行、断线可按 Run 回放、E2E 易测试。它不是对真实 Atoms 传输实现的断言。

公开 Bundle 的深度扫描显示，真实 Atoms Chat/Studio 主实时通道更接近 **socket.io**：客户端连接 `/socket.io`（`transports:['websocket']`），进入 Studio 后 `join_chat`，重连重新加入房间，并处理 `msg:create`、`msg:update`、`version:create`、`version:complete`、`build:update`、`build:complete`、`build:error`、`chat:update`、`chat:deploy`、`prompt_queue:update`、`plan:update` 等事件。已分析版本中的 `/api/v1/events` 是 `navigator.sendBeacon` 遥测端点，不是 Chat SSE。

因此文档中所有 SSE 事件名都是 my-atoms 的自有契约；README 应写“参考 Atoms 的事件驱动体验，Demo 使用 SSE 实现”，不要写“Atoms 官方使用 SSE”。

---

## 2. Agent 角色与产品化事件

v1.2 起，后端需要实现**受控领域内的真实多 Agent 协商 Runtime**，而不是只在前端播放固定角色文案：Mike、Emma、Bob、Alex 拥有独立角色提示、工具白名单和结构化 Action，围绕共享 Blackboard 产出 Proposal、Critique、Revision、Vote/Decision、Question、Tool Call 与版本候选；这些 AgentMessage/Proposal/Critique/Interaction 均真实落库，并通过 SSE 与 REST 恢复。完整数据模型、状态机、API、Provider 和测试契约以 [`08-v1.2-provider-multiagent-devmode.md`](./08-v1.2-provider-multiagent-devmode.md) 为准，本节保留与既有事件目录和生成管线的衔接。

无 `ARK_API_KEY`、`MULTI_AGENT_MODE=deterministic` 或模型故障时，系统降级为**离线规则 Agent**：规则 Agent 仍走同一套消息、提案、批评、修订、共识和工具校验协议，但不调用 LLM。UI、README 和飞书材料必须区分“真实模型驱动的多 Agent 协商”和“离线确定性协议演练”，不得把后者称为 LLM 自主协商；同时必须说明 Agent 只能操作受校验的 `AppSpec`/虚拟工件/项目数据工具，不是可执行任意 Shell、SQL 或代码的通用 Agent Harness。

| 角色 | 显示名 | 职责 | 典型事件 |
|---|---|---|---|
| `mike` | Mike · Team Leader | 接收需求、输出 Brief、协调步骤、总结结果 | `brief.created`、`run.completed` |
| `emma` | Emma · Product Manager | 识别用户目标、页面、实体、功能范围 | `plan.draft`、`plan.ready`、`scope.detected` |
| `bob` | Bob · Architect | 设计实体、字段、页面导航和数据流 | `schema.designed`、`architecture.created` |
| `alex` | Alex · Engineer | 生成/补丁 AppSpec、校验、生成工件、创建版本 | `tool.started/succeeded`、`version.created` |
| `system` | System | 停止、恢复、错误、重试等系统消息 | `run.stopped`、`run.failed` |

### 2.1 Run 状态机

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> running: Orchestrator 拾取并写 run.started
  running --> awaiting_approval: P1 Plan/Question 需要人工批准
  awaiting_approval --> running: Approve / 提交答案
  awaiting_approval --> running: Decline 后携带反馈重新规划
  running --> succeeded: 校验通过并创建 Version
  running --> failed: 生成、校验或写入失败
  running --> stopped: 在步骤边界响应 Stop
  failed --> queued: P1 Retry 重置同一 Run
```

> `stopped` 后用户补充需求属于新的对话轮次：`POST /api/projects/:projectId/messages` 创建新的 Message + Run，而不是把旧 `stopped` Run 直接复活；P1 Retry 仅用于显式重试失败 Run。

- Orchestrator 内部还可细分 `planning/generating/validating` 阶段，优先用现有 `AgentRun.currentStep` 或事件序列表达；若实现确需独立 `phase` 字段，必须同步更新 Prisma Schema 与 API 类型。落库主状态仍使用 `queued | running | awaiting_approval | succeeded | failed | stopped` 六态枚举，避免 API、Prisma 与前端状态出现两套主状态机。
- 每个状态迁移都写 `AgentEvent`，并通过 EventBus 推给 SSE。
- Stop 只在步骤边界检查 `cancelRequested`，不强行杀数据库事务；已经创建的版本保留。
- 服务重启时，遗留 `queued/running` Run 标记为 `failed`，`errorCode=INTERRUPTED_BY_RESTART`；若恢复 `awaiting_approval`，应保留 Plan/Question 上下文以便刷新后继续审批。

### 2.2 事件类型目录

| `type` | Agent | UI 表现 | Payload 关键字段 |
|---|---|---|---|
| `run.created` | system | Run 初始化 | `runId`, `inputMode`, `teamMode` |
| `run.started` | system | 顶部状态变为 Working | `startedAt` |
| `agent.message.created` | mike/emma/bob/alex | Agent 文本气泡 | `messageId`, `content` |
| `brief.created` | mike | Brief 卡片 | `goal`, `constraints[]`, `acceptanceCriteria[]` |
| `plan.draft` | mike/emma | Plan 草稿生成中 | `planId`, `draftRevision` |
| `plan.ready` | emma | Plan 卡 / Approve-Decline | `planId`, `draftRevision`, `steps[]`, `requiresApproval` |
| `question.requested` | emma/alex/mike | Question Card（产品歧义常由 Emma 提出，工程方案分支可由 Alex 提出） | `questionId`/`interactionId`, `questions[]`, `selection?`, `allowSkip?` |
| `question.submitted` | user/system | 答案摘要与继续执行 | `answers` |
| `plan.approved` | user/system | Plan 状态更新 | `planId`, `draftRevision` |
| `plan.declined` | user | 收集修改意见 | `planId`, `feedback` |
| `scope.detected` | emma | 标签组 | `appKind`, `templateId`, `inputMode`, `teamMode`, `language`, `features[]` |
| `schema.designed` | bob | 数据模型卡 | `entities[{name,label,fields[]}]`, `pages[]` |
| `architecture.created` | bob | 架构说明 | `dataMode`, `apiGroups[]`, `runtimeBlocks[]` |
| `activity.started` | alex | “Processed N steps” 活动卡 | `stepKey`, `title` |
| `activity.updated` | alex | 步骤进度 | `stepKey`, `status`, `detail?` |
| `activity.completed` | alex | 步骤完成 | `stepKey`, `durationMs` |
| `tool.started` | alex | 工具调用卡 Loading | `toolName`, `inputSummary` |
| `tool.succeeded` | alex | 工具调用成功 | `toolName`, `outputSummary`, `meta?` |
| `tool.failed` | alex | 工具调用失败 | `toolName`, `errorCode`, `message` |
| `spec.validated` | alex | 校验结果 | `entityCount`, `pageCount`, `blockCount`, `issues[]` |
| `records.seeded` | alex | 种子数据写入 | `countsByEntity` |
| `artifact.generated` | alex | 文件工件更新 | `files[{path,language,size}]` |
| `agent.turn.started` / `agent.turn.completed` | mike/emma/bob/alex | 当前角色思考/耗时与 Working Process | `agentRole`, `turnId`, `durationMs?`, `tokenUsage?` |
| `agent.proposal.created` | mike/emma/bob/alex | Proposal/Plan/架构/Spec Patch 卡 | `proposalId`, `round`, `kind`, `status` |
| `agent.critique.created` | emma/bob/validator/mike | 批评、批准、阻断或仲裁 | `critiqueId`, `proposalId`, `verdict`, `issues[]` |
| `negotiation.round.started/completed` | system | 协商轮次与返修状态 | `round`, `openBlockers`, `acceptedProposalId?` |
| `consensus.reached` | mike | 共识摘要与残留风险 | `proposalId`, `requiredRoles`, `residualRisks[]` |
| `interaction.requested` | emma/alex/mike | Questions / Plan Approval 卡；Alex 也可就工程分支提问 | `interactionId`, `kind`, `questions[]`, `status` |
| `queue.updated` | system | Queue Dock 数量、顺序、暂停状态 | `items[]`, `paused` |
| `version.summary.updated` | system/emma | History 卡片 AI 摘要异步刷新 | `versionId`, `summaryStatus`, `aiSummary?` |
| `provider.status` | system | 当前 Provider/Model/降级原因/Token 用量 | `providerId`, `model`, `source`, `fallbackReason?` |
| `version.created` | alex | Version Card | `versionId`, `versionNumber`, `label`, `description?`, `summary`, `changeSummary?` |
| `run.completed` | mike | 总结与建议下一步 | `versionId`, `nextPrompts[]`, `tokenUsage?` |
| `run.failed` | system | Issue Report Card | `errorCode`, `message`, `retryable`, `logs?` |
| `run.stopped` | system | Response stopped | `lastCompletedVersionId?` |

### 2.3 SSE 事件示例

```json
{
  "id": "evt_00018",
  "runId": "run_01J...",
  "sequence": 18,
  "type": "version.created",
  "agentRole": "alex",
  "title": "Version 1 已生成",
  "message": "客户跟进台包含 3 个页面、1 个实体和 12 个区块。",
  "payload": {
    "versionId": "ver_...",
    "versionNumber": 1,
    "label": "Version 1: 客户跟进台首版",
    "summary": "生成客户实体、跟进表格、新增表单和工作台概览。"
  },
  "createdAt": "2026-12-25T10:00:08.000Z"
}
```

前端收到 `version.created` 后不应只依赖事件 Payload 渲染完整 Spec，而应使以下 Query 失效并重新拉取：

- `['project', id, 'spec']`
- `['project', id, 'versions']`
- `['project', id, 'messages']`
- 每个实体的 Records Query

这样即使 SSE 丢事件或页面刷新，最终状态仍以数据库为准。

---

## 3. 首次生成管线

### 3.1 输入

```ts
type GenerateInitialInput = {
  projectId: string;
  runId: string;
  prompt: string;
  templateId?: string;
  appKind?: 'landing' | 'tool' | 'dashboard' | 'mixed';
  language?: 'zh-CN' | 'en-US';
  // 对应 API 的 inputMode=build|plan；内部编排可规范化为 requiresPlanApproval。
  inputMode?: 'build' | 'plan';
  // v1.2：true/默认使用多 Agent 协商 Runtime；false 可走单 Agent 快速路径（仍落事件）。
  teamMode?: boolean;
};
```

### 3.2 固定步骤

Orchestrator 按以下顺序执行，每一步都写事件：

1. **接收需求（Mike）**
   - 保存 Run `running` 和 `currentStep='analyze'`。
   - 发送 `run.started`、`agent.message.created`。
2. **需求分析（Emma）**
   - `PromptAnalyzer.analyze(prompt)` 得到语言、模板、应用类型、实体、主题、功能标签和应用名。
   - 若用户显式选择 `templateId`，以显式选择优先。
3. **Plan / Question / 协商事件**
   - Build 模式（`inputMode=build`）默认不做 Plan 审批阻塞，只把计划作为 `plan.ready` 信息卡写入事件流，保证评审快速看到结果。
   - 收到 `inputMode=plan` 时先写 `plan.draft`，再写 `plan.ready`；默认仍可自动继续，完整审批模式下 `requiresApproval=true` 才让 Run 进入 `awaiting_approval`。
   - 当需求包含明显分支（例如“只改文案 / 在副本中完整 Rebrand / 完全复制”）、选择 Guided 示例或确定性 Analyzer 置信度不足时，创建持久化 `AgentInteraction(kind=question)` 并写 `interaction.requested`；Run 进入 `awaiting_approval`，Question Card 提交答案后继续。普通 CRM/官网主路径应提供推荐默认项或跳过，不能被 Question 卡死。
   - Approve 调用 `POST /api/runs/:runId/approve-plan`；Decline 调用 `POST /api/runs/:runId/decline-plan` 并带原因；Question 答案调用 `POST /api/runs/:runId/answers` 或 Interaction respond 端点。
   - `teamMode=true`（v1.2 默认）进入多 Agent 协商 Runtime：Mike 发起 Mission/决策，Emma 提产品范围与问题，Bob 提架构批评，Alex 提 Spec Patch 并修复 Validator 问题；`teamMode=false` 可走单 Agent 快速路径以降低演示延迟，但仍写入统一事件。
4. **架构设计（Bob）**
   - 确定 Pages、Navigation、Entities、字段和 Block 列表。
   - 发送 `schema.designed` 和 `architecture.created`。
5. **协商与生成 AppSpec（多 Agent / Alex 落地）**
   - Provider Registry 根据 Run 级覆盖、服务端 `MODEL_PROVIDER/ARK_*` 配置选择 Ark Agent Plan、通用 OpenAI-compatible 或 Deterministic Provider。
   - 真实模式下各 Agent 使用独立 Prompt/工具白名单调用 ModelProvider；离线模式下规则 Agent 产出同一结构化 Action。Alex 的 Spec Patch 必须经过 Tool Gateway 与 Zod/语义校验。
   - Provider 失败、超时、返回坏 JSON 或校验失败时按预算重试/返修；Auto 模式可降级到离线规则 Agent，并在 `provider.status` 与 Run 字段中显示 `fallbackReason`，不能静默冒充真实模型。
6. **校验与修复**
   - `AppSpecSchema.parse()` 做结构校验。
   - `validateAppSpec()` 做引用、唯一性和安全校验。
   - 若失败，把 Zod Issues 交给 Generator 修复一次；仍失败则 Run failed，不创建无效 Version。
7. **种子数据同步**
   - `RecordService.seedFromSpec(projectId, spec)`：仅当某实体当前无记录时写入 `entity.seed`。
8. **生成代码工件**
   - `buildArtifacts(spec)` 生成 `app.spec.json`、`database-schema.sql`、`api-contract.json`、`manifest.json`、`README.md`。
9. **创建不可变版本与变更摘要**
   - `VersionService.createNextVersion({ projectId, spec, source:'initial', createdBy:'agent', artifacts, description, changeSummary })`。
   - 先计算父版本 Diff 和确定性描述/亮点，保证 History 立即可读；若 Provider 可用，再异步生成 `aiSummary` 并通过 `version.summary.updated` 推送。
   - 更新 Project `workingSpecJson`、`currentVersionId`、`status='ready'`。
10. **完成总结（Mike）**
    - 写总结消息和 `version.created`、`run.completed`。
    - 给出 3 个可点击的后续 Prompt，例如“把主题改成绿色”“增加优先级字段”“发布并生成公开链接”。

测试环境可设置 `AGENT_STEP_DELAY_MS=0`；开发/生产默认每个主要步骤延迟 180–420ms，让用户能看清 Agent 过程，但完整首版应控制在约 3–8 秒。

---

## 4. 确定性 Prompt Analyzer 与模板

### 4.1 分析结果结构

```ts
type PromptAnalysis = {
  language: 'zh-CN' | 'en-US';
  templateId: TemplateId;
  appKind: 'landing' | 'tool' | 'dashboard' | 'mixed';
  appName?: string;
  goal: string;
  entities: EntityHint[];
  themeHints: ThemeHint;
  features: string[];
  confidence: number;
  matchedKeywords: string[];
};

type EntityHint = {
  name: string;
  label: string;
  fields: Array<{ name: string; type: EntityField['type']; required?: boolean; options?: string[] }>;
};

type ThemeHint = {
  primary?: string;
  mode?: 'light' | 'dark';
  radius?: Theme['radius'];
  fontPreset?: Theme['fontPreset'];
  styleKeywords: string[];
};
```

### 4.2 内置模板

| Template ID | 适用 Prompt | 页面与实体 | 演示重点 |
|---|---|---|---|
| `crm` | 客户、销售、线索、CRM、customer、lead、sales | Dashboard、Customer 表格、新增表单；`customer` 实体 | 数据 CRUD、状态筛选、统计 |
| `booking` | 预约、预订、booking、reservation、appointment | 服务介绍、预约表单、预约管理；`booking` 实体 | 日期/选择字段、表单、列表 |
| `cafe` | 咖啡、餐厅、餐牌、cafe、restaurant、menu | 品牌 Hero、菜单 Cards、预约表单、位置 FAQ；`booking` 实体 | 视觉完成度、落地页 + 数据 |
| `task-board` | 任务、看板、待办、项目管理、task、todo、kanban | 概览统计、任务表格/筛选、新增任务；`task` 实体 | 状态/优先级、效率工具 |
| `feedback` | 反馈、留言、评价、survey、feedback、testimonial | 公开反馈表单、反馈墙、统计；`feedback` 实体 | 公开 UGC 与 Cards |
| `portfolio` | 作品集、个人网站、portfolio、resume | Hero、项目 Cards、关于、联系表单；`message` 实体 | 个人品牌与表单持久化 |
| `generic-tool` | 无法归类的业务管理/登记/申请 | 首页说明、记录表格、新增表单；`submission` 实体 | 兜底可用 |

### 4.3 关键词规则示例

实现时用一张可测试的规则表，而不是把正则散落在 Orchestrator 中：

```ts
const TEMPLATE_RULES = [
  {
    templateId: 'crm',
    keywords: ['crm', '客户', '线索', '销售', '跟进', 'customer', 'lead', 'sales pipeline'],
    entities: ['customer'],
  },
  {
    templateId: 'booking',
    keywords: ['预约', '预订', '订座', '挂号', 'booking', 'reservation', 'appointment'],
    entities: ['booking'],
  },
  {
    templateId: 'task-board',
    keywords: ['任务', '看板', '待办', '项目管理', 'task', 'todo', 'kanban'],
    entities: ['task'],
  },
  {
    templateId: 'feedback',
    keywords: ['反馈', '留言', '评价', '问卷', 'feedback', 'review', 'testimonial'],
    entities: ['feedback'],
  },
  {
    templateId: 'cafe',
    keywords: ['咖啡', '咖啡馆', '餐厅', '菜单', 'cafe', 'coffee', 'restaurant', 'menu'],
    entities: ['booking'],
  },
] as const;
```

主题识别：

- Hex 颜色：`/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})/`。
- 颜色词映射：绿色/green→`#16a34a`，蓝/blue→`#2563eb`，紫/purple→`#7c3aed`，橙/orange→`#ea580c`，红/red→`#dc2626`，黑/black→`#111827`，青/teal→`#0d9488`。
- `dark/深色/暗色` → `mode=dark`。
- `圆润/圆角大/rounded` → `radius=xl`；`紧凑/sharp/直角` → `radius=none/sm`。
- `专业/商务/professional` → `fontPreset=inter`、蓝色/靛色；`友好/温暖/playful` → `rounded` 字体、暖色；`高端/编辑/serif` → `serif`。

应用名提取：

- 中文引号：`/[“"]([^”"]{2,40})[”"]/`。
- `叫\s*([A-Za-z0-9一-龥_-]{2,30})`。
- `(?:app|应用|系统|平台)\s*(?:叫|名为|名字是)?\s*([A-Za-z0-9一-龥_-]{2,30})`。
- 提取失败时使用模板默认名，如“客户跟进台”“轻量预约助手”。

---

## 5. 对话修改与 SpecPatcher

### 5.1 修改意图分类

```ts
type PatchIntent =
  | { kind: 'rename_app'; name: string }
  | { kind: 'theme_patch'; patch: ThemePatch }
  | { kind: 'hero_content'; title?: string; subtitle?: string; eyebrow?: string }
  | { kind: 'add_faq'; items: Array<{ question: string; answer: string }> }
  | { kind: 'add_features'; items: Array<{ title: string; description: string }> }
  | { kind: 'add_stats'; items: Array<{ label: string; value: string }> }
  | { kind: 'add_field'; entityName: string; field: EntityField }
  | { kind: 'enable_capability'; entityName: string; capability: keyof EntityCapabilities; value: boolean }
  | { kind: 'add_standard_page'; pageKind: 'faq' | 'about' | 'pricing' | 'feedback' | 'analytics' }
  | { kind: 'unknown' };
```

### 5.2 可稳定支持的中文/英文指令

- “把主题改成绿色 / Make the theme green / Use #0d9488 as primary color”
- “切换到深色模式 / Use dark mode”
- “圆角大一点 / Make corners rounder”
- “把主标题改成：每周五杯咖啡的灵感空间 / Change hero title to ...”
- “应用改名为 Nova CRM / Rename app to Nova CRM”
- “给客户增加电话字段，必填 / Add a required phone field to Customer”
- “给任务增加优先级字段，选项是低/中/高 / Add priority select to Task”
- “增加常见问题板块，包含……”
- “增加数据统计/图表/客户评价/价格方案”
- “开启搜索/新增/编辑/删除”
- “新增一个 FAQ/关于/反馈页面”

### 5.3 Patch 原则

- 所有更新函数返回新对象/新数组，禁止原地修改当前 Spec。
- 一次用户消息可产生多个 Intent，但每个 Intent 独立应用；某个 Intent 失败不影响其他有效修改。
- 应用后必须重新运行完整 `AppSpecSchema + validateAppSpec`。
- 成功后创建新版本；如果没有任何有效变更，不创建空版本，而是由 Agent 返回支持的指令示例。
- 对“删除全部数据”“清空数据库”“执行任意代码”等高风险指令，MVP 不通过聊天执行；返回明确限制说明。

示例：

```ts
function applyThemePatch(spec: AppSpec, patch: ThemePatch): AppSpec {
  return {
    ...spec,
    theme: {
      ...spec.theme,
      ...patch,
      colors: { ...spec.theme.colors, ...(patch.colors ?? {}) },
    },
  };
}

function addFieldToEntity(spec: AppSpec, entityName: string, field: EntityField): AppSpec {
  return {
    ...spec,
    entities: spec.entities.map((entity) =>
      entity.name !== entityName || entity.fields.some((item) => item.name === field.name)
        ? entity
        : { ...entity, fields: [...entity.fields, field] },
    ),
  };
}
```

---

## 6. Provider 与 Agent Brain

v1.2 的完整 Provider 配置、Ark 官方参数、BYOK、SSRF/Key 安全和成本护栏以 [`08` 第 2 节](./08-v1.2-provider-multiagent-devmode.md#2-provider-配置默认火山方舟-agent-plan) 为准。本节定义生成管线内部端口。

### 6.1 端口定义

```ts
export interface ModelProvider {
  readonly id: string;
  readonly kind: 'ark-agent-plan' | 'openai-compatible' | 'anthropic-compatible' | 'deterministic';
  chat(input: ModelChatInput): Promise<ModelChatResult>;
}

export interface AgentBrain {
  decideAction(input: AgentContext): Promise<AgentAction>;
}

export interface GeneratorPort {
  readonly mode: 'multi-agent-real' | 'multi-agent-local' | 'single-agent';
  generateInitial(input: GenerateInitialInput): Promise<GeneratorResult>;
  applyEdit(input: ApplyEditInput): Promise<GeneratorResult>;
}

export type GeneratorResult = {
  spec: AppSpec;
  assistantMessage: string;
  plan?: BuildPlan;
  summary: string;
  description?: string;
  changeSummary?: VersionChangeSummary;
  activities: Array<{ key: string; title: string; detail?: string }>;
  provider?: string;
  model?: string;
  orchestrationMode?: string;
  tokenUsage?: { promptTokens?: number; completionTokens?: number; totalTokens?: number };
  fallbackReason?: string;
};
```

### 6.2 默认 Ark 配置与降级

- 内置预设 `ark-agent-plan`：协议为 OpenAI Compatible，`ARK_BASE_URL=https://ark.cn-beijing.volces.com/api/plan/v3`，`ARK_MODEL=ark-code-latest`；`ARK_API_KEY` 必须是 Agent Plan 专属 Key，不能与火山方舟平台按量 API Key 混用。
- 通用 `OPENAI_BASE_URL/OPENAI_API_KEY/OPENAI_MODEL` 与旧 `LLM_*` 变量保留兼容；`MODEL_PROVIDER` 决定启用哪个预设。
- `MULTI_AGENT_MODE=auto`（默认）：有可用 Key 时由真实模型驱动 Agent Brain；无 Key、超时、401/429/5xx、坏 JSON 或超预算时，按策略重试/返修，仍失败则降级到 Deterministic Rule Brain，并写 `provider.status` 与 `fallbackReason`。
- `MULTI_AGENT_MODE=real`：要求真实 Provider；不可用时 Run 明确失败或返回配置错误，不伪装真实协商。
- `MULTI_AGENT_MODE=deterministic`：始终使用离线规则 Agent，适合 CI、无网络评审和稳定录屏。
- 旧 `GENERATOR_MODE=deterministic|llm-first|llm-only` 可作为兼容别名：`deterministic` 映射离线模式，`llm-first` 映射 Auto，`llm-only` 映射 Real。

### 6.3 LLM 使用边界

- API Key 只存在服务端环境变量、Run 级内存凭据 Vault 或加密管理端配置中，绝不进入前端 Bundle、AppSpec、AppVersion、AgentEvent、SSE、日志或公开 API。
- Agent 只能返回受 Zod 校验的 Action/Tool Call；服务端重新校验最终 `AppSpec`，不能信任模型 JSON。
- JSON 解析失败时尝试提取第一个 `{` 到最后一个 `}`；仍失败则要求该 Agent 修正一次，超过预算后仲裁、失败或降级。
- 超时建议 20–30 秒，单 Run 设置最大 Turns、Token 和总时长，避免评审长时间等待或公共 Key 被滥用。
- 不向模型提供数据库连接串、Cookie、Token、其他项目的私有数据或完整业务记录，除非未来实现显式授权的数据洞察功能。
- Token/耗时可记录到 `AgentRun`、`AgentMessage` 和脱敏日志，但 Demo 不做真实计费/Credits。

---

## 7. 生成代码工件与 Code 面板

`buildArtifacts(spec)` 建议输出：

```text
app.spec.json          完整 AppSpec，格式化 JSON
database-schema.sql    根据 entities/fields 推导的 SQLite 逻辑 DDL（展示用）
api-contract.json      实体 CRUD 端点、公开/项目 Data API
runtime-manifest.json  页面、区块、主题、能力清单
README.md              生成应用说明和初始账号/数据说明（无认证时明确风险）
```

示例 SQL 派生：

```sql
-- Generated logical schema for AppSpec v1.0
-- Runtime stores records as project-scoped JSON rows; this DDL is a readable artifact.
CREATE TABLE customer (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  company TEXT,
  email TEXT,
  status TEXT CHECK (status IN ('新线索', '跟进中', '已成交', '已流失')),
  dealValue REAL,
  nextFollowUp TEXT,
  note TEXT
);
```

Code 工作区功能（v1.2 提升为高保真 Dev Mode）：

- 左侧可搜索文件树，右侧多 Tab 只读代码查看器，支持文件图标、行号、语言高亮、空文件选择状态和当前文件复制。
- 工件树除 canonical `app.spec.json` 外，可派生 `generated/content.site.ts`、`theme.css`、`database-schema.sql`、`api-contract.json`、`manifest.json`、`README.md`、`seed.json`，用于贴近截图中的 `frontend/src/content/site.ts` 开发体验；这些文件由 Spec 生成，不声称是可独立构建的完整 Atoms 工程。
- 底部提供 `Export Project`：P0 导出 JSON 工件包，P1 使用 JSZip 导出 ZIP。
- P1 可允许编辑 `app.spec.json`/`content.json`，经 Zod + 语义校验后 Apply 并创建版本；`site.ts/App.tsx` 等派生代码保持只读，避免把 Demo 拖入任意代码执行、依赖安装和实时构建沙箱。
- 不做在线 TS/React 代码编译、终端、npm install、容器沙箱或真实文件系统；这些属于 P2。

---

## 8. AppRuntime 设计

### 8.1 组件接口

```tsx
export type RuntimeDataScope =
  | { kind: 'project'; projectId: string }
  | { kind: 'public'; slug: string };

export type AppRuntimeProps = {
  spec: AppSpec;
  dataScope: RuntimeDataScope;
  initialPageId?: string;
  onNavigate?: (pageId: string) => void;
};
```

Studio 中央画布和 `/preview/:projectId` 传 `project` scope；`/p/:slug` 传 `public` scope。区块代码不直接调用 `fetch`，而是通过 `RuntimeDataContext` 提供的 `RuntimeDataClient`，便于测试 Mock 和未来替换数据源。

### 8.2 渲染树

```text
AppRuntime
├── RuntimeErrorBoundary
├── RuntimeDataProvider
│   ├── ThemeVariables（CSS Variables + data-theme）
│   ├── AppShell
│   │   ├── AppNav（当前 Page 的 navbar block 或统一导航）
│   │   ├── main
│   │   │   └── PageRenderer
│   │   │       └── BlockRenderer → Block Registry
│   │   └── AppFooter
│   └── RecordModal / Toast / ConfirmDialog
```

每个 Page 的 `blocks` 中可能包含自己的 `navbar/footer`。首版可采用规则：

- 若 Page 第一个 Block 是 `navbar`，用它作为顶部导航；否则使用 `spec.navigation.items` 渲染统一 `AppNav`。
- 若最后一个 Block 是 `footer`，渲染它；否则渲染简单 Footer。
- 页面主内容按顺序渲染其余 Blocks。

### 8.3 Block Registry

```tsx
export const blockRegistry = {
  navbar: NavbarBlock,
  hero: HeroBlock,
  features: FeaturesBlock,
  stats: StatsBlock,
  entityTable: EntityTableBlock,
  recordForm: RecordFormBlock,
  cards: CardsBlock,
  chart: ChartBlock,
  faq: FaqBlock,
  cta: CtaBlock,
  footer: FooterBlock,
  richText: RichTextBlock,
} as const;
```

每个区块组件遵循：

- 从 `props` 读取静态内容。
- 需要数据时通过 `useRuntimeData()` 和 `useCollection(entityName, query)`。
- 不直接信任或渲染 HTML 字符串。
- 所有可点元素必须有真实行为：页面跳转、打开表单、提交、筛选、删除确认或外部安全链接。
- 不需要的按钮不要渲染，避免出现“死按钮”。

### 8.4 数据 Hooks

```ts
export function useCollection(entityName: string, query: RecordQuery) {
  const client = useRuntimeDataClient();
  return useQuery({
    queryKey: runtimeQueryKeys.records(client.scope, entityName, query),
    queryFn: () => client.list(entityName, query),
    placeholderData: keepPreviousData,
  });
}

export function useCreateRecord(entityName: string) {
  const queryClient = useQueryClient();
  const client = useRuntimeDataClient();
  return useMutation({
    mutationFn: (input: RecordInput) => client.create(entityName, input),
    onSuccess: () => invalidateEntity(queryClient, client.scope, entityName),
  });
}
```

更新和删除同理。Mutation 期间按钮 Loading，成功后 Toast 并关闭 Modal；失败显示服务端错误消息。

### 8.5 动态表单

- 由 `EntityField[]` 生成字段。
- `text/textarea/number/email/phone/url/date/select/boolean` 均要有对应控件。
- 必填、长度、邮箱、数字范围和 Select 枚举在浏览器和服务端各校验一次。
- 提交成功后：
  - 若 Block 配置 `redirectPageId`，跳转到该页。
  - 否则显示成功状态并重置表单。
- 编辑记录时使用同一表单 Modal，预填值并调用 PATCH。

### 8.6 表格、搜索与筛选

`EntityTableBlock` 功能：

- 列：优先使用 `props.columns`，否则使用 Entity 前 6 个字段。
- 顶部搜索框：调用 `q`。
- Select 字段可渲染筛选下拉，作为精确过滤参数。
- 分页：上一页/下一页 + 页码/总数。
- 行操作：查看、编辑、删除；删除前 Confirm。
- 新增按钮打开 `RecordModal`。
- 移动端：表格放入 `overflow-x-auto`，或在 `<640px` 切换为卡片列表；推荐卡片列表以减少横向滚动。

### 8.7 图表与统计

首版不引入重型图表库也可实现：

- `stats`：优先使用静态值；若值为 `{{entity.count}}` 或 `{{entity.count:field=value}}`，Runtime 从记录计算。
- `chart type=bar`：用 Flex 高度百分比渲染纯 CSS/SVG 柱图，展示按 `xField` 分组的 `count/sum/avg`。
- `chart type=donut`：用 SVG `stroke-dasharray` 或 conic-gradient 渲染占比。
- 数据为空时显示空态，不渲染除零或 NaN。

### 8.8 主题 Token

ThemeStudio 或生成器更新 `spec.theme` 后，Runtime 根节点设置 CSS 变量：

```ts
const themeStyle = {
  '--atom-primary': theme.colors.primary,
  '--atom-accent': theme.colors.accent ?? theme.colors.primary,
  '--atom-bg': theme.colors.background ?? (theme.mode === 'dark' ? '#0b1020' : '#ffffff'),
  '--atom-surface': theme.colors.surface ?? (theme.mode === 'dark' ? '#141a2e' : '#f8fafc'),
  '--atom-text': theme.colors.text ?? (theme.mode === 'dark' ? '#e5e7eb' : '#111827'),
  '--atom-radius-sm': radiusMap[theme.radius].sm,
  '--atom-radius-md': radiusMap[theme.radius].md,
  '--atom-radius-lg': radiusMap[theme.radius].lg,
  '--atom-font-sans': fontMap[theme.fontPreset],
  colorScheme: theme.mode,
} as React.CSSProperties;
```

所有 Runtime 样式使用 `.atom-runtime` 前缀或 CSS Module，避免污染 Studio。Studio 自身使用独立的布局类名和 Tailwind 作用域。

---

## 9. 预览、发布与一致性

### 9.1 三个渲染入口共用 Runtime

| 入口 | Spec 来源 | Data Scope | 用途 |
|---|---|---|---|
| Studio Canvas | React Query 的 Project WorkingSpec | project | 边聊边看、主题编辑 |
| `/preview/:projectId` | Project WorkingSpec | project | 无外壳全屏预览、新标签打开 |
| `/p/:slug` | PublishedSite 绑定的不可变 Version | public | 访客线上应用 |

这保证“编辑器里看到的交互”和“发布后访客看到的交互”来自同一渲染器；差异只在 Spec 版本和数据作用域。

### 9.2 刷新策略

- Chat Run 完成事件会触发 Spec Query 失效，Canvas 自动更新。
- Preview 工具栏的刷新按钮通过修改 `previewNonce` 重置内部页面状态并重新拉取数据。
- 设备切换只改变 Canvas 容器宽度：桌面 `100%`，平板 `820px`，手机 `390px`；生成应用自身必须响应式。
- 新标签打开 `/preview/:projectId`，避免工作台布局挤压。

### 9.3 Preview 与 Live 区别

- Project WorkingSpec 可以包含尚未发布修改。
- `/p/:slug` 只读取 `PublishedSite.publishedVersionId` 对应版本。
- 点击 Publish/Update 后，公开站才切换版本。
- Unpublish 后 `/p/:slug` 显示“应用已下线”页面，API 返回 404/403。

---

## 10. 容错与降级

### 10.1 生成阶段

- LLM 不可用：自动使用确定性模板，Run 仍成功，事件中说明使用离线生成器。
- Zod 校验失败：带 Issues 自动修复一次；仍失败则保存错误事件并提供 Retry。
- 种子数据失败：Run 可失败并提示；不应静默显示空表却声称成功。
- 事件流中断：前端 `EventSource.onerror` 后进入轮询模式，每 1.5s 拉 Run 和事件；Run 终态后停止。

### 10.2 渲染阶段

- 顶层 `ErrorBoundary` 防止整个 Studio 白屏，提供“重新加载 Preview”和“复制错误”。
- Block 级 Boundary 隔离单个坏区块。
- 数据请求失败显示错误卡和 Retry；表单提交失败保留用户输入。
- 不支持的字段类型应回退为文本输入并记录控制台警告，而不是让表单崩溃。

### 10.3 时间不足时的架构降级

若实现到第 2–3 小时发现 Runtime 区块过多，按以下顺序砍：

1. 先保证 `navbar/hero/features/entityTable/recordForm/stats/footer` 七类区块。
2. 模板只保留 `crm`、`booking`、`cafe` 三套。
3. Chart、ThemeStudio、Visual Editor、Plan Approval 全部降为 P1/P2。
4. 不更换为任意 HTML 沙箱架构；中途换架构是 6–8h 项目最大风险。
5. 保持 Project/Run/Version/Publish/Record 主链路完整，这些是评分核心。
