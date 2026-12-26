# 01 · 目标产品调研与架构拆解

> 调研日期：2026-12-25。
> 来源：Atoms 公开营销站、`atoms.dev/robots.txt`、公开 sitemap、`atoms.dev/vibe-coding`、`help.atoms.dev/en` 及约 105 篇公开英文帮助文章、公开 Nuxt 前端 Bundle，以及 2026-12-25 在已登录浏览器中的只读界面走查（未创建项目、未提交 Prompt、未修改设置）。
> 说明：HTTP 响应、资源路径和页面文案是**已观察事实**；服务内部实现、数据库、服务拆分和供应商关系只能作为**合理推断**，不应在提交材料中表述为 Atoms 官方确认的内部架构。
> v1.2 补充：本文保留 Atoms 产品事实与早期裁剪判断；my-atoms 的实现决策以 [`08-v1.2-provider-multiagent-devmode.md`](./08-v1.2-provider-multiagent-devmode.md) 和更新后的 [`02`](./02-system-architecture.md)/[`04`](./04-agent-generation-and-runtime.md) 为准，尤其是可配置 Provider、后端持久化多 Agent 协商、AI 版本摘要与 Dev Mode 范围。

---

## 1. Atoms 的产品定位演进

Atoms 对外定位已从“AI Website Builder”扩展为更宽泛的 **AI Native 应用/多模态创作与增长平台**。公开首页和 `/vibe-coding` 页面显示其产物覆盖：

- 网站、Web App、SaaS、内部工具、作品集、博客、电商。
- 游戏、互动体验、3D、视频、图片、幻灯片。
- 数据看板、市场研究、SEO、广告和数据分析。

但其工作台的核心叙事仍然是：

```text
自然语言描述想法
  → 多 Agent 协作完成需求、架构、编码、测试、部署
  → 可视化预览和对话迭代
  → 发布公开链接
  → 分享、Remix、持续运营和增长
```

对笔试 Demo 最有价值的不是复制全部多模态能力，而是抓住 **“Agent 驱动生成可运行应用 + 可视化预览 + 数据持久化 + 发布/Remix”** 这条主链路。

---

## 2. 公开站点与子产品结构

### 2.1 已观察到的站点组成

| 站点/路径 | 观察结果 | 对 Demo 的启发 |
|---|---|---|
| `atoms.dev/` | Nuxt 资源路径包含 `/nuxt-mgx/prod/assets/`，页面存在 `window.__NUXT__.config`，sitemap 使用 `@nuxtjs/sitemap` | 营销/SEO 站与产品工作台可能分离；Demo 可把营销首页和工作台放在同一 React 应用中降低部署成本 |
| `atoms.dev/templates` | 模板入口 | 首页提供模板/示例 Prompt，降低空白输入压力 |
| `atoms.dev/discover` | 社区作品/发现入口 | Demo 做轻量 Discover 与 Remix，形成“生成—发布—再创作”闭环 |
| `atoms.dev/vibe-coding` | 200，公开 SEO/落地页，标题为 Vibe Coding 相关；含 Prompt 输入框、示例类型、Agent 团队、功能、FAQ、登录/注册 CTA | 首页信息架构和 Agent 角色叙事可参考；CTA 背后进入登录/产品流程 |
| `help.atoms.dev/en` | 独立 Next.js 帮助中心，静态资源路径含 `/helpcenter-display/prod/assets/_next/` | 帮助文档是理解产品 IA、状态模型和用户流程的最佳公开来源 |
| `explore.atoms.dev/gallery` | 公开作品画廊线索 | 可作为 Discover/Gallery 的产品参照 |
| `router.atoms.dev` | 模型路由相关子域（仅公开线索） | my-atoms 自建 Provider Registry：默认内置火山方舟 Agent Plan 的 OpenAI Compatible 预设，同时支持 OpenAI-compatible 配置与离线 Deterministic Provider；不复制 Atoms 路由实现 |
| `ingest.atoms.dev` | 前端观测/数据接入线索 | Demo 只需基础日志和健康检查，不复制数据采集体系 |

### 2.2 公开营销/SEO 站信息架构

从 sitemap、导航和页面链接可归纳出以下一级内容：

```text
atoms.dev
├── /                         首页：多模态能力、示例卡片、模板、社区证明
├── /vibe-coding              Vibe Coding 专题落地页与 Prompt 入口
├── /templates                模板
├── /discover                 社区作品/发现
├── /explorer                 Explorer 计划/社区
├── /ai-agents                Agent 介绍
│   ├── /ai-agents/team-leader-agent
│   ├── /ai-agents/product-manager-agent
│   ├── /ai-agents/architect-agent
│   ├── /ai-agents/engineer-agent
│   ├── /ai-agents/research-agent
│   ├── /ai-agents/data-analyst-agent
│   ├── /ai-agents/seo-agent
│   └── /ai-agents/ads-agent
├── /models                   模型与模型路由
├── /tools                    工具集合
├── /usecases/*               网站、游戏、视频、PPT 等用例
├── /solutions/*              面向工作、小企业、创始人、PM、设计、营销等人群
├── /pricing                  套餐、Credits、成本说明
├── /blog                     内容营销
├── /comparison               竞品对比
├── /about                    公司信息
├── /join                     招聘/加入
├── /login?redirect=...       登录
├── /register?redirect=...    注册
└── 外部子域
    ├── help.atoms.dev        帮助中心
    ├── explore.atoms.dev     画廊
    ├── router.atoms.dev      模型路由
    └── ingest.atoms.dev      数据/观测接入
```

首页的增长闭环是：

```text
高密度示例/模板/社区作品
  → Try / Create similar / Use Template
  → 登录或进入生成工作台
  → Chat 迭代
  → Preview
  → Publish / Share / Remix
```

Demo 不复制营销站的大量 SEO 页面；登录后风格的 `/dashboard` 应保留 **示例 Prompt、模板、已发布作品** 三类降低启动成本的内容，根路径 `/` 重定向到 `/dashboard`。

---

## 3. 登录后产品应用、路由与后端线索

> 2026-12-25 更新：本节已用登录后浏览器只读走查和公开前端 Bundle 交叉验证。完整功能清单、交互状态和 Demo 裁剪矩阵见 [`07-logged-in-product-review.md`](./07-logged-in-product-review.md)。

未登录的 `curl`/服务端响应与已登录浏览器行为不同，必须分开表述：

- 未登录请求 `GET /dashboard` 观察到 `HTTP/2 307 location: /`，并带 `x-robots-tag: noindex, nofollow`；跟随重定向后得到的是 Nuxt 公开营销首页。
- 在已登录浏览器中直接打开 `https://atoms.dev/dashboard` 会加载真实产品 Dashboard，可见标题 **“Ideas in. Products out. Let's build.”**、中央 Composer、左侧 Home/Resources/Projects/Automations 导航和 Discover/Projects/Templates 底部标签。
- 因此准确结论不是“`/dashboard` 已废弃”，而是：**边缘/服务端对未认证访问做跳转；认证后的产品路由仍然存在并作为登录后 Home/Dashboard。**

公开 Bundle 的 Vue Router 记录还确认了以下核心路由（含 `:lang(...)` 本地化前缀副本，此处省略）：

```text
/dashboard                              Dashboard/Home Composer；middleware: dashboard-auth
/my-projects                            项目列表；middleware: login-auth
/discover                               Discover 画廊
/discover/:category/:appSlug            Discover 详情
/templates                              模板画廊
/templates/:category/:appSlug           模板详情
/automations                            Automations；middleware: login-auth
/settings/account                       账户/工作区设置 Shell；middleware: settings-auth
/settings/workspace                     独立 Workspace 设置路由；middleware: settings-auth
/chat/:chatId                           真实项目 Workbench；middleware: chat-auth
/app/:chatId                            旧公开链接兼容路由：301 到 Discover/Template SEO 名片，不是 Studio
/app-preview/:chatId                    移动端 Web Preview 容器
/app-download/:chatId                   应用下载引导
/share/:chatId/:versionId?              公开分享视图
/admin/:chatId/:versionId?              Admin/调试风格视图
/slides、/videos、/game                 相邻输出模式；Slides/Videos 使用 dashboard-auth
/appworld、/profile、/workspace/invite/:token、/workspace/enter
/login、/register、/oauth/{google,apple,github}、若干 /callback/* 集成回调
```

早期未登录探测曾观察到 `/my-projects` 跳转 `/login`，这与 Bundle 中 `login-auth` 中间件一致；登录后浏览器可进入 `/my-projects`，页面显示 Projects 标题、My Profile、All/Starred 标签和空态 **“No projects yet”**（当时该账号没有项目）。`/chat`、`/projects` 这类无 ID 路径不是项目 Workbench；真实项目主路由是 `/chat/:chatId`，本 Demo 用 `/projects/:projectId` 作为语义更直白的等价路由。

Bundle 中的端点字符串显示多组 API/实时通信命名空间：`/api/v1/...`、`/nodeapi/...`、`/v1/...`、`/v2/...`，并包含 `/api/v1/events`、`/nodeapi/socket-lane`、`/nodeapi/prompts`、Chat/Messages/Versions/Builds/Deployment、Public Share/Remix、Workspaces/Members/Automations、Wallet/Plan/Credits、Files/Domains/Connectors 等领域。它们是 **[代码确认] 的字符串字面量**；具体 Axios `baseURL`、鉴权头、版本前缀拼接和后端当前可用性仍需以真实网络请求为准，不能仅凭字符串断言所有接口均已启用。

页面前端还暴露 Sentry DSN、PostHog Key、CustomerIO Site ID、Cloudflare Site Key、CDN 域名等浏览器端公开运行配置。这些属于公开客户端标识，但本设计文档和公开仓库**不应复制它们**；更不应复制 Cookie、账号邮箱、用户 ID、浏览器历史、书签或会话数据。

### 3.1 合理的概念架构

```mermaid
flowchart LR
  User[访客/构建者] --> Marketing[Nuxt 营销与 SEO 站]
  User --> Help[Next.js 帮助中心]
  User --> App[Atoms 产品工作台 SPA]

  App --> ChatAPI[Chat / Agent Orchestration API]
  App --> ProjectAPI[Projects / Versions / Preview API]
  App --> CloudAPI[Atoms Cloud: DB/Auth/Storage/Secrets/AI]
  App --> PublishAPI[Publish / Domain / Analytics]
  App --> Integrations[OAuth / MCP / GitHub / Supabase / Stripe]

  ChatAPI --> Agents[Agent Team / Model Router]
  ProjectAPI --> Build[构建/预览/版本系统]
  PublishAPI --> Edge[托管站点 / CDN / Custom Domain]
  CloudAPI --> Data[(Database / Storage)]
```

Demo 不需要复刻这么多子系统，但应在接口和模块边界上预留相同的核心概念：Project、Run/Event、Version、Spec、Record、PublishedSite、Remix。

---

## 4. 帮助中心揭示的核心产品架构

帮助中心首页将内容分成 Build、Collaborate、Deploy & Post、Settings & Security、Plans & Billing、Getting Started、Changelog、Connectors、Grow & Optimize、Get Help、Guides & References、Academy 等主题。

从关键文章可归纳出如下工作台能力地图：

```text
Home / Dashboard
├── 中央 Prompt Composer
│   ├── 文本需求
│   ├── 附件 +
│   ├── Web / App 输出类型
│   ├── Theme 选择
│   └── Connect tools
├── Workspace Selector
├── Home
├── Resources
│   ├── Projects
│   ├── Discover
│   ├── Templates
│   └── Connect tools
└── Credits / Billing

Project Workspace
├── Project Menu
│   ├── Go to Dashboard
│   ├── Project settings
│   ├── Rename
│   └── Remix this project
├── Chat / Agent Team
│   ├── User Message Queue
│   ├── Team Leader Brief
│   ├── PM / Architect / Engineer / Research / Data / SEO / Ads
│   ├── Activity Card：Processed N steps
│   ├── Tool Call Card：Read/Write/Command/Image/Review
│   ├── Version Card
│   ├── Issue Report / Resolve
│   ├── Stop / Retry / Revert / Copy / Feedback
│   └── Agent 身份与消息操作
├── Preview
│   ├── Desktop / Mobile
│   ├── Page Selector
│   ├── Refresh
│   ├── Open in New Tab
│   ├── Console / Terminal
│   └── Visual Editor / Context Toolbar / Pinned Drafts
├── Theme Manager
│   ├── Color Roles
│   ├── Fonts
│   ├── Effects / Radius / Shadow
│   ├── Style Prompt
│   └── Import / Export
├── Code & Files / Media / Disk
├── Versions / Project History
├── Atoms Cloud
│   ├── Database：Tables / Rows / Schema / CSV
│   ├── Authentication
│   ├── Keys & Secrets
│   ├── App Storage
│   ├── Use AI in your app
│   └── AI and Cloud Wallet
├── Integrations
│   ├── GitHub
│   ├── Supabase
│   ├── Stripe
│   ├── GA4 / Search Console / Google Ads
│   └── MCP / OAuth
├── Share / Access / Permissions
├── Publish / Update / Domains / SSL
└── Analytics / SEO / Ads / Growth
```

---

## 5. 最关键的用户流程与状态模型

### 5.1 Quick Start 主循环

公开 Quick Start 文档把核心循环总结为：

```text
Describe → Check → Change → Test → Publish → Verify → Update
```

拆解为 Demo 可实现的步骤：

1. **Describe**：在 Home 或 Project Chat 描述目标、主要区块、功能、视觉方向和移动端要求。
2. **Check**：首版生成后检查主区块、布局、按钮、筛选、表单、PC/移动视图。
3. **Change**：通过 Chat 或 Visual Editor 做小而明确的修改。
4. **Test**：点击导航、按钮、筛选、表单，验证数据和主流程。
5. **Publish**：发布生成稳定公开链接；发布前检查密钥、测试数据和隐私内容。
6. **Verify**：用无痕窗口或目标账号打开线上链接，重复关键路径。
7. **Update**：后续工作区修改不会自动上线，需要显式 Update 并再次验证。

### 5.2 Chat 与 Agent Team

公开文档中的典型角色：

- **Mike / Team Leader**：接收需求，形成 Brief，协调和 @ 专家，关键节点请求确认。
- **Emma / Product Manager**：把想法转成范围、页面和功能规格。
- **Bob / Architect**：决定系统结构、数据模型和技术方案。
- **Alex / Engineer**：实现前端、后端、集成和部署。
- **Iris / Researcher**、**David / Data Analyst**、**Sarah / SEO**、**Adrian / Ads**：更偏研究、数据和增长，不进入 Demo 必需生成链路。

关键交互细节：

- 每条 Agent 回复可带 “Processed N steps” 活动卡。
- 活动中可展开步骤叙述和工具卡，如读文件、写代码、运行命令、生成图片、审阅页面。
- 任务完成后出现命名 Version Card。
- Agent 忙时，用户消息可进入队列，并可编辑、删除、重排。
- Stop 会保留已经完成的内容；补充信息后可从当前状态继续。
- Agent 消息可 Revert、Copy、评价和反馈。
- Issue Report 提供错误摘要、Resolve、日志、stack trace 和系统信息。

Demo 应复刻“可观察的 Agent 工作过程”“版本结果卡”以及真实后端协商记录。v1.2 的 my-atoms 在受限 AppSpec 领域内实现可持久化的 Mike/Emma/Bob/Alex 提案、批评、修订、仲裁/共识状态机：配置可用模型时由模型 Brain 驱动；无 Key、模型故障或离线测试时由走同一协议的规则 Agent 驱动。UI、API 和 README 必须标明当前是 `multi-agent-real`、`multi-agent-auto` 还是 `multi-agent-local`；这仍不是可执行任意代码或通用开放任务的 Agent Harness。

### 5.3 Preview、Version 与 Published 的分离

Atoms 文档反复区分以下状态：

```text
Working/Preview State
  当前编辑器中的工作状态，可能包含未保存或未发布修改

Latest Saved Version
  最新保存的构建/版本

Last Working Version
  最近一个用户确认可用的版本

Published/Live Version
  公网访客实际看到的版本
```

对应状态流：

```mermaid
stateDiagram-v2
  [*] --> Draft: 创建项目/Prompt
  Draft --> Generating: 启动 Run
  Generating --> Ready: 生成 Version N + Working Spec
  Generating --> Failed: 校验/生成错误
  Failed --> Generating: Retry/修改后重试
  Ready --> Generating: Chat/结构化编辑
  Ready --> Ready: 保存工作稿/主题调整
  Ready --> Published: Publish 绑定 Version
  Published --> Published: 继续编辑产生新版本
  Published --> Published: Update 移动 Published Version 指针
  Published --> Ready: Unpublish
  Ready --> Ready: Restore 旧 Spec 并创建新版本
```

这是 Demo 工程模型中最值得保留的部分：**工作稿、不可变版本、线上版本三个指针不能混为一谈**。

### 5.4 Share、Publish 与 Remix

- **Share Project**：分享 Atoms 项目/协作权限，可 Public/Private；Public 项目可能进入 Discover。
- **Publish Website**：生成访客可访问的稳定网站 URL，例如 `[name].pub.atoms.world`。
- **Update**：把新的工作区/版本推到已发布链接。
- **Remix**：从公开项目、当前版本或历史版本复制出一个独立新项目；原项目不受影响。
- Remix 带后端/数据库时，文档提示需要关注是否复制数据、开发/生产环境以及集成连接是否会断开。

Demo 首版不做权限，但应保留：

- 发布站点与编辑器项目分离。
- 已发布版本不可变。
- Remix 复制 Spec 和可选 Seed 数据，并记录来源。
- 公开 API 只通过 Slug 访问已发布站点，不提供列出全部项目的公开接口。

### 5.5 Data / Cloud 能力

Atoms Cloud Database 文档显示其数据模块包含：

- Development / Production 环境。
- 表列表、行数、Schema、字段类型、主键、必填、唯一和默认值。
- 行搜索、筛选、分页、新增、编辑、删除。
- CSV 导入导出（10 MB 限制）。
- 写权限和受保护系统表。

Demo 不可能完整实现云端数据库控制台，但可以做一个高质量的简化版：

- 实体即表，字段即列。
- `EntityRecord` JSON 存储。
- Data Studio 支持记录 CRUD。
- 生成应用中的表格和表单复用同一套 Record API。
- 在 README 中明确：MVP 使用单环境 SQLite，不区分 Development/Production，也不提供任意 DDL/CSV 导入。

---

## 6. 对 Demo 的设计启发与裁剪

### 6.1 必须借鉴的体验

1. **登录后 `/dashboard` 是创作入口，而不是纯营销首页**：窄 App Shell + 中央 Prompt + 模式选择 + Discover/Projects/Templates 标签；未认证访问 `/dashboard` 会被边缘重定向到公开 `/`。
2. **项目工作台让过程可见**：真实 Atoms 以顶部 Project Toolbar + 左侧 Chat/Agent + 主 Preview 为核心；本 Demo 可增加右侧 Data/Design/Versions/Publish Inspector 作为聚合增强层。
3. **Agent 活动必须产品化**：步骤、工具卡、状态、耗时、错误和结果卡，而不是一个 Loading Spinner。
4. **Preview 与 Live 分离**：预览可快速迭代，发布需要显式动作和检查。
5. **数据能力让应用“真的可用”**：表单提交后可在表格和 Data Studio 中看到、修改、删除。
6. **版本是用户理解 AI 修改的锚点**：每次修改对应命名版本和差异摘要。
7. **Remix 带来传播和延展亮点**：评审可以从公开应用一键复制，形成平台感。
8. **移动端预览是基本质量项**：生成应用至少在 390px 宽度下可用。

### 6.2 明确不复制的部分

| Atoms 能力 | Demo 处理方式 | 原因 |
|---|---|---|
| 任意语言、任意框架代码生成 | 收敛为 `AppSpec` + 固定 Runtime | 控制 6–8h 复杂度和部署风险 |
| 完整开放世界多 Agent 自主协作 | v1.2 实现受限 AppSpec 域内的持久化协商 Runtime；离线规则 Agent 复用同一协议，真实模型在配置 Provider 后驱动 | 可宣称“受控多 Agent 协商”，但不宣称通用 Agent Harness、任意代码执行或无边界自治 |
| 注册登录/Workspace/权限 | 默认本地 Workspace，无注册 | 题目明确无需注册；把时间留给主流程 |
| Credits/Stripe/套餐 | 只在文档中预留 `usage/cost` 字段，不做支付 | 非核心考察路径 |
| 真实 Atoms Cloud 多环境 DB | SQLite + 项目级记录集合 | 足够演示持久化和 CRUD |
| 自定义域名/SSL/CDN | 平台默认域名 + 路径 `/p/:slug` | 部署平台已提供 HTTPS 域名 |
| SEO/Ads/Analytics Agent | 仅保留发布描述、SEO 字段和后续路线 | 与“生成可运行应用”主链路关系较弱 |
| 图片/视频/游戏/PPT 多模态 | 聚焦 Web App/网站/数据工具 | 避免范围爆炸 |
| Visual Editor 全能力 | P0/P1 做 Runtime 内元素选择、浮动样式 Popover、语义 Patch 与 Ask context；多选和更完整属性面板按时间余量增强 | Demo 自有 Runtime DOM 可直接打 `data-block-id/data-field-path`，比克隆 Atoms 对真实代码项目的 Pinned Drafts/postMessage 成本低；仍不做任意代码可视化构建 |

---

## 7. 评审视角下的差异化亮点

在大量候选人可能选择“纯前端假生成”或“接 LLM 生成静态代码”的情况下，本方案可突出：

1. **端到端真实闭环**：不是首页 + 聊天框，而是生成应用里能写数据、刷新仍存在、发布后访客可用。
2. **安全的 AI 生成边界**：LLM/确定性生成器只能产出通过 Zod 和语义校验的 `AppSpec`，不能执行任意代码或 SQL。
3. **完整版本语义**：工作稿、不可变版本、线上版本、回滚和 Remix 来源关系清楚。
4. **Agent 过程可观测**：SSE 持久化事件、断线回放、Run 状态机、Stop/Retry 预留。
5. **可测试的架构**：Schema、Generator、Record Service、API 和 E2E 均可自动化测试。
6. **可部署的持久化设计**：Docker + Volume + 健康检查 + 同源静态托管，而不是只在本地截图。
7. **可扩展协议**：新增 Block、Entity Field、Model Provider、Agent Brain/Tool 或 Runtime（如移动端、代码导出）时有清晰插槽。

---

## 8. 后续如需继续深挖的公开资料索引

实现阶段可按需重新读取本地研究语料中的公开帮助文章或在线原文（不把本地 scratch 绝对路径、截图或账号数据提交到仓库）：

- Quick Start：`https://help.atoms.dev/en/articles/12129545-quick-start`
- Dashboard Overview：`https://help.atoms.dev/en/articles/12129546-dashboard-overview`
- Project Chat：`https://help.atoms.dev/en/articles/12129550-project-chat`
- Design and Preview：`https://help.atoms.dev/en/articles/12129553-design-and-preview`
- Project History：`https://help.atoms.dev/en/articles/12129557-project-history`
- Database：`https://help.atoms.dev/en/articles/12129562-database`
- Share a Project：`https://help.atoms.dev/en/articles/12129574-share-a-project`
- Remix a Project：`https://help.atoms.dev/en/articles/12129575-remix-a-project`
- Publish Your Project：`https://help.atoms.dev/en/articles/12129577-publish-your-project`
- Vibe Coding 落地页：`https://atoms.dev/vibe-coding`

> 注意：帮助文章的版权属于原网站；仓库中只放自行撰写的摘要、架构和代码，不应批量复制原文到 public GitHub。
