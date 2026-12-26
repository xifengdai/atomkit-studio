# 07 · 登录后 Atoms 产品走查与 my-atoms 功能映射

> 调研日期：2026-12-25
> 调研对象：`https://atoms.dev/` 登录后的产品界面、公开前端 Bundle、公开 Help Center。
> 文档用途：为后续 `my-atoms` 设计与笔试 Demo 提供经过证据分级的功能清单、信息架构、交互清单和裁剪优先级。

---

## 0. 执行摘要

Atoms 不只是一个营销官网，也不只是一个“首页 Prompt 框”。登录后的真实产品是一个以 **Workspace + Dashboard Composer + Project Chat Workbench + Preview/Publish/Cloud/Growth** 为核心的 AI 应用生成与运营平台。

对 `my-atoms` 最值得复刻的产品骨架是：

```text
Atoms 风格 App Shell
  ├── /dashboard：中央 Composer + Discover/Projects/Templates
  ├── /my-projects：All/Starred、Folders/Recents、项目卡片
  ├── /discover 与 /templates：画廊、分类、详情、Open/Save/Use/Remix
  ├── /automations：推荐自动化与后续 Run 历史
  ├── /settings/account：Workspace、Members、Connectors、Credits、Billing、Disk 等
  └── /chat/:chatId：Chat/Agent 活动 + Preview + Code/Versions/Share/Publish/Data
```

笔试 Demo 不应尝试复刻全部 Atoms 子系统。最小可交付闭环仍应是：

```text
/dashboard 输入需求或选择模板
  → Agent Run/Event 生成并校验 AppSpec
  → /projects/:projectId 工作台中操作真实 AppRuntime
  → SQLite 持久化 CRUD
  → 版本/回滚
  → Publish 到 /p/:slug
  → 无痕访问、提交数据、Remix 为新项目
  → /discover 中看到已发布示例
```

本 Demo 可以模仿 Atoms 的导航密度、术语、页面状态和 Agent 过程感，但必须明确：**无登录、无真实多租户权限、无真实计费/Credits、无任意代码沙箱、无外部 Automation 调度**；这些能力只做简化本地模型或扩展点。

---

## 1. 证据口径与安全边界

### 1.1 证据标签

| 标签 | 含义 |
|---|---|
| `[实测]` | 2026-12-25 在已登录 Chrome 中通过只读 Accessibility Tree / 页面文本 / 地址栏观察到；未提交 Prompt、未创建项目、未确认 Remix/Publish/购买/删除、未修改设置。 |
| `[实测·二轮截图]` | 来自用户提供的第二轮已登录 Dev Mode 截图的脱敏抽象；只记录通用布局、控件和交互状态，不复制真实 ID、子域名、账号、项目内容或截图文件，也不代表助手在实时编辑器中执行过写操作。 |
| `[帮助文档]` | 本地保存的 Atoms Help Center 公开 Markdown 语料（105 篇文章）中明确描述。 |
| `[代码确认]` | 从公开 Nuxt 前端 Bundle 中提取到准确路由、组件文件名、中间件名、API 字符串或部署域名字符串。 |
| `[代码推断]` | 根据 chunk 命名、路由 record、API 命名空间、组件结构或上下文做出的合理推断，尚未通过真实后端请求验证。 |
| `[待验证]` | 受限于“不创建项目、不消耗 Credits”的安全边界，首轮尚未直接进入真实 `/chat/:chatId` 工作台点击验证；二轮截图补足了界面证据，但实时网络协议和写操作仍未验证。 |

### 1.2 静态代码语料

- 未登录请求保存到的是 Nuxt 营销/重定向页面；其 HTML 引用了公开 CDN 上的 hashed JS chunks。`[代码确认]`
- 初始 HTML 中提取到 80 个 JavaScript URL，其中 77 个为内部 CDN chunk；递归分析后共下载 **576 个被引用的 JS chunk，约 40.4 MB，0 个下载失败**。`[代码确认]`
- 已检查这 576 个文件尾部，未发现 `//# sourceMappingURL=` 引用；这不排除其他位置存在 mapping 或服务端另有 source map。`[代码确认]`
- Bundle 中包含 Vue/Nuxt、Vue Router、Pinia、Naive UI、Axios、Vite/Rolldown 产物特征。`[代码确认]`

### 1.3 隐私与版权边界

本文不记录或写入：

- 用户姓名、邮箱、账号 ID、Workspace 唯一名、Cookie、Token、Session、浏览器 Profile。
- 浏览器书签、历史、无关标签页、本地绝对用户目录。
- Sentry DSN、PostHog Key、CustomerIO ID、Cloudflare Site Key、广告 ID 等公开客户端配置值。
- Help Center 大段原文。

仓库只保留自行撰写的结构总结、路由/接口名称、工程设计和少量必要 UI 短标签。

---

## 2. 产品定位与核心概念模型

### 2.1 从“AI Website Builder”扩展为 Agentic 产品生成平台

Atoms 的公开营销内容仍覆盖网站构建，但其登录后产品和帮助文档显示范围已扩展到：

- 网站、Web App、SaaS、内部工具、表单/数据库应用、作品集、博客、电商。`[帮助文档]`
- 浏览器游戏、互动体验、Slides、Video、图片/创意内容。`[实测]` `[帮助文档]`
- Agent 团队、Plan/Build 模式、Race Mode、模型选择、Deep Research。`[帮助文档]` `[实测]`
- Atoms Cloud：Database、Authentication、Storage、Secrets、AI/Wallet。`[帮助文档]` `[代码确认]`
- 发布、域名、SSL、分享、协作、Remix、访问权限。`[帮助文档]` `[代码确认]`
- GitHub、Supabase、Stripe、GA4、Google Search Console、Google Ads、MCP/Connector。`[实测]` `[代码确认]`
- Automations、SEO/Ads/Growth、数据分析与运营。`[实测]` `[帮助文档]` `[代码确认]`

### 2.2 核心领域概念

| 概念 | Atoms 中的含义 | 对 my-atoms 的映射 |
|---|---|---|
| Workspace | 协作、成员、Credits/Cloud 资源和项目组织边界；设置中有 Workspace switcher。`[实测]` | Demo 用浏览器本地匿名 `workspaceId`，默认 `local`；不是鉴权或安全边界。 |
| Project / Chat | 一个项目对应一个主要 Chat/Workbench 路由 `/chat/:chatId`。`[代码确认]` `[帮助文档]` | `Project` + `/projects/:projectId`；保留 `chatId` 作为未来兼容字段。 |
| Message | 用户、Agent、系统消息；支持编辑、重试、复制、反馈等。`[代码确认]` `[帮助文档]` | `Message` 表与 Chat Panel。 |
| Agent Run / Event | 一次生成或修改运行；包含 Plan、Question、Approve、Activity、Tool、Version、Issue、Queue 等卡片。`[帮助文档]` `[代码确认]` | `AgentRun` + `AgentEvent` + SSE 回放。 |
| Version / Build | 不可变版本、构建产物、预览/恢复/Fork。`[代码确认]` `[帮助文档]` | `AppVersion` 保存版本化 `AppSpec` 与摘要。 |
| Working State | 当前工作稿，可能不同于已保存/已发布版本。`[帮助文档]` | `Project.workingSpecJson` 与 `currentVersionId` 分离。 |
| Preview / App Viewer | 设备预览、页面选择、刷新、新窗口、Console、可视化编辑。`[帮助文档]` | Studio Canvas + `/preview/:projectId`。 |
| Published Site / Deployment | 访客访问的线上应用、部署、域名、暂停/下线状态。`[代码确认]` `[帮助文档]` | `PublishedSite` + `/p/:slug`。 |
| Share / Permission | 项目协作/公开访问/Remix 权限，与 Publish 不同。`[帮助文档]` | P0 简化为公开链接 + Remix；不做真实成员权限。 |
| Remix / Fork | 从公开项目或某版本复制独立新项目。`[帮助文档]` `[代码确认]` | `sourceProjectId/sourceVersionId` + Remix API。 |
| Atoms Cloud Data | 项目数据库、认证、存储、密钥、AI 用量和环境。`[帮助文档]` `[代码确认]` | SQLite + `EntityRecord`；P1 可做 Data Studio。 |
| Automation | 定时/监控/内容/业务摘要等自动任务及运行记录。`[实测]` `[代码确认]` | P1/P2 本地模板与模拟 Run；不接真实调度器。 |
| Credits / Wallet / Plan | Build Credits、Cloud & AI Wallet、订阅套餐、账单、发票。`[实测]` `[代码确认]` | 仅静态演示或本地用量计数，不接支付。 |
| Connector / Integration | GitHub、Supabase、Stripe、Google 系、MCP 等连接。`[实测]` `[代码确认]` | 预留 Provider Port 和静态 Connectors 页。 |

---

## 3. 路由与信息架构清单

### 3.1 已确认的主要路由

Bundle 中共有约 144 条 route-ish 记录，其中大量是 `/:lang(ar|de|es|fa|fr|he|id|it|ja|ko|nl|pl|pt-BR|ru|sv|th|tr|vi|zh|zh-TW)/...` 本地化副本。下表省略语言前缀重复项。`[代码确认]`

| 路由 | 组件 chunk / 中间件线索 | 证据 | 页面/用途 | my-atoms 处理 |
|---|---|---|---|---|
| `/` | `index-*.js`，`home-redirect` | `[代码确认]`；未登录访问得到营销页/重定向 | Nuxt 入口与重定向逻辑 | Demo 可让 `/` 直接重定向到 `/dashboard`，保证评审无需寻找入口。 |
| `/dashboard` | `dashboard-9FyBj9tO.js`；`dashboard-auth` | `[代码确认]` `[实测]` | 登录后 Home/Dashboard Composer、底部 Discover/Projects/Templates | **P0**：实现 App Shell + Dashboard Composer。 |
| `/my-projects` | `my-projects-BcLPVnxD.js`；`login-auth` | `[代码确认]` `[实测]` | Projects 标题、My Profile、All/Starred、空态 | **P0**：项目列表、空态、All/Starred、Star、卡片菜单和 Show More；页内搜索、Folder 管理与排序是 P1 Demo 增强。 |
| `/discover` | Discover 相关 chunk；公开可访问 | `[代码确认]` `[实测]` | Resources 下 Discover/Templates 标签、Saved/Latest、语言选择、画廊 | **P0**：用已发布 `PublishedSite` 做画廊。 |
| `/discover/:category/:appSlug` | `_appSlug_-Bl33gct7.js` | `[代码确认]` `[实测]` | Discover 分类与应用详情；实测 URL 形态为 `/discover/others/:id?app_detail_visit_id=...` | **P1**：详情页；P0 卡片可直接打开 `/p/:slug`。 |
| `/templates` | Template 相关 chunk | `[代码确认]` `[实测]` | 模板分类、模板卡片、Show More | **P0**：静态模板目录与“使用模板”。 |
| `/templates/:category/:appSlug` | `_appSlug_-ADiAE3YJ.js` | `[代码确认]` | 模板详情 | **P1**：模板详情/示例 Prompt/预览图。 |
| `/automations` | `automations-CWoXnwBk.js`；`login-auth` | `[代码确认]` `[实测]` | Automation 推荐、空/加载状态、后续任务列表 | **P1/P2**：推荐模板页；真实调度 P2。 |
| `/settings/account` | `account-DP7ZttkZ.js`；`settings-auth` | `[代码确认]` `[实测]` | Account/Workspace 设置 Shell，通过 `?settings=` 切换分区 | **P1**：静态/本地设置页，至少复刻 IA。 |
| `/settings/workspace` | `workspace-DsSCkd0O.js`；`settings-auth` | `[代码确认]` | 独立 Workspace 设置路由，可能与 Account Shell 共存或为旧/新入口 | P2；Demo 可用 `/settings/account?settings=workspaceGeneral`。 |
| `/chat/:chatId` | `_chatId_-BGTeiCc6.js`；`chat-auth` | `[代码确认]` `[帮助文档]` `[实测·二轮截图]`；实时协议仍 `[待验证]` | 真实项目 Workbench：Chat + Preview/Code + Project Toolbar | 用 `/projects/:projectId` 作为 canonical 路由，并提供 `/chat/:projectId` 兼容别名。 |
| `/app/:chatId` | `_chatId_-DqJsi1Y_.js` | `[代码确认]` | 旧公开应用链接的 **301 兼容路由**：读取 Chat 详情后重定向到 `/discover/:category/:appSlug` 或 `/templates/...` SEO 名片页；查不到时回首页。不是 Studio 编辑入口。 | Demo 无需复刻；可把 `/app/:id` 重定向到 `/p/:slug` 或 `/discover`。 |
| `/explorer`、`/explorer/apply` | Explorer/apply 相关 chunk | `[代码确认]` | 应用探索/计划申请相关 surface，与 Discover/App World 的历史命名层积有关。 | P2，不进入核心 Demo。 |
| `/playground/remix-version` | `remix-version-*.js` | `[代码确认]` | Remix/版本体验或调试 Playground。 | 不实现。 |
| `/callback/mcp/:connectorId` | MCP OAuth callback chunk | `[代码确认]` | MCP/连接器 OAuth 回调。 | P2；Demo 不接真实 OAuth。 |
| `/app-preview/:chatId` | `_chatId_-DLB3K3gA.js` | `[代码确认]` | 应用预览路由 | Demo 用 `/preview/:projectId`。 |
| `/app-download/:chatId`、`/app-download/mobile`、`/app-download/desktop` | `_chatId_-zV0pKGv3.js` 等 | `[代码确认]` | 应用/客户端下载入口 | P2。 |
| `/share/:chatId/:versionId?` | `_versionId_-DTi9hP5d.js` | `[代码确认]` | 指定版本的分享视图 | Demo 可用 `/p/:slug` 承担公开访问；未来可加 `/share/:id/:version`。 |
| `/admin/:chatId/:versionId?` | `_versionId_-BQqXAJbn.js` | `[代码确认]` | Admin/调试风格视图；权限和用途待验证 | 不实现，避免误称具备管理能力。 |
| `/slides` | `slides-BenmlS4H.js`；`dashboard-auth` | `[代码确认]` `[实测]` | Slides 输出模式入口 | P2 或禁用入口。 |
| `/videos` | `videos-CWDPAslG.js`；`dashboard-auth` | `[代码确认]` `[实测]` | Video 输出模式入口 | P2 或禁用入口。 |
| `/game` | `game-1tz9m7wj.js`；`dashboard-auth` | `[代码确认]` `[实测]` | Game 输出模式入口 | 可作为营销/示例分类，不做游戏生成器。 |
| `/appworld` | `appworld-Dgfyneer.js` | `[代码确认]` | AppWorld/应用探索相关 surface，具体产品定位待验证 | 不进入 P0。 |
| `/profile` | `profile-DpYCbqC-.js`；`login-auth` | `[代码确认]` | 用户公开 Profile | P2。 |
| `/workspace/enter`、`/workspace/invite/:token` | `enter-*.js`、`_token_-*.js`；`login-auth` | `[代码确认]` | Workspace 进入与邀请接受 | 不实现真实邀请。 |
| `/login`、`/register`、`/oauth/{google,apple,github}`、`/callback/*` | 多个 auth/callback chunk | `[代码确认]` | 登录、注册、OAuth 与集成回调 | Demo 不做认证；可保留“无需注册”说明。 |

### 3.2 路由行为的重要纠正

早期未登录 `curl` 观察到 `/dashboard` 返回：

```text
HTTP/2 307
location: /
x-robots-tag: noindex, nofollow
```

跟随重定向后保存的是未认证 Nuxt 营销首页。`[实测/HTTP]`

但在已登录浏览器地址栏直接导航到 `/dashboard` 后，页面显示真实产品 Dashboard。`[实测]`

因此：

> **未认证边缘/服务端会把 `/dashboard` 重定向到 `/`；认证后的前端路由和 Dashboard 产品界面真实存在。不能把未登录 curl 的重定向解释为“`/dashboard` 已被废弃”。**

---

## 4. 登录后 App Shell 与 Dashboard 交互清单

### 4.1 左侧/主导航

在 `/dashboard`、`/my-projects`、`/discover`、`/templates`、`/automations`、`/settings/account` 等页面均观察到一致的产品 Shell。`[实测]`

可见入口与区域：

1. **Workspace / 账号切换按钮**
   - 显示当前 Workspace/账号头像与名称摘要。
   - Settings 中是 `Switch workspace` 组合框；展开后可见 “Workspaces you own” 和当前选中项。`[实测]`
2. **Home**
   - 返回 `/dashboard`。`[实测]`
3. **Resources**
   - 在 Dashboard 导航中作为分组/入口存在；点击后进入 `/discover`，页面 H1 为 `Resources`，内部包含 Discover/Templates 标签。`[实测]`
4. **Projects**
   - 链接到 `/my-projects`。`[实测]`
5. **Automations**
   - 链接到 `/automations`。`[实测]`
6. **Folders / New folder / Create folder**
   - Dashboard 左侧在部分状态下显示可展开 `Folders`、`New folder`、`Create folder`，以及 `Recents` 分组；无项目时 Recents 空态提示 “No projects yet Click ‘Home’ to get started.”。`[实测]`
   - 这些 Folder 操作在只读走查中未点击创建，具体弹窗/权限/排序为 `[待验证]`。
7. **增长/邀请卡**
   - `Invite teammates`、`Earn 20 credits per teammate`、`Upgrade to Pro`、`Share Atoms` 等。`[实测]`
   - Demo 不应复制其营销素材或促销文案，可做原创的“Invite/Upgrade（Demo 占位）”卡片。
8. **底部账号区**
   - 头像、Settings 按钮、通知/更多图标。`[实测]`
9. **套餐与 Credits 摘要**
   - Dashboard 上观察到 `Free plan`、升级折扣按钮和剩余 Build Credits 数字。`[实测]`
   - Demo 可显示静态 `Demo workspace · No login` 与本地生成次数，不接真实计费。

### 4.2 Dashboard 中央 Composer

`/dashboard` 主区域观察到：`[实测]`

- 季节性促销横幅和倒计时（特定时间活动，**不应复制专有视觉/文案**；my-atoms 可省略或替换为原创 Demo 提示条）。
- 主标题：`Ideas in. Products out. Let's build.`
- 大型 Prompt 输入区域，Accessibility Tree 中为可编辑 `entry area`；不同时间显示不同 placeholder/示例文本，例如与 Slides、Web App、快速原型、Race mode 相关的引导语。
- `More` 按钮：用于添加附件/引用/更多输入能力；具体菜单项未在授权范围内逐项展开。`[实测]` `[待验证]`
- `Select build mode` 按钮/模式选择器。
- 输入区附近的图标按钮（语音/图片/发送等，具体图标语义以最新前端为准）。`[实测]`
- Connect your tools 提示条：列出 Stripe、Supabase、Google Ads、Google Search Console、Google Analytics 4 等连接入口和 Close。`[实测]`
- 输出模式快捷入口：`Slides`、`Games`、`Video`。`[实测]`
- 底部 Tab：`Discover`（默认选中）、`Projects`、`Templates`。`[实测]`
- `View All` 链接：进入当前 Tab 对应的完整列表页。`[实测]`

Dashboard 下方 Discover 卡片观察到：

- 作品封面/头像、标题、作者名、互动计数。
- 示例类型覆盖历史、互动网站、游戏、Slides、故事生成器、安全画像等，说明 Discover 是多输出类型社区，而不只是传统网站模板。`[实测]`

### 4.3 Build / Plan、Team / Solo 两个模式轴

Atoms 的模式不能简单理解为一个开关。Help Center 与此前登录后菜单走查显示至少有两个正交维度：`[帮助文档]` `[实测]`

| 维度 | 选项 | 说明 |
|---|---|---|
| 谁来工作 | Team Mode 开/关 | Team Mode 更像 Mike 协调多 Agent 团队；关闭后更接近 Engineer/Solo 执行。`[帮助文档]` |
| 如何开始 | Build / Plan | Build 模式偏直接构建；Plan 模式由 Mike 先形成计划并分配构建，菜单中曾观察到 `New` 标记。`[帮助文档]` `[实测]` |

此前菜单走查记录到的短标签包括：

- Build 模式：`General building mode`。`[实测]`
- Plan 模式：`Mike plans and assigns the build`，带 `New` 标记。`[实测]`

Demo 建议（v1.2 更新）：

- P0 默认 `teamMode=true` 并运行后端持久化的受控多 Agent Negotiation Runtime；`teamMode=false` 可作为单 Agent 快速路径。请求模型保留 `inputMode: 'build' | 'plan'`。
- Build 模式自动继续；有意义的歧义通过持久化 Question Card 收集。Plan 阻塞审批可作为 P1：先产生 `AgentPlan` 与 `awaiting_approval` 状态，用户 Approve 后再生成 AppSpec。
- 有 Provider Key 时由真实模型 Brain 驱动角色动作；无 Key/故障/测试时由 Rule Brain/Deterministic Provider 走同一提案、批评、修订、共识协议。UI 必须标明 `multi-agent-real|auto|local`，离线模式不得宣称为真实 LLM 自主协商；但在代码和测试确实落地后，可以宣称“AppSpec 受控域内的持久化多 Agent 协商系统”。

### 4.4 Dashboard 状态与交互要求

参考真实产品密度，my-atoms Dashboard 至少需要：

- 输入为空或少于最小长度时禁用提交并给出可读提示。
- 提交中防止重复创建：前端 `clientRequestId` + 后端唯一约束。
- 提交后立即跳转 Studio，并通过 `runId` 连接 SSE；不能只在 Dashboard 内显示 loading。
- Composer 支持 `Cmd/Ctrl + Enter`；`Enter` 行为可配置为发送、`Shift+Enter` 换行。
- 示例 Chip 点击后先填入可编辑 Prompt，而不是未经确认直接消耗生成。
- Discover/Projects/Templates Tab 切换应同步 URL Query 或子路由，保证刷新和分享可恢复。
- 卡片列表具备 Loading、Empty、Error、Retry；无项目时提供“Create your first project”主按钮。
- 所有暂时不实现的 Slides/Games/Video/Upgrade/Invite 控件必须是明确的“Demo 暂不支持”禁用态、Tooltip 或独立 Roadmap 页，不能成为死按钮。

---

## 5. 一级页面功能清单

## 5.1 `/my-projects`：Projects 列表

### 实测内容

- 地址栏为 `atoms.dev/my-projects`。`[实测]`
- 页面标题为 `Projects`，有 `My Profile` 按钮。`[实测]`
- Tab：`All`（默认选中）、`Starred`。`[实测]`
- 空态：`No projects yet`。`[实测]`
- 左侧 Shell 同时显示 Folders 与 Recents 区域。`[实测]`

### Bundle/帮助文档补充

- 路由组件为 `my-projects-BcLPVnxD.js`，使用 `login-auth` 中间件，页面 `noindex,nofollow`。`[代码确认]`
- 该页顶部仍有资源三段控件：`Discover`、`Templates`、`Projects`，当前选中 Projects；二级 Tab 只有 `All` / `Starred`。`[代码确认]`
- 页面主体是项目卡片网格、`Show More` 分页和 `My Profile` 按钮；**本页没有搜索框、排序控件、列表/网格切换或 Folder 管理 UI**。这些能力分别位于侧栏 Folder 组件和“Your project history”搜索弹窗，不能说成 `/my-projects` 原生页面功能。`[代码确认]`
- All 列表走主 Chat Store 的 `GET /v1/chats`（`workspace_id/query/is_starred/bon_only/orderings/cur_page/page_num`，并可带 `X-Workspace-Id`）；Starred Tab 使用 `is_starred:true` 查询。`[代码确认]`
- 卡片菜单包含 Open in Browser、Remix、Copy Link、Unsave（仅 Starred）、Privacy Settings、Unpublish、Delete；Delete 有确认弹窗并调 `DELETE /v1/chats`（body 含 `chat_ids`、`clear_files`）。`[代码确认]`
- Folder 接口为 `/v1/chat-folders` 与 `/v1/chats/:chatId/folder`；“Your project history”弹窗使用 250ms 防抖搜索、多选删除和行内重命名。`[代码确认]`

### my-atoms 建议实现

P0 最小可用（优先贴近真实页面）：

- `/my-projects` 顶部保留 Discover / Templates / Projects 资源切换，Projects 选中。
- 二级 All/Starred Tab；`GET /api/projects?workspaceId=local&starred=&page=&pageSize=`。
- 项目卡：名称、初始 Prompt 摘要、模板/类型、更新时间、状态、当前版本、Star 按钮、Open。
- All 空态 `No projects yet` + 创建 CTA；Starred 空态 `No starred projects yet`。
- 卡片菜单至少实现 Open、Copy Studio Link、Rename、Star/Unstar、Delete；Delete 需要确认。
- `Show More` 或分页加载，避免一次性渲染过多卡片。

P1 增强（必须标注为 Demo 增强，而非像素级还原）：

- 在页内加入搜索、排序和 Folder 筛选；真实 Atoms 把搜索放在历史弹窗、Folder 放在侧栏。
- Folder 模型：新建/重命名/删除（只删 Folder，不删 Project）、Move to folder。
- 排序：Last opened、Last updated、Created、Name；列表/网格视图切换偏好存 `localStorage`。
- 多选删除、Duplicate/Remix、Open Published Site、Unpublish。

## 5.2 `/discover` 与 Discover 详情

### 实测内容

- 点击左侧 Resources 后进入 `/discover`，页面 H1 为 `Resources`。`[实测]`
- 页面内 Tab：`Discover`、`Templates`。`[实测]`
- 子导航/筛选：`Saved`、`Latest`、语言选择器、`Show More`。`[实测]`
- 画廊卡片包含作品标题、作者、互动数和封面。`[实测]`
- 详情页实测 URL：`/discover/others/:id?app_detail_visit_id=...`，页面标题为 `Puzzle Game App`，包含：`Open in Browser`、`Copy Link`、`Save`、`Creator`、`About`，以及站外全局导航/页脚。`[实测]`
- 详情路由还存在代码形态 `/discover/:category/:appSlug`；实测的 `others` 可视为 category 对未知/其他类型的兜底。`[代码确认]` `[实测]`

### Bundle/API 线索

- 公共接口字符串包括：`/v1/public/chats`、`/v1/public/chat/ids`、`/v1/public/chats/:chatId`、`/v1/public/chats/:chatId/metadata`、`/v1/public/chats/:chatId/versions`、`/v1/public/chats/:chatId/visit`、`/v1/public/chats/:chatId/visitor`、`/v1/public/chats/visit-batch`、`/v1/public/apps/:appId/builds/latest`、`/v1/public/tags`、`/v1/public/template-scenes` 等。`[代码确认]`
- 这些接口暗示 Discover 列表、详情、访问计数、访客身份、版本与构建产物是分离的。`[代码推断]`

### my-atoms 建议实现

- `/discover` 从 `PublishedSite` 中查询 `status=live AND showInDiscover=true`，按 `publishedAt/viewCount/remixCount` 排序。
- 卡片封面 P0 可用原创 CSS Gradient + 名称/区块预览，不依赖截图服务。
- 卡片操作：Open `/p/:slug`、Remix `POST /api/public/sites/:slug/remix`、Copy Link。
- P1 增加分类、标签、搜索、Saved/Latest 排序和 `/discover/:category/:slug` 详情页。
- 访问计数由公开页面加载时调用 `POST /api/public/sites/:slug/visit`（Demo 可做服务端去重或简单计数）。

## 5.3 `/templates` 与模板详情

### 实测内容

- `/templates` 与 `/discover` 共用 Resources Shell，Templates Tab 选中。`[实测]`
- 顶部分类包括：`All`、`Landing Page`、`Game`、`Full Website`。`[实测]`
- 模板卡片覆盖多个商业/创意方向（如室内配色、珠宝改造、休闲预约、手工食品、设计印刷、天文馆、会议纪要、企业知识等）；本文只记录类别广度，不复述可能与用户私有项目重叠的具体模板/项目名。`[实测]`
- 页面底部有 `Show More`，说明模板库采用分批加载。`[实测]`

### 路由/API 线索

- `/templates/:category/:appSlug` 对应模板详情 chunk。`[代码确认]`
- 公共模板/场景接口包括 `/v1/public/template-scenes`、`/v1/public/template-scenes/templates`、`/v1/public/template-scenes/relations`。`[代码确认]`

### my-atoms 建议实现

P0 模板不应只是静态营销卡，而应直接映射到确定性 Generator：

| Demo 模板 ID | 起点 | 生成重点 |
|---|---|---|
| `crm` | 客户跟进 CRM | Customer 实体、表格、筛选、跟进状态、表单、Dashboard 统计。 |
| `booking` | 预约系统 | Service/Booking 实体、日期/选择字段、预约列表、状态。 |
| `cafe` | 咖啡店官网 + 预约 | Hero、Menu/Cards、Features、FAQ、Booking 表单。 |
| `task-board` | 任务看板 | Task 实体、状态/优先级、表格或卡片、新增/编辑。 |
| `feedback` | 反馈墙 | Feedback 实体、评分/选择、公开提交、列表与统计。 |
| `portfolio` | 作品集 | Hero、Cards、About、Contact 表单。 |
| `generic-tool` | 通用数据工具 | 通用实体、表格、表单、统计与 FAQ。 |

模板详情 P1 包含：预览、包含实体/页面/区块、示例 Prompt、“Use this template”。点击后进入 `/dashboard?template=:catalogId` 或直接创建项目；为避免误消耗，推荐先填入 Composer 并由用户确认。

## 5.4 `/automations`

### 实测内容

- 首次进入时可见 `Automations` 标题与 `Loading automations…`。`[实测]`
- 加载完成后说明文案大意为：可让 Atoms 安排任务、设置提醒或监控更新。`[实测]`
- `Recommended` 区域有三张推荐卡：`[实测]`
  1. `Watch competitor offers`：追踪竞品定价、套餐和促销变化。
  2. `Daily content idea`：生成一个及时营销点子和可用草稿。
  3. `Daily business brief`：总结相关市场更新和一个行动项。
- 未点击启用，因此配置表单、触发器、Run 历史、通知和权限为 `[待验证]`。

### Bundle/API 线索

Automations 是 **Workspace 级资源，且一个 Automation 绑定一个目标 Chat/Project**；存在三套语义不同的接口，不应在 Demo 中混建成两套并列 CRUD：`[代码确认]`

1. 管理面：`/v1/workspaces/:workspaceId/automations`，支持列表（`q/status/needs_attention/cursor/limit`）、创建、详情、`PUT /:id/spec`、`POST /:id/:action`（pause/resume/enable/cancel）、删除、`POST /:id/runs`、`GET /:id/runs`、`schedule-preview`、`target-titles`。
2. Chat 伴随面：`/v1/chats/:chatId/automations`、`/messages/:messageId`、`/read`、`/proposals/:proposalId`、`/proposals/:proposalId/confirm`，用于 Chat 内摘要、未读游标和 AI Proposal 确认，不是第二套 CRUD。
3. 用户通知设置：`/v1/users/me/automations/notification-settings`，字段包括 `push_enabled`、`email_enabled`、`version`，写操作带 ETag/`If-Match`。

页面状态与交互还包括：`[代码确认]`

- URL 状态：`?automation=<id>`、`&edit=1`、`&notifications=1`、`&workspace=<id>`。
- 筛选：All、Enabled/Active、Needs attention、Paused；列表响应带 `counts`。
- 搜索框 placeholder 为 `Search automations`，300ms 防抖；空态区分“无 Automation”和“没有匹配搜索/筛选”。
- Create 分两种：`Use Atoms to create`（带引导 Prompt 跳 Dashboard/Chat）与 `Manual setup`（直接打开编辑器）。
- 编辑器字段：Name（1–512）、Task（1–20,000）、Schedule（Daily/Every weekday/Weekly/Custom/Hourly/Monthly/Yearly、interval、weekdays、timezone、Preview schedule）、Runs in（Create a new chat / Use an existing chat）、Notification scope。
- Run 状态：Queued、Running、WaitingForReply、Completed、Failed、Canceled；Run 可通过 `automationMessage` / `automationQueue` 深链回到 Chat。

### my-atoms 建议实现

- **P1 轻量版**：`/automations` 推荐模板 + 列表/筛选/搜索 + 本地 `Automation`/`AutomationRun` 表；创建 Drawer 支持名称、Task、Manual/Daily/Weekly 触发器和目标 Project。
- “Run once”由服务端确定性生成一条模拟 `AutomationRun` 和 Brief 结果；Daily/Weekly 只保存计划配置，不运行真实调度器，UI 明确标注 simulator。
- 详情 Drawer 展示 Schedule、Target Project、Next run（模拟计算）、Run history、Pause/Resume/Delete；所有变更写入 SQLite，刷新保留。
- Chat 级 Proposal、`WaitingForReply`、真实 cron、Webhook、外部抓取、邮件/Push、ETag 并发和跨用户通知列入 P2。
- 笔试主流程时间不足时，该页面可以是高保真静态/本地状态页，但每个按钮必须有反馈（例如打开配置 Drawer 或显示“Demo simulator run created”），不能留下死按钮。

## 5.5 `/settings/account`：设置信息架构

设置页左侧不是单一 Account 表单，而是分组 Shell。查询参数 `?settings=` 决定右侧分区。`[实测]`

| 分组 | 导航项 | Query 值 / 路由线索 | 实测主要内容 | my-atoms 优先级 |
|---|---|---|---|---|
| Workspace | Workspace settings | `settings=workspaceGeneral`；另有 `/settings/workspace` | Workspace avatar、Name（22/100）、Description（0/500）、Cancel/Update；只读走查未保存。 | P1 本地表单 |
| Workspace | Members | `settings=people` | 邀请成员、添加邮箱输入、Invite 按钮；说明成员可协作所有项目并共享 Credits。 | P2 模拟成员列表 |
| Workspace | Connectors | `settings=connectors` | 搜索框；GitHub、Supabase、Stripe、GA4、GSC、Google Ads，以及 Asana、Box、Dropbox、Todoist、Linear 等；Connect/Open 按钮。 | P1 静态集成目录 |
| Account | Your account | `settings=profile` | Language、Profile 公开页链接、Profile Picture、Username、Email Address 等。 | P1 本地 Profile |
| Account | Preferences | `settings=globalControl` | 默认项目访问权限（实测为 Public）、Credit Balance Reminder、Generation Completed Sound、首次构建/每次构建/Off 单选项、External Notifications、Remove Atoms Badge 等。 | P2 偏好表单 |
| Usage | Build credits | `settings=buildCredits` | Credit usage、Workspace 筛选、Refresh、Per user/Per project Tab、搜索；当时显示 Loading。 | P2 静态用量 |
| Usage | Cloud & AI | `settings=cloudAiBalance` | Cloud & AI Balance、Top-up、Transaction/Invoice、Workspace/Project 筛选、Cloud Usage/AI Usage 表格、余额不足可能暂停项目的提示。 | P2 静态钱包 |
| Usage | Billing | `settings=plan` | Free/Basic/Pro/Max/Enterprise、月付/年付、折扣、Credits、套餐能力、Manage Billing、Payment Tab。 | 不接支付；可做只读套餐对比 |
| Usage | Disk space | `settings=diskSpace` | Storage 用量（实测账号为 0 KB / 2.00 GB）、Add Storage、Workspace 筛选、项目搜索/选择、All Projects。 | P2 本地存储统计 |

设置页顶部还包含：

- `Back` 返回。
- `Settings` H1。
- Workspace switcher。`[实测]`

Demo 建议：

- P1 至少实现 `/settings/account?settings=profile|globalControl|workspaceGeneral|people|connectors` 的导航、表单态和本地保存（可存后端 `DemoSettings` 或 `localStorage`）。
- Build Credits/Cloud/Billing/Disk 可用原创假数据展示产品 IA，但页面需标注 “Demo mock data”。
- 不复制真实套餐价格、促销倒计时或品牌资产；可使用“Free / Maker / Team”等原创简化方案。

---

## 6. Project Workbench：真实 Atoms 核心工作台

> 安全边界：首轮走查时未获授权创建项目或消耗 Credits，工作台细节主要来自 Help Center 与公开 Bundle，标记为 `[帮助文档]` / `[代码确认]` / `[待验证]`。第二轮用户提供了已登录 Dev Mode 的本地截图作为 `[实测·二轮截图]` 证据；本文只抽象记录通用布局、控件和交互状态，不复制真实 Chat ID、Atoms 子域名、账号显示名、头像、私有项目名、截图原文件或其中可能出现的项目内容，也未代替用户在真实 Atoms 编辑器中执行写操作。

### 6.0 二轮 Dev Mode 截图补充（脱敏抽象）

第二轮截图显示真实工作台在一个已有项目中进入高密度 Dev Mode，地址形态为 `/chat/:chatId?block=Editor`（文档中一律使用占位 ID）。可确认的产品事实包括：

- 顶部是密集 Project Toolbar：项目/菜单、可编辑项目名、History 入口、Preview/Code/Files/Data/Charts/History/Publish/Security/More 等工具簇、版本/只读状态、Follow/Following agents、用量/额度状态、Share/Upgrade/Publish。`[实测·二轮截图]`
- 中央可在浏览器式 Preview 与 IDE 式 Code 工作区之间切换；Preview 工具栏包含设备宽度、刷新、Home/页面选择、外部打开等。`[实测·二轮截图]`
- Code 模式包含左侧文件树、搜索/过滤、文件 Tab、行号与只读代码视图、复制、空状态和 Export Project；截图中的真实导入项目文件/私有路径不应复制到 my-atoms 文档或仓库。`[实测·二轮截图]`
- 左侧 Chat/Working Process 展示 Processed Steps、当前 Agent/thinking 状态、耗时、工具调用卡、复制/更多/Feedback；Question Card 有单选项、Submit 和提交后的只读 answered 状态。`[实测·二轮截图]`
- 运行中消息进入底部 Queue Dock：队列数量、折叠/关闭、Pause/Resume、拖拽手柄、单条编辑/删除/发送/返回等操作；它是持久化 Prompt Queue 的 UI，而不只是本地输入框状态。`[实测·二轮截图]` `[代码确认]`
- Publish 可表现为紧凑 Popover：未发布状态、Website URL/Slug、Add domain、Settings、安全/检查信息和 Publish 主按钮；完整设置可进入 Modal/面板。`[实测·二轮截图]`
- Visual Editor 可在 Preview 中点选元素，出现 outline/标签和浮动样式 Popover，包含 Ask Atoms to change、圆角、Item Flow、背景、阴影等；底部有多选提示和 Exit。`[实测·二轮截图]`
- History 以左侧 Drawer/版本列表呈现：缩略图、标题、描述、时间、Tag、分享/比较/恢复等操作；版本描述/AI 总结是 my-atoms 要强化的扩展点，不应倒推为截图中所有字段均已由 Atoms 提供。`[实测·二轮截图]`

my-atoms v1.2 的落地分级以 [`08-v1.2-provider-multiagent-devmode.md`](./08-v1.2-provider-multiagent-devmode.md) 为准：基础 Queue/Question/Code/History/Publish Popover/Working Process 进入 P0；完整拖拽排序、内联编辑、ZIP、Visual Editor 多选和高级样式进入 P1；真实任意代码工程沙箱、终端和在线构建仍为 P2/非目标。

### 6.1 路由与顶层结构

- 真实项目主路由是 `/chat/:chatId`（文档使用占位 ID，不记录真实 Chat ID），组件为 `_chatId_-BGTeiCc6.js`，使用 `chat-auth` 中间件；二轮截图中的 `?block=Editor` 可定位到编辑器/Code 状态。`[代码确认]` `[实测·二轮截图]`
- 相关路由还包括 `/app/:chatId`、`/app-preview/:chatId`、`/share/:chatId/:versionId?`、`/admin/:chatId/:versionId?`。`[代码确认]`
- Help Center 与二轮截图共同显示桌面工作台大致为：高密度顶部 Project Toolbar，左侧 Project Chat/Agent 活动，中央 Preview 或 Code 工作区；History 常用 Drawer，Share/Publish 使用 Popover/Modal，Data/Charts/Security/More 通过顶部工具簇进入。`[帮助文档]` `[实测·二轮截图]`

Demo 的 canonical 路由为 `/projects/:projectId`，同时提供 `/chat/:projectId` 兼容别名，将 `block=Editor|Preview|History|Data` 映射到 `?panel=code|preview|versions|data&drawer=history`。布局可采用更适合评审的三栏增强形态：

```text
TopBar：Logo / 项目名 / History / Preview|Code|Data|Charts / Follow / Provider Status / Share / Upgrade(Demo) / Publish
Left：Chat + Working Process + Questions + Queue Dock + Agent/Tool/Version Cards
Center：Preview Toolbar + AppRuntime Canvas 或 Code Workspace
Right/Drawer：Build | Data | Design | History/Versions | Publish Popover/Modal（可折叠）
```

必须在文档和 README 中说明：**右侧固定 Inspector 是 Demo 为提升可发现性做的聚合设计，History Drawer/Publish Popover/Code 中央工作区参考二轮截图的信息架构，但不声称像素级复刻或实现了 Atoms 私有前端协议。**

### 6.2 顶部 Project Toolbar

Help Center/公开文档中出现的主要入口：`[帮助文档]`

- Project menu：Back to Dashboard、Project settings、Rename、Remix this project 等。
- 视图/Tab：`Overview`、`Code`、`Preview`。
- `More` 菜单。
- `Share`：项目协作/分享权限。
- `Publish`：访客可访问的部署/发布流程。
- Preview 工具栏：设备切换、Refresh、Home、页面选择、Open in New Tab、Console。

Demo 对应（v1.2 按二轮截图提高保真度）：

- 顶部保留返回 `/dashboard`、可编辑项目名、History 时钟入口、Run/保存状态、当前版本、Follow/Following、Provider/Token/离线状态、Share 与 Publish。
- 工具簇提供 Preview、Code、Files/Export、Data、Charts、History、Publish/Security、More；未实现项进入 More 的明确 Roadmap/禁用提示，不保留无反馈死按钮。
- 中央默认 Preview；Code 作为中央工作区切换，包含文件树、搜索、Tabs 和只读代码，而不是挤在窄右栏。
- Publish 优先使用 Popover（状态、Slug/Website URL、Add domain 禁用说明、Settings、真实 checks、Publish/Update），完整字段进入 Modal/Publish Tab；文案必须区分 Studio 编辑链接和公开访问链接。
- 真实 Atoms 的 Credits/Upgrade 数据不复制；Demo 用 Provider、Token、限流和离线模式状态条替代，并标注 Demo quota/无真实计费。

### 6.3 Chat、Agent 与消息卡片

#### Agent 团队

Help Center 中出现的角色：`[帮助文档]`

| 角色 | 主要职责 | Demo 处理 |
|---|---|---|
| Mike | Team Leader，理解需求、形成 Brief、协调和分配任务、关键节点确认。 | 编排事件中的 leader 角色。 |
| Emma | Product Manager，范围、用户故事、页面/功能规格、问题澄清。 | 生成 Plan/Brief 事件。 |
| Bob | Architect，架构、数据模型、技术方案。 | 生成实体/页面/区块方案。 |
| Alex | Engineer，编码、修改、测试、部署等执行。 | 生成/修补 AppSpec 与工具事件。 |
| David | Data Analyst，数据分析与数据相关任务。 | P1 可生成统计/图表描述。 |
| Iris | Deep Researcher，深度研究。 | P2/可选 LLM。 |
| Sarah | SEO Agent。 | P2 发布 SEO 字段。 |
| Adrian | Ads Agent。 | P2，不进入核心 Demo。 |

#### 消息与卡片类型

Bundle/Help 显示的关键交互对象：`[代码确认]` `[帮助文档]`

- 用户消息、Agent 文本消息、系统消息。
- Brief Card：需求理解摘要。
- Question Card：Agent 向用户提出澄清问题；对应 `/v1/chats/:chatId/submit-questions`。`[代码确认]`
- Plan Card 与 Approve/Decline：对应 `/approve-plan`、`/decline-plan`、`/plan-draft`。`[代码确认]`
- Activity Card：例如 `Processed N steps`，可展开步骤过程。`[帮助文档]`
- Tool Card：Read/Write/Command/Image/Review 等工具调用摘要。`[帮助文档]`
- Version Card：生成结果和版本操作。`[帮助文档]`
- Issue Report：错误摘要、Resolve、日志、stack trace、系统信息、反馈。`[帮助文档]`
- Prompt Queue：忙时排队、编辑、删除、重排、暂停/恢复；API 字符串包含 `/prompt-queue`、`/send`、`/pause`、`/reorder`。`[代码确认]`
- 消息操作：Revert、Copy、Feedback、Edit、Retry；API 包含 `/messages/:messageId/edit`、`/retry`。`[代码确认]`
- Stop：停止当前运行，但保留已完成内容；Demo 应实现 Run cancel 标志和 SSE 终态。

### 6.4 Preview、Visual Editor 与 Console

Help Center 描述的 Preview 能力：`[帮助文档]`

- Desktop/Mobile 设备预览。
- 页面选择、刷新、回到 Home、新标签打开。
- Console/Terminal 类调试入口。
- Visual Editor：选择页面元素、编辑文本、调整主题、Pinned Draft slots；结构化编辑先作为本地 Draft，不会立即发送给 Agent，用户可显式提交。
- App Viewer 可能是独立的应用查看/移动预览形态。

Demo 对应（v1.2 按二轮截图调整）：

- P0：Desktop/Mobile 宽度切换、刷新、Home/页面选择、`/preview/:projectId` 新窗口/外部打开。
- P0/P1 Visual Editor：在自有 Runtime 中通过 `data-block-id`/`data-field-path` 做 Hover/Click 选择、outline/标签、浮动 Popover、圆角/Item Flow/背景/阴影等语义样式 Patch、`Ask AtomKit to change` 上下文和 Exit；多选/Cmd+Click、完整字号/间距/对齐面板可列为 P1，未实现时不显示对应提示。
- 样式变更走不可变 Spec 更新和防抖保存/版本流程，不直接修改 Runtime 组件内部 state；这与 Atoms 对真实代码项目的 Pinned Draft/Edit Session 不完全相同，README 应说明实现路径差异。
- P1/P2：Runtime Error Boundary 收集错误并显示简易 Console/错误面板；不实现真实浏览器终端、npm install 或任意代码构建。

### 6.5 Code、Files 与版本历史

#### Code & Files

Help Center/Bundle 线索：`[帮助文档]` `[代码确认]`

- 文件树、搜索、新建、上传、重命名、下载、删除。
- Diff、Submit all、Discard all。
- Download Project。
- 在 Chat 中用 `#file` 引用文件。
- Files API 字符串：`/v1/files/upload`、`/cdn-upload`、`/copy`、`/index`、`/project-export`、`/public-download`、`/workspace-assets`、`/v1/chat-files/:chatId/upload`、`/publish`。

Demo 不生成/执行任意真实工程代码，而是提供**可读派生工件**，并用高保真 Code 工作区还原截图中的 IDE 体验：

```text
app.spec.json
generated/content.site.ts
theme.css
database-schema.sql
api-contract.json
manifest.json
README.md
seed.json
```

Code 工作区 P0 支持可搜索文件树、文件 Tab/关闭、行号、语言高亮、面包屑、复制、未选择文件空状态和 JSON 工件导出；P1 支持 ZIP 导出以及 `app.spec.json`/`content.json` 的校验编辑。派生 TS/TSX 默认只读，不提供在线编译、终端、npm install 或文件系统上传。这能保留“代码/产物可见”的信任感，同时避免沙箱执行风险；文档应明确它不是 Atoms 真实 Edit Session 的兼容实现。

#### History / Versions

- 帮助中心区分 Message Timeline 与 Project History。`[帮助文档]`
- 版本相关 API：`/v1/chats/:chatId/versions`、`/versions/:versionId`、`/versions/:version/forks`、`/versions/:version/restore`、`/builds`、`/builds/status`、`/builds/artifacts`。`[代码确认]`
- 支持 Load preview、Restore、Restore to this version、Remix this version；Restore 通常是非破坏式并可能涉及数据库同步提示。`[帮助文档]`

Demo 对应（v1.2 扩展为 History Drawer + AI 变更摘要）：

- `AppVersion` 不可变；Restore = 复制旧 Spec 为新版本，不删除历史；当前版本不显示 Restore 或显示 Current。
- History Drawer 宽度约 360–420px，包含 History/Versions、缩略图占位、版本号/Tag、标题、描述、AI Summary/Highlights、创建者（Demo User 或 Agent 角色）、绝对/相对时间、分享/比较/预览/恢复。
- 每次创建版本立即由 `diffAppSpec` 生成确定性标题、描述、`changeSummaryJson.highlights` 和 `summaryStatus='ready'`；Provider 可用时异步生成 AI Summary，并通过 `version.summary.updated`/Query invalidation 更新。AI 失败只把 `summaryStatus` 标为 `failed/skipped`，不阻断版本。
- 来源枚举包括 initial/import/chat/theme/restore/remix/manual；Restore 产生 `source=restore` 新版本和说明，不改变 PublishedSite 指针直到 Update。
- 明确区分 Working Draft、Latest Saved Version、Published Version；预览历史版本时显示只读警示条和 Back to latest。
- “AI 总结变更内容”是 my-atoms 的扩展能力，提交时应表述为自研 Diff + 可选模型摘要，不声称该具体 AI Summary 字段是从截图中验证到的 Atoms 功能。

### 6.6 Share、Publish、Domains 与 Remix

#### Share 与 Publish 的区别

- **Share Project** 偏向项目协作、访问权限、Public/Private、Public Remix 权限。`[帮助文档]`
- **Publish Project** 生成访客访问的网站/应用 URL，管理线上版本、暂停/下线和域名。`[帮助文档]`

Bundle 中相关接口：`[代码确认]`

```text
/v1/chats/:chatId/deployment
/v1/chats/:chatId/preview-ticket
/v1/chats/:chatId/builds
/v1/chats/:chatId/builds/status
/v1/chats/:chatId/builds/artifacts
/v1/domain/bind
/v1/domain/list
/v1/domain/pool
/v1/domain/switch
/v1/domain/token
/v1/domains/quota
/v1/deployments/check
/v1/deployments/subdomain/suggest
/v1/public/chats/:chatId/versions/:version/forks
```

#### 公开 URL/域名形态

Bundle 和实测公开作品中出现过多代域名/环境：`[代码确认]` `[实测]`

```text
https://<numeric-project-id>-<hash>-<N>-v<version>.app.atoms.dev
https://<numeric-project-id>-<hash>--latest.app.atoms.dev
https://<subdomain>.atoms.world
https://<subdomain>.pub.atoms.world/
```

因此文档不应声称 Atoms 只有一个固定发布后缀；应表述为“不同时间/环境/版本可能使用 `app.atoms.dev`、`atoms.world` 或 `pub.atoms.world` 等域名”。

Demo 使用简单稳定路径：

```text
/p/:slug
```

生产部署由 Railway/Render/Fly 等平台提供 HTTPS 域名；若后续绑定自定义域名，再增加 Domain 模型和验证流程。

#### Publish 状态

Help Center/产品语义支持：`[帮助文档]`

- Live：线上可访问。
- Paused：暂停访问/运行，通常与 Cloud 余额或手动暂停有关。
- Unpublished：已下线但项目和版本仍保留。
- 后续编辑不会自动上线，需要显式 Update/Publish。

Demo `PublishedSite.status` 使用 `live | paused | unpublished`，P0 至少实现 `live/unpublished`；Paused 可作为演示状态或 P1。

#### Remix

- Remix 可从公开项目、当前版本或历史版本创建独立副本。`[帮助文档]`
- 若源项目包含数据库、后端或集成，需要关注是否复制数据、环境差异和集成连接。`[帮助文档]`
- Public API 中存在 versions forks 字符串，与复制/Fork 语义一致。`[代码确认]`

Demo Remix 复制：

- 已发布 `AppVersion.specJson`。
- 可选 Seed/业务记录（P0 可复制示例数据或只复制 Spec；建议默认复制少量 seed，不复制敏感数据）。
- `sourceProjectId/sourceVersionId`。
- 新的随机 Slug 留空，由用户后续 Publish。
- 不复制源项目的密钥、第三方连接、账单或域名。

### 6.7 Atoms Cloud、Data 与 Connectors

#### Data / Cloud

Help Center 显示 Atoms Cloud 包含：`[帮助文档]`

- Database：表、行、Schema、字段类型、主键、必填、唯一、默认值、搜索/筛选/分页、CSV 导入导出、开发/生产环境。
- Authentication：应用终端用户认证。
- App Storage：文件/对象存储。
- Keys & Secrets：环境变量和密钥。
- Use AI in your app：给生成应用接入 AI 能力。
- AI and Cloud Wallet：发布应用运行所需云资源余额。
- Emails、Jobs 等后端能力。

Bundle 接口字符串覆盖：`[代码确认]`

```text
/v1/chats/:chatId/database
/v1/chats/:chatId/database/connection-strings
/v1/chats/:chatId/database/environments
/v1/chats/:chatId/database/mode
/v1/chats/:chatId/database/:dbId/backups
/v1/chats/:chatId/storage/buckets
/v1/chats/:chatId/storage/buckets/:bucketId/objects
/v1/chats/:chatId/kvs/config
/v1/chats/:chatId/kvs/keys
/v1/chats/:chatId/kvs/rollout
```

Demo 简化为：

- `EntityRecord` JSON 表 + 共享 Zod 字段校验。
- 单一 SQLite 环境，不区分 Dev/Prod。
- Data Studio 可浏览/新增/编辑/删除记录。
- 不提供任意 DDL、真实连接字符串、备份下载、对象存储或密钥管理。

#### Connectors / Integrations

实测 Connectors 页包含：`[实测]`

- 搜索 Connector。
- GitHub：管理仓库、代码、Issue/Workflow，部分描述提到 MCP。
- Supabase：数据库和后端服务。
- Stripe：支付和账单。
- Google Analytics 4、Google Search Console、Google Ads。
- Asana、Box、Dropbox、Todoist、Linear 等。

Bundle 中还有：`[代码确认]`

```text
/v1/github/account
/v1/chats/:chatId/github/repos
/v1/chats/:chatId/github/repos/branches
/v1/chats/:chatId/github/repos/branches/switch
/v1/chats/:chatId/github/repos/pull
/v1/chats/:chatId/github/repos/push
/v1/supabase/connect
/v1/stripe/connect
/v2/connectors/...
/v1/mcp/managed/...
/v1/growth/ga4/...
/v1/growth/gsc/...
/v1/google-ads/...
```

Demo 只做静态 Connector 目录和 Provider Port；不要在笔试时间内实现真实 OAuth、密钥保管或第三方 API 操作。

---

## 7. 公开前端 Bundle 与 API 面清单

### 7.1 技术栈与前端结构

- Nuxt 构建，构建 ID 曾出现在未登录 HTML 中；本文不复制该 ID。`[代码确认]`
- 生产资源位于公开 CDN 的 `/nuxt-mgx/prod/assets/` 路径，chunk 文件名带 hash。`[代码确认]`
- Bundle 中可识别 Vue Router 路由 record、Pinia store 特征、Naive UI 组件、Axios 客户端和动态 `import()` chunk 映射。`[代码确认]`
- 路由支持 `/:lang(...)` 前缀，说明国际化是路由层一等能力；中文语言包 chunk 约 1.2 MB，覆盖大量产品词条。`[代码确认]`
- 深度扫描主 Bundle 后确认主实时通道是 **socket.io**：客户端使用 `io('/', { transports:['websocket'], path:'/socket.io', ... })`，进入 Studio 时 `emit('join_chat', {chat_id})`，断线重连后重新 join 房间；业务事件包括 `msg:create`、`msg:update`、`version:create/complete`、`build:*`、`chat:update/deploy`、`prompt_queue:update`、`plan:update`、`security_scan:update_status` 等。`[代码确认]`
- `/api/v1/events` 在该版本 Bundle 中的唯一用途是 `navigator.sendBeacon('/api/v1/events', ...)` 遥测上报，**不是 Chat SSE 流**；全量产物中唯一明显的 `new EventSource` 属于第三方 Gist in-app messaging SDK，与 Atoms Chat 无关。`[代码确认]`
- `/nodeapi/socket-lane` 是多泳道路由配置线索，但当前静态代码显示它在特定测试域名门控下请求；生产是否启用、服务端如何握手仍 `[待验证]`。`[代码确认]` `[待验证]`
- 因此本 Demo 选择更简单的 SSE + 内存 EventBus 是**自研实现取舍**，不能表述为“Atoms 官方使用 SSE”；若未来追求更高保真，可增加 socket.io 适配层，但对笔试主闭环没有必要。

### 7.2 主要 API 命名空间

以下均为 Bundle 中的**端点字符串线索**，不是已用有效登录态调用验证的可用 API 清单；实际前缀、鉴权和版本组合以运行时网络请求为准。`[代码确认]`

#### 认证、配置、国际化与实时

```text
/api/v1/events                         # 深度 Bundle 扫描显示为 sendBeacon 遥测端点，不是 Chat SSE
/api/v1/auth/token/exchange
/nodeapi/config/web
/nodeapi/socket-lane
/nodeapi/prompts
/nodeapi/i18n/${locale}
/nodeapi/config-set/ai-capability-library-v2/${id}
/nodeapi/config-set/ugw-connectors/${id}
/nodeapi/connectors/catalog-visibility
```

#### Chat / Message / Plan / Queue

```text
/v1/chats
/v1/chats/profile
/v1/chats/greeting
/v1/chats/${chatId}
/v1/chats/${chatId}/messages
/v1/chats/${chatId}/messages/${messageId}/edit
/v1/chats/${chatId}/messages/${messageId}/retry
/v1/chats/${chatId}/messages/search
/v1/chats/${chatId}/user-messages
/v1/chats/${chatId}/approve-plan
/v1/chats/${chatId}/decline-plan
/v1/chats/${chatId}/submit-questions
/v1/chats/${chatId}/plan-draft
/v1/chats/${chatId}/prompt-queue
/v1/chats/${chatId}/prompt-queue/${queueId}
/v1/chats/${chatId}/prompt-queue/${queueId}/send
/v1/chats/${chatId}/prompt-queue/pause
/v1/chats/${chatId}/prompt-queue/reorder
```

#### 版本、构建、部署、预览与运行状态

```text
/v1/chats/${chatId}/versions
/v1/chats/${chatId}/versions/${versionId}
/v1/chats/${chatId}/versions/${version}/forks
/v1/chats/${chatId}/versions/${version}/restore
/v1/chats/${chatId}/builds
/v1/chats/${chatId}/builds/status
/v1/chats/${chatId}/builds/artifacts
/v1/chats/${chatId}/deployment
/v1/chats/${chatId}/edit-session
/v1/chats/${chatId}/edit-session/commit
/v1/chats/${chatId}/round-state
/v1/chats/${chatId}/overview
/v1/chats/${chatId}/preview-ticket
/v1/chats/${chatId}/block-timelines
/v1/chats/${chatId}/action-datas/${uuid}
```

#### 项目数据、文件、资产与安全

```text
/v1/chats/${chatId}/database
/v1/chats/${chatId}/database/connection-strings
/v1/chats/${chatId}/database/environments
/v1/chats/${chatId}/database/mode
/v1/chats/${chatId}/database/${dbId}/backups
/v1/chats/${chatId}/storage/buckets
/v1/chats/${chatId}/storage/buckets/${bucketId}/objects
/v1/chats/${chatId}/kvs/config
/v1/chats/${chatId}/kvs/keys
/v1/chats/${chatId}/kvs/rollout
/v1/chats/${chatId}/assets
/v1/chats/${chatId}/auto-fill-template
/v1/chats/${chatId}/likes
/v1/chats/${chatId}/errors
/v1/chats/${chatId}/goal
/v1/chats/${chatId}/goal/control
/v1/chats/${chatId}/security-scan-tasks
```

#### 成员、访问、邀请与 GitHub

```text
/v1/chats/${chatId}/members
/v1/chats/${chatId}/access
/v1/chats/${chatId}/project-invitations
/v1/chats/${chatId}/github/repos
/v1/chats/${chatId}/github/repos/branches
/v1/chats/${chatId}/github/repos/branches/switch
/v1/chats/${chatId}/github/repos/pull
/v1/chats/${chatId}/github/repos/push
```

#### 公共 Discover / Share / Template / Visit

```text
/v1/public/chats
/v1/public/chat/ids
/v1/public/chats/${chatId}
/v1/public/chats/${chatId}/metadata
/v1/public/chats/${chatId}/versions
/v1/public/chats/${chatId}/versions/${versionId}
/v1/public/chats/${chatId}/versions/${version}/forks
/v1/public/chats/${chatId}/visit
/v1/public/chats/${chatId}/visitor
/v1/public/chats/visit-batch
/v1/public/apps/${appId}/builds
/v1/public/apps/${appId}/builds/latest
/v1/public/domains
/v1/public/tags
/v1/public/template-scenes
/v1/public/template-scenes/templates
/v1/public/template-scenes/relations
/v1/public/users/${userId}/profile/info
/v1/public/users/${userId}/profile/stats
/v1/public/workspace-invitations/${token}/accept
```

#### Workspace 与 Automation

```text
/v1/workspaces
/v1/workspaces/${workspaceId}
/v1/workspaces/${workspaceId}/switch
/v1/workspaces/${workspaceId}/members
/v1/workspaces/${workspaceId}/invitations
/v1/workspaces/${workspaceId}/roles
/v1/workspaces/${workspaceId}/leave
/v1/workspaces/${workspaceId}/deletion
/v1/workspaces/${workspaceId}/rbac/batch-check
/v1/workspaces/${workspaceId}/automations
/v1/workspaces/${workspaceId}/automations/${automationId}
/v1/workspaces/${workspaceId}/automations/${automationId}/runs
/v1/workspaces/${workspaceId}/chat-summaries
/v1/chats/${chatId}/automations
/v1/chats/${chatId}/automations/messages/${messageId}
/v1/chats/${chatId}/automations/read
/v1/chats/${chatId}/automations/proposals/${proposalId}
/v1/users/me/automations/notification-settings
```

#### 账单、Credits、钱包、套餐

```text
/v1/user/me
/v1/transaction/balance
/v1/transaction/payments
/v1/transaction/subscription
/v1/transaction/account-balance-history
/v1/transaction/redemption/codes
/v1/wallet/account/balance
/v1/wallet/account/chat-quota
/v1/wallet/account/usage/stats
/v1/wallet/config
/v1/wallet/topup/orders
/v1/plan/current
/v1/plan/change
/v1/plan/configs
/v1/plan/transitions
```

#### 文件、域名、部署、集成与增长

```text
/v1/files/upload
/v1/files/cdn-upload
/v1/files/copy
/v1/files/index
/v1/files/project-export
/v1/files/public-download
/v1/files/workspace-assets
/v1/chat-files/${chatId}/upload
/v1/chat-files/${chatId}/publish

/v1/domain/bind
/v1/domain/list
/v1/domain/pool
/v1/domain/switch
/v1/domain/token
/v1/domains/quota
/v1/deployments/check
/v1/deployments/subdomain/suggest

/v1/github/account
/v1/supabase/connect
/v1/stripe/connect
/v2/connectors/...
/v1/mcp/managed/...
/v1/growth/ga4/...
/v1/growth/gsc/...
/v1/google-ads/...
```

### 7.3 从 API 面反推的产品状态机

Bundle 中的端点与 Help 文档共同支持以下状态/资源分离：

```text
Chat/Project
  ├── Message[]
  ├── AgentRun / Events / Queue
  ├── Plan / Question / Approval
  ├── Version[] → Build[] → Artifact[]
  ├── EditSession / RoundState
  ├── Database / Storage / KV / Assets / Secrets
  ├── Deployment / PreviewTicket / Domain
  ├── Members / Access / Invitations
  ├── Automation[] → Run[] / Proposal
  └── PublicChat → Visit / Visitor / PublishedVersion / Fork
```

my-atoms 不需要实现这些表的全部，但命名上应保留 Project、Message、Run、Event、Version、PublishedSite、Record、Remix 来源等核心概念，方便未来扩展。

---

## 8. 功能到 Demo 优先级矩阵

| Atoms 能力 | 证据 | 笔试 Demo 建议 | 优先级 | 理由/实现边界 |
|---|---|---|---|---|
| 未登录也可进入 Demo Dashboard | 真实 Atoms 需认证；Demo 要求免注册 | `/` 重定向 `/dashboard`，浏览器本地匿名 Workspace | **P0** | 评审路径最短；明确不是真实鉴权。 |
| Dashboard App Shell 与 Composer | `[实测]` `[代码确认]` | React AppShell + SideNav + Composer + 模式/示例 | **P0** | 第一印象和 Atoms-like 信息架构核心。 |
| 示例 Prompt / 模板起点 | `[实测]` `[帮助文档]` | 7 个确定性模板与示例 Chip | **P0** | 降低空输入不确定性，保证生成成功率。 |
| Agent 过程事件 | `[帮助文档]` `[代码确认]` | Run/Event + SSE + 回放 | **P0** | 考试核心“Agent-driven generation”。 |
| AppSpec 校验与通用 Runtime | 本设计核心裁剪 | Zod + Block Registry + CRUD | **P0** | 稳定性、可测试性、真实交互和持久化。 |
| SQLite 数据持久化 | 对应 Atoms Cloud Data 的简化 | Prisma + `EntityRecord` + Volume | **P0** | 证明不是纯前端 PoC。 |
| Studio Chat + Preview | `[帮助文档]` `[代码确认]` | 左 Chat、中 Preview、右 Inspector | **P0** | 主流程工作台。 |
| 版本、恢复、工作稿/线上分离 | `[帮助文档]` `[代码确认]` | `AppVersion` 不可变 + Restore 新版本 | **P0** | 高价值、可演示的工程能力。 |
| Publish + 公开 `/p/:slug` | `[帮助文档]` `[代码确认]` | `PublishedSite` + 静态托管 API | **P0** | 满足在线 URL 和访客测试。 |
| Remix + Discover | `[帮助文档]` `[实测]` | 复制 Spec/Seed + 画廊 | **P0** | 形成生成—发布—再创作闭环和差异化。 |
| `/my-projects` 列表 | `[实测]` `[代码确认]` | All/Starred、Star、卡片菜单、Show More、空态、打开 | **P0** | 页内搜索、Folder、排序/视图切换为 P1 Demo 增强；真实搜索历史弹窗和侧栏 Folder 不等同于页面原生控件。 |
| `/templates` 画廊 | `[实测]` | 静态模板目录 + 使用模板 | **P0** | 可复用 Generator 模板。 |
| `/discover` 画廊 | `[实测]` | 从 PublishedSite 查询 | **P0** | Remix 入口和平台感。 |
| `/automations` | `[实测]` | 推荐模板 + 本地模拟 Run | **P1** | 是 Atoms 差异化能力，但不参与核心生成闭环；可用小而完整的 Simulator 做亮点。 |
| `/settings/account` 导航 | `[实测]` | 静态/本地设置 Shell | **P1** | 提高还原度；表单可本地保存，不接支付/OAuth。 |
| Discover/Template 详情页 | `[实测]` `[代码确认]` | `/discover/:cat/:slug`、`/templates/:cat/:slug` | **P1** | 若时间不足，卡片直接进公开应用或模板确认框。 |
| Data Studio | `[帮助文档]` | 记录表格、筛选、编辑、删除 | **P1** | 与 Runtime 复用 API，成本可控且增强“真可用”。 |
| Visual Editor / 浮动样式 Popover | `[帮助文档]` `[实测·二轮截图]` | Runtime 元素选择、圆角/Flow/背景/阴影、Ask context、Exit；多选/高级属性 P1 | **P0/P1** | 自有 DOM 与 Spec Patch 成本可控；不做真实代码 Pinned Draft 兼容。 |
| Code 工作区/文件搜索/Tab/导出 | `[帮助文档]` `[代码确认]` `[实测·二轮截图]` | 文件树、搜索、Tabs、只读高亮、复制、JSON 导出；ZIP/JSON 编辑 P1 | **P0** | 高可见 Dev Mode 保真项；派生工件避免沙箱风险。 |
| History Drawer / 版本描述 / AI Summary | `[帮助文档]` `[实测·二轮截图]` | Drawer 版本卡、确定性 Diff 描述、异步 AI 摘要、非破坏 Restore | **P0** | 既是截图保真点，也是考试要求的扩展能力；AI 失败可降级。 |
| Question / Queue Dock / Stop / Retry | `[帮助文档]` `[代码确认]` `[实测·二轮截图]` | Question 持久化与只读恢复、Queue 基础持久化/删除/自动排空、Stop；拖拽/内联编辑/Pause/Send now/Retry 增强 P1 | **P0/P1** | Queue/Question 是二轮截图中的高频可见交互；完整拖拽和重排可分级。 |
| Plan Approval | `[帮助文档]` `[代码确认]` | Plan 信息卡或阻塞审批 | **P1** | Build 主路径不应被审批卡住；保留 `awaiting_approval` 扩展。 |
| Publish Popover / 真实 checks | `[实测·二轮截图]` | 紧凑状态/Slug/Add domain 禁用/Settings/检查/Publish | **P0** | 替代伪造安全扫描；完整 Modal 承载复杂字段。 |
| Follow/Following agents / Provider Status / Usage strip | `[实测·二轮截图]` | Follow 前端偏好、Provider/Token/离线状态、无真实 Credits | **P0/P1** | 提高顶栏还原度；用量条必须诚实标注为 Demo/Provider token 而非 Atoms Credits。 |
| 访问统计、Save/Like | `[实测]` `[代码确认]` | View/Remix Count，Like 可 P2 | **P1/P2** | View/Remix 成本低；登录态 Save 不做。 |
| 真实认证/Workspace 成员/RBAC | `[帮助文档]` `[代码确认]` | 不实现 | **P2** | 与“免注册评审”冲突，且不是核心考察点。 |
| Credits/Wallet/Billing/Stripe | `[实测]` `[代码确认]` | 静态 mock，不接支付 | **P2** | 非主流程，资金/合规风险高。 |
| 真实 Cloud DB/Auth/Storage/Secrets | `[帮助文档]` `[代码确认]` | SQLite + JSON Record 替代 | **P2** | 完整云后端超出 6–8h Demo 范围。 |
| 任意代码生成/构建沙箱 | Atoms 真实代码/构建能力 `[帮助文档]` | 受控 AppSpec + Runtime | **明确裁剪** | 安全、稳定、部署和时间约束。 |
| 自定义域名/SSL/边缘部署 | `[帮助文档]` `[代码确认]` | 平台默认 HTTPS 域名 + `/p/:slug` | **P2** | 部署平台已提供公网访问。 |
| GitHub/Supabase/Stripe/Google/MCP OAuth | `[实测]` `[代码确认]` | 静态 Connector 目录/Provider Port | **P2** | 真实 OAuth 和密钥管理不适合笔试 Demo。 |
| Slides/Video/Game 生成器 | `[实测]` `[帮助文档]` | 入口禁用或仅模板分类 | **P2** | 多模态范围爆炸；Game 可用静态示例链接但不做生成。 |
| SEO/Ads/Research Agent | `[帮助文档]` | 发布标题/描述/SEO 字段；其余 P2 | **P2** | 与主闭环关系较弱。 |
| 移动端原生/桌面 App 下载 | `[代码确认]` | 响应式 Web + 移动预览 | **P2** | 不做打包分发。 |

---

## 9. 建议的 `my-atoms` 路由与前端模块

> 落地代码结构以 [`02-system-architecture.md`](./02-system-architecture.md) 的文件树和命名为 canonical；本节是按产品域组织的逻辑映射，部分组件/模块名（如 `ModeSelect` vs `BuildPlanModeSelect`、`publishing` vs `publish`、`PublishedAppPage` vs `PublicAppPage`）可在实现时合并或重命名，不应被视为第二套必须同时创建的目录。

### 9.1 路由设计

```text
/                                  重定向到 /dashboard
/dashboard                         App Shell + DashboardComposer + 底部 Gallery Tabs
/my-projects                       All/Starred + 搜索 + Folder/Recents（P1）
/discover                          已发布应用画廊
/discover/:category/:appSlug       Discover 详情（P1）
/templates                         模板画廊
/templates/:category/:templateId   模板详情（P1）
/automations                       推荐自动化 + 本地 Automation Runs（P1）
/settings/account                  设置 Shell，?settings=<section>
/projects/:projectId               Demo Studio canonical 路由
/chat/:projectId                   Atoms 风格兼容别名；?block=Editor|Preview|History|Data 映射到 panel/drawer
/preview/:projectId                无工作台外壳的工作稿 Runtime
/p/:slug                           已发布公开应用
/p/:slug?remix=1                   公开页触发 Remix 确认/直接复制
*                                  原创 404 页
```

查询状态建议：

```text
/dashboard?tab=discover|projects|templates&template=<id>
/my-projects?filter=all|starred[&q=&folderId=&sort=]  # 方括号内为 P1 Demo 增强参数
/settings/account?settings=profile|globalControl|buildCredits|cloudAiBalance|plan|diskSpace|workspaceGeneral|people|connectors
/projects/:projectId?run=<runId>&panel=build|preview|code|data|design|versions|publish&drawer=history&device=desktop|mobile&page=<pageId>&versionId=<versionId>
/chat/:projectId?block=Editor|Preview|History|Data  # 兼容别名，进入后替换/同步为 canonical query
```

### 9.2 前端组件划分

```text
apps/web/src
├── app/
│   ├── router.tsx
│   └── AppProviders.tsx
├── components/shell/
│   ├── AppShell.tsx
│   ├── SideNav.tsx
│   ├── WorkspaceSwitcherMock.tsx
│   ├── TopAccountBar.tsx
│   └── RequireDemoWorkspace.tsx
├── pages/dashboard/
│   ├── DashboardPage.tsx
│   ├── DashboardComposer.tsx
│   ├── ModeSelect.tsx
│   ├── DashboardTabs.tsx
│   └── PromptSuggestions.tsx
├── pages/projects/
│   ├── MyProjectsPage.tsx
│   ├── ProjectCard.tsx
│   ├── ProjectFilters.tsx
│   └── EmptyProjectsState.tsx
├── pages/gallery/
│   ├── DiscoverPage.tsx
│   ├── DiscoverDetailPage.tsx
│   ├── TemplatesPage.tsx
│   ├── TemplateDetailPage.tsx
│   └── GalleryCard.tsx
├── pages/automations/
│   ├── AutomationsPage.tsx
│   ├── AutomationTemplateCard.tsx
│   └── AutomationRunDrawer.tsx
├── pages/settings/
│   ├── SettingsPage.tsx
│   ├── SettingsNav.tsx
│   └── sections/*.tsx
├── pages/studio/
│   ├── StudioPage.tsx
│   ├── StudioTopBar.tsx
│   ├── chat/*              # MessageList、WorkingProcess、AgentTurnCard、ToolCallCard
│   ├── questions/*         # QuestionCard、InteractionAnswerState
│   ├── queue/*             # QueueDock、QueueItem、PauseResumeControl
│   ├── preview/*           # PreviewToolbar、DeviceSwitch、RuntimeCanvas、VisualEditorOverlay
│   ├── code/*              # CodeWorkspace、FileTree、CodeTabs、ReadOnlyCodeViewer、ExportMenu
│   ├── history/*           # HistoryDrawer、VersionCard、SummaryHighlights、RestoreDialog
│   ├── publish/*           # PublishPopover、PublishModal、PublishCheckList
│   └── inspector/*         # Build/Data/Design 等可折叠增强面板
├── runtime/
│   ├── AppRuntime.tsx
│   ├── BlockRegistry.tsx
│   ├── blocks/*
│   ├── fields/*
│   └── data/*
└── pages/public/
    ├── PublishedAppPage.tsx
    └── PublicAttributionBar.tsx
```

### 9.3 后端模块划分

```text
apps/server/src
├── modules/projects/       # Project CRUD、列表、Workspace/Folder/Star
├── modules/messages/       # Message 与编辑/重试、Feedback
├── modules/runs/           # Run、AgentEvent、SSE、Stop/Retry、Queue drain
├── modules/agents/         # Agent Definitions、Blackboard、Negotiation Engine、Tool Gateway、Brains
├── modules/providers/       # Provider Port/Registry、Ark/OpenAI-compatible/Deterministic、Credential Vault
├── modules/interactions/    # Question/Plan Interaction、答案恢复与状态约束
├── modules/queue/          # PromptQueueItem、排序、Pause/Resume、Send now
├── modules/generator/       # AppSpec Generator/Patcher、Version Diff、Summary Service、Artifact Builder
├── modules/spec/            # Zod schema 与语义校验（优先复用 packages/shared）
├── modules/versions/        # 不可变 Version、描述/AI Summary、Restore、Remix source
├── modules/files/           # 派生虚拟文件树、文件内容、JSON/ZIP Export
├── modules/records/         # EntityRecord 校验、查询、CRUD
├── modules/publishing/      # PublishedSite、Slug、发布检查、访问计数
├── modules/remix/           # 公开站点/版本复制
├── modules/templates/       # 静态模板目录与示例 Prompt
├── modules/automations/     # P1 本地 Automation/Run Simulator
├── modules/settings/       # Provider/Admin/Demo Settings
└── platform/                # db、http、errors、envelope、observability
```

---

## 10. 关键页面的验收点

### 10.1 Dashboard

- `/dashboard` 直接可访问，无需登录。
- 左侧导航可在 Dashboard、Projects、Discover、Automations、Settings 间往返，刷新保持路由。
- Composer 可输入、选择示例、提交并跳转 Studio。
- Dashboard 底部三个 Tab 有真实内容或明确空态；`View All` 进入对应路由。
- 窄屏（390px）下侧栏变为 Drawer 或底部导航，不出现横向页面滚动。

### 10.2 My Projects

- 新建项目后 `/my-projects` 能看到卡片，刷新服务端数据仍存在。
- All/Starred 过滤、搜索、打开、Star 更新有持久化反馈。
- 空态有 CTA；无结果与无项目是两种不同状态。
- 卡片菜单中的删除/重命名如实现，必须有确认、成功 Toast 和错误处理。

### 10.3 Discover / Templates

- `/discover` 只显示 `live + showInDiscover` 的站点。
- 未发布/已下线站点不出现在 Discover，但知道随机 Slug 的作者链接状态应友好提示。
- `/templates` 每个模板都能填入有效 Prompt 并成功生成对应 AppSpec，不能出现卡片可点但生成失败。
- Discover 卡片 Open 进入真实可用 `/p/:slug`，Remix 能复制到新项目。

### 10.4 Automations / Settings（若纳入 P1）

- 页面不是死视觉稿：推荐卡可打开详情/配置，启用后生成一条本地 Automation 与模拟 Run。
- Settings 导航与 Query 同步；表单有未保存/保存中/成功/失败状态。
- Mock 数据区域明确标注 Demo，不出现真实支付或真实连接外部账号。

### 10.5 Studio 与公开应用

- 生成期间可看到分步骤 Agent 事件，而不是只有全屏 spinner。
- 生成结束后 Canvas 中所有主 CTA、导航、表单、搜索/筛选可用。
- 新增记录后刷新仍在；服务重启后 SQLite Volume 中数据仍在。
- Chat 修改产生新版本；Restore 不删除历史。
- Publish 后 `/p/:slug` 可在无痕窗口访问并提交数据。
- 源项目继续修改不会自动改变已发布版本，只有 Update/Publish 后才变化。
- Remix 后的新项目与源应用数据/Spec 独立。

---

## 11. 与真实 Atoms 的诚实差距

最终 README、飞书提交说明和演示脚本应使用以下表述边界：

**可以说（必须以实际代码和测试为前提）：**

- “参考 Atoms 登录后产品的信息架构、二轮 Dev Mode 截图和核心交互，实现了一个免注册的 Atoms-like 应用生成 Demo。”
- “实现了受控 AppSpec 领域内的后端多 Agent 协商 Runtime：Mike/Emma/Bob/Alex 的消息、提案、批评、修订、仲裁/共识可持久化、SSE 推送并在刷新后恢复。”
- “配置 Ark/OpenAI-compatible Provider 后可由真实模型驱动 Agent Brain 和 AI 版本摘要；无 Key 或故障时 Auto 模式降级为走同一协议的离线规则 Agent，UI/API 会明确标注模式与原因。”
- “Agent/模型只能产出受 Zod 与语义校验的 AppSpec 或受控工具动作；生成应用由通用 AppRuntime 渲染，支持真实 CRUD 和 SQLite 持久化。”
- “支持版本描述、确定性 Diff、AI 变更摘要、非破坏 Restore、发布、公开访问、Remix 和 Discover 的端到端闭环。”
- “Dev Mode 提供 Code 只读工件、Preview 工具栏、Working Process、Questions、Queue Dock、History Drawer、Publish Popover 和基础 Visual Editor；未完成项在 README 中明确列出。”

**不应说：**

- “完整复刻 Atoms 全部功能、视觉资产或私有前端协议。”
- “实现了通用开放 Agent Harness、无边界自主协作或任意任务自我规划。”
- “离线 Rule Agent 的协议演练等于真实 LLM 自主协商；必须标明 `multi-agent-local/deterministic`。”
- “具备生产级多租户认证、权限隔离和安全性。”
- “可以在线生成、编译、运行任意生产代码或提供真实终端/沙箱。”
- “实现了 Atoms Cloud、真实计费、Credits、OAuth 集成、自定义域名/SSL 或真实 Automation 调度。”
- “所有 Bundle 中出现的 API 都已验证可用，或 Demo 使用了 Atoms 官方 SSE（真实产品线索更接近 socket.io）。”

---

## 12. 待验证清单与后续调研

以下事项受本次只读/不消耗 Credits 边界限制，建议在用户明确授权后再验证：

1. 二轮用户截图已补足 Dev Mode 视觉/交互证据；若后续获明确授权，再使用专门测试账号创建最小项目或在授权测试项目中记录 Network/socket.io 事件，避免继续使用含个人项目数据的会话做写操作。
2. 抓取 Dashboard Composer 提交时的真实请求 Payload、模式字段、Team/Plan 字段、幂等键和首条 Run 响应。
3. 验证 `/v1`、`/api/v1`、`/nodeapi` 的 baseURL、鉴权头、版本前缀和网关错误格式；仅记录结构，不导出 Cookie/Token。
4. 点击 Dashboard 底部 Projects/Templates Tab，记录其是内嵌查询、路由跳转还是懒加载 chunk。
5. 展开 More、Mode、Attach、Connect tools、Workspace switcher、Folder/New folder 的菜单结构（只读取消，不确认变更）。
6. 进入 Discover/Template 详情、Save、Open in Browser、Copy Link 的实际网络请求；Save 属于账号变更，应在授权后进行。
7. 验证 Automation 模板配置表单、触发器类型、Run 详情和 Proposal 回到 Chat 的流程。
8. 检查 576 个 chunk 中非尾部 sourceMappingURL、动态 chunk 和 CSS source map；必要时只分析公开 mapping 结构，不复制敏感配置。
9. 对照 Help 文章与当前 UI，找出文档已过期或灰度发布的功能差异。
10. 若未来实现 `my-atoms` 的真实 Agent/代码生成，再做代码沙箱、依赖缓存、构建队列、预览域名、密钥管理和资源配额设计。

---

## 13. 深度 Bundle 与 Help 语料交叉补充

本节合并后续对 576 个 chunk 的定向扫描和 105 篇 Help 文章的综合结果，用于修正早期仅靠路由表得到的推断。

### 13.1 Studio 不是单一 Preview：工作台 Block 模型

Chat Workbench 内部存在一套可固定/切换的 Block 注册模型。Bundle 中确认的 14 种 Block 类型为：`[代码确认]`

```text
Terminal
Task / Planner
Browser
AppViewer（内部标识 Browser-RT）
Notebook
Editor / Code
Assets
File
Sheet
Backend / Atoms Cloud
Overview
ActionEditor
Growth / Marketing
VideoProject
```

工具条主要入口包括 `Preview`、`Overview`、`Code`、`Assets`、`Marketing`、`Atoms Cloud`，以及放在 `More` 中的 Terminal、Task/Planner、Browser、Notebook、VideoProject。部分 Block 在移动端显示 “This block works best on larger screens.” 与 `Open on desktop`。`[代码确认]`

笔试 Demo 不需要实现全部 Block，但前端模块命名可预留 `studio/blocks/{Chat,Preview,Code,Data,Versions,Publish,TerminalMock}`，避免把所有逻辑塞进一个 `StudioPage`。

### 13.2 消息是状态机，不只是聊天文本

Bundle 中消息 `type` 枚举约有 28 种，包括：`[代码确认]`

```text
message, task, emoji, search, hello, prototype, deployer/deploy,
supabase, supabaseReply, stripe, stripeReply, googleAds, googleAdsReply,
recommend, remix, thinking/think, error, quota, snapshot,
templateGuide/template_guide, thinkMerge/think_merge, restore,
integrationPermissionDenied/integration_permission_denied, theme,
automationsConfig/automations_config, questionsCard/questions_card,
planReady/plan_ready, sourceProject/source_project
```

可渲染卡片/组件约 40 个，覆盖 Plan、Question、Automation 配置、Proposal、Secret、Deployment、Remix、Theme、Source Project、Error Log、Payment Config、Bug Fix Dock、Comment Reference 等。`[代码确认]`

对 my-atoms 最有价值的 P0/P1 卡片是：

1. 用户消息与 Agent 身份标签。
2. Activity/Thinking 折叠组：`Processed N steps`、逐步旁白、Tool Call。
3. Plan Ready：Approve / Decline。
4. Question Card：单选、多选、复杂选择、开放题。
5. Version Card：Label、Summary、Preview、Restore、Remix。
6. Error/Issue Card：错误摘要、Retry/Resolve、日志详情。
7. Queue Card/Panel：忙时排队、编辑、删除、Send now、Pause/Resume、Reorder。
8. Deploy/Publish Card：发布阶段、域名、版本和状态。

### 13.3 Round、Attempt、Branch 与 Stop 语义

Bundle 和 Help 共同显示，真实 Chat 消息不是简单数组：`[代码确认]` `[帮助文档]`

- 发送消息体包含 `uuid`、`refer_id`、`prev_round_id`、`prev_attempt`、`type`、`metadata`、`generation_request_id` 等字段。
- 会话存在 `active_branches`、`active_attempts`，并通过 `PUT /v1/chats/:chatId/round-state` 持久化；前端有 Branch Switcher。
- Edit/Retry 可能产生新的 Attempt/Branch，而不是覆盖旧消息。
- Stop 确认文案为 `Sure to stop all tasks?`，按钮为 `Cancel` / `Yes, I'm Sure`；停止后消息显示 `Response stopped`。
- Bundle 中普通 Stop 链路会 PATCH `/v1/chats/:chatId` 的 metadata 状态为 `STOPPING`，并 watch 到 `STOPPED` / `SLEEPING`；另有 Boost abort 等分支接口。

Demo 可简化为 `AgentRun.status` + `cancelRequested`，但 UI 应保留“停止所有任务”的确认和 `stopped` 终态，而不是只中止前端 loading。

### 13.4 Plan、Questions 与 Prompt Queue

Plan/Question 相关 API 与 Help 操作流一致：`[代码确认]` `[帮助文档]`

```text
GET  /v1/chats/:id/plan-draft?meta_only=true
POST /v1/chats/:id/approve-plan        # { draft_revision, plan_session_id? }
POST /v1/chats/:id/decline-plan        # { reason_text?, plan_session_id? }
POST /v1/chats/:id/submit-questions
```

Question 类型字符串包括 `simpleSingleChoice`、`complexSingleChoice`、`complexMultiChoice`、`openQuestion`。Help 文档描述问题卡支持 Back/Next 分页与 Submit。`[代码确认]` `[帮助文档]`

Queue API 包括：

```text
GET/POST    /v1/chats/:id/prompt-queue
PATCH/DELETE /v1/chats/:id/prompt-queue/:itemId
POST        /v1/chats/:id/prompt-queue/reorder
DELETE      /v1/chats/:id/prompt-queue
PATCH       /v1/chats/:id/prompt-queue/pause
POST        /v1/chats/:id/prompt-queue/:itemId/send
```

Help 还说明：带附件的排队消息不能编辑；Queue 支持拖拽排序、Send now、Edit、Remove、Clear、Pause/Resume。`[帮助文档]`

v1.2 Demo 至少实现 `PromptQueueItem` 持久化、Queue Dock 计数/折叠/关闭、删除、基础编辑或发送、Pause/Resume 和空闲自动排空；完整拖拽排序、附件消息限制、并发锁和更复杂的重排动画可列 P1。Stop 仍需在 Run/Agent Turn 安全边界持久化终态，而不是只中止前端 loading。

### 13.5 Edit Session、Code、Version、Restore

真实 Atoms 的 Code 视图有独立编辑会话：`[代码确认]` `[帮助文档]`

- 进入 Code 时 `GET /v1/chats/:id/edit-session` 恢复未提交修改。
- 文件树支持 New File/Folder、Upload、Rename、Download、Delete、Diff、Select file。
- 编辑改动先自动保存到 Edit Session；`Submit all` 调 `POST /edit-session/commit` 并创建新版本，默认提交信息可为 `User modified file.`；`Discard all` 放弃会话改动。
- AI 工作中、保存中或预览历史版本时编辑器可能只读，文案包括 `Editor locked while AI works.`、`Read only`、`You are previewing a past version. It is read-only and cannot be edited.`。

Version/Restore 的关键事实：

- 前端版本号呈现为 `v1`、`v2` 等字符串，下一版可由 `Number(lastVersion.version.slice(1)) + 1` 推断。`[代码确认]`
- Restore API 形态为 `POST /v1/chats/:id/versions/:version/restore`，body 含 `{ skip_db_restore: true, message }`；这表明恢复默认关注项目快照，数据库恢复是独立选项。`[代码确认]`
- Help 文案明确：恢复到旧版本后，之后的版本仍保留并可重新应用；Restore 是原项目内恢复，Remix 是跨项目复制。`[帮助文档]`
- Demo 的“复制旧 Spec 并创建新版本”与该心智一致，但应在 UI 注明 `Restore creates a new version and keeps history`，不要声称实现了 Atoms 完全相同的内部状态机。
- 二轮截图还显示 History Drawer 版本卡承载缩略图、标题、描述、时间、Tag 和分享/比较/恢复；my-atoms 在此基础上增加确定性 Diff 与可选 AI 变更总结，并把 AI 字段明确标为自研扩展。

### 13.6 Build、Deployment、Domain 的分离

Bundle 中确认的部署相关调用：`[代码确认]`

```text
POST   /v1/chats/:id/builds
GET    /v1/chats/:id/builds/status
GET    /v1/chats/:id/builds/artifacts
PUT    /v1/chats/:id/deployment
GET    /v1/chats/:id/deployment?include_chat_state=true
PATCH  /v1/chats/:id/deployment       # { status } 暂停/恢复
DELETE /v1/chats/:id/deployment      # Unpublish
```

Deployment PUT body 线索：

```ts
{
  domain: string;
  version: string | number;
  redirect?: unknown;
  is_always_latest: boolean;
  sync_db?: boolean;
  migrate_data?: boolean;
}
```

前端部署阶段枚举包含：

```text
restoring, working, thinking, snapshot,
load_app_env_success, create_database_success, sync_database_success,
build_docker_image, push_to_ecr, create_lambda_function,
deploy_success, deploy_failed
```

这些字符串只证明前端展示过该管线阶段，不证明当前后端一定使用 ECR/Lambda。`[代码确认]` `[待验证]`

对 Demo 的启示：

- `AppVersion` 是不可变产物快照；`PublishedSite`/Deployment 是域名上的发布指针和状态，二者不要合并成一个字段。
- P0 发布最新版本即可；P1 可增加“固定版本 / Always latest”、Paused 状态、发布检查和模拟部署日志。
- 自定义域名、DNS/SSL、域名购买、旧 URL 重定向和真实云部署均列 P2。

### 13.7 Share、Discover 名片、访问统计

Share Modal/API 证据显示：`[代码确认]` `[帮助文档]`

- `access_mode` / `visibility` / `share_visibility` 控制项目访问；`showInExplore`（或产品文案 `Show in Discover`）是独立开关。
- Share 面板可编辑 App Card 的 Name、Description、Cover；Cover 可来自 Version screenshot 或 Custom cover。
- 可显示项目成员、邀请/移除/过期状态，并有 Export ZIP、社交分享和复制链接。
- 私有项目、去除 Atoms Badge、复制链接等能力可能受套餐或灰度影响；Demo 不模拟真实付费门控，除非明确标注为演示。

公开应用详情页 `/discover/:category/:appSlug` 是 SEO/名片页，包含 JSON-LD、Open Graph、Breadcrumb，以及 `Open in Browser`、`Replay`、`Save`、`Copy Link`、`Remix` 等 testid/按钮线索；访问统计使用 `/v1/public/chats/:id/visit`、`/visitor`、`/visit-batch` 和 `appDetailVisitId` 做去重/归因。`[代码确认]`

Demo 的 `/discover` 卡片可直接打开 `/p/:slug`，P1 再做名片详情；不要把包含访问 ID 的真实 Atoms URL 或个人 tracking 参数写入仓库。

### 13.8 Help Center 对交互细节的重要补充

Help 语料综合后，以下点应进入实现 Checklist：`[帮助文档]`

1. 官方 Quick Start 主循环是 **Describe → Check → Change → Test → Publish → Verify → Update**。
2. 桌面 Workbench 由左侧 Project Chat、右侧 Preview、顶部 Project Toolbar 构成；`Overview / Code / Preview` 是顶部工具，`More` 中可放 Atoms Cloud 与 Terminal。
3. Dashboard 侧栏的 Help 描述包含 Workspace selector、Home、Resources（Projects、Discover、Templates、Connect tools）、Recents、Folders；当前线上 UI 走查看到的是更扁平化的 Home/Resources/Projects/Automations，说明不同版本/灰度可能存在 IA 差异。
4. Home Composer 还可能有 `Meet your AI team`、Voice、Web/App 输出类型、`Build/Plan` 下拉、`More (+)` 菜单（Team Mode、Templates、Automations、Attachments、Connectors、Video、Deep Research、Race Mode、Theme 等）；Home 与项目内 Chat 的菜单条目不同。
5. Team Mode 与 Build/Plan 是两个正交轴：Team Mode 决定谁做，Build/Plan 决定如何开始。
6. 可视化编辑器支持元素选择、文本/颜色/对齐、媒体替换、容器属性、最多 5 个 Pin Draft 槽；结构化编辑先留在本地，发送给 Agent 后才成为 Chat 请求，成功工作稿仍需 Publish 才上线。
7. Theme Manager 包含 Color、Fonts、Effects、Style Prompt，以及 Current/Featured/Your Theme、Import/Export、Undo/Redo；元素级固定样式会覆盖全局 Theme。
8. Publish 面板建议 URL 形如 `[name].pub.atoms.world`，前缀 6–30 字符、小写字母/数字/连字符；发布面板通常发布最新可用版本，但是否存在版本选择器随灰度/项目类型不同。
9. Pause 与 Unpublish 不同：Pause 是临时下线且云资源可能继续计费，Unpublish 释放/移除线上站点但保留项目。
10. 权限至少分为 Atoms Account、Workspace Membership、Project Access、Shared Project Link、Published App End User 五层；Demo 的匿名 Workspace 不能宣称具备这些隔离。
11. Atoms Cloud 包含 AI、Database、Users/Auth、Keys、App Storage、Email、Jobs；Database 支持 One database 与 Separate data for visitors（Dev/Prod）两种模式、CSV 导入导出、Schema 编辑、备份等。Demo 用单 SQLite + EntityRecord 明确替代。
12. Automations 在当前线上 Bundle 和页面中存在，但本地 105 篇 Help 语料没有专题行为文档；Atoms Cloud 的 Jobs 是应用内定时任务，二者是否完全同一能力仍需验证。Demo 应把 Automation 模拟器标为自研简化。

### 13.9 对原设计文档的必要修正

- 本 Demo 的实时事件采用 **SSE + 持久化 AgentEvent**，是为了笔试稳定性和实现速度做的自研选择；Atoms 公开 Bundle 显示真实产品主通道更接近 socket.io 房间事件。
- `/app/:chatId` 不是 Workbench，而是旧公开链接到 Discover/Template 名片的 301 路由；真实 Workbench 是 `/chat/:chatId`。
- `/api/v1/events` 不应在 Demo 文档中被描述为 Atoms 的 SSE 事件接口；它在已分析版本中是遥测 beacon。
- Restore 应强调“非破坏、保留后续版本”，而不是数据库式回滚；数据库恢复在真实 Atoms 中可能是独立勾选项。
- Publish、Share、Discover 是三个相关但不同的概念：Deployment 负责线上运行，Share 负责项目/链接访问，Discover 负责公开展示与传播。
- v1.2 二轮截图证据只用于抽象 Dev Mode 信息架构和交互清单；不得把截图中的真实 Chat ID、子域名、账号、项目名、头像、截图文件或私有内容复制到仓库/提交材料。
- my-atoms 的多 Agent 是自有后端 Negotiation Runtime，不等同于逆向复现 Atoms 私有 Agent 协议；Provider 是 Ark Agent Plan/OpenAI-compatible/离线 Rule Brain 的自研适配层。

### 13.10 IA/Gallery/Automation 专项扫描的补充结论

后续两个专项 Agent 对 144 条路由记录、设置 Shell、Gallery 与 Automations chunk 做了交叉扫描，补充以下事实：

1. 路由提取结果为 **144 条记录：81 条非语言路由 + 63 条 `lang-*` 本地化副本**；所有主要公开页面基本都有 `/:lang(ar|de|es|fa|fr|he|id|it|ja|ko|nl|pl|pt-BR|ru|sv|th|tr|vi|zh|zh-TW)/...` 前缀。Demo 不需要复制 20 语言路由矩阵。`[代码确认]`
2. 未登录访问 `/dashboard` 的边缘/中间件行为是最终跳转 `/`；`/` 上的 `home-redirect` 在有 token 且满足条件时 replace 到 `/dashboard`。`dashboard-auth` 还会把旧 query `settings=members` 兼容重写为 `settings=people`。`[代码确认]`
3. 设置不是普通静态侧边栏，而是 Pinia `settings` Store 驱动的覆盖层 + `/settings/account`、`/settings/workspace` 同构页面；URL 协议为 `?settings=<panel>&settings_extra=<encoded JSON>&settings_scope=...&last_settings=...`，关闭覆盖层会清理 query。面板枚举包含 `profile`、`projectGeneral`、`domain`、`globalControl`、`connectors`、`personal-connectors`、`diskSpace`、`plan`、`buildCredits`、`people`、`workspaceGeneral`、`workspaceBilling`、`workspaceCloudAi`、`cloudAiBalance`。`[代码确认]`
4. 真实 Dashboard Composer 使用 Quill 富文本和 `mg-home-message-input` / `mg-home-send-message-btn` 等 testid；Build/Plan 选择器中 Plan 的内部值为 `goal`，描述为 “Mike plans and assigns the build”，选择 Plan 可能强制启用 Team Mode。Demo 用普通 textarea 模拟即可，但应保留 Build/Plan 与 Solo/Team 两个轴。`[代码确认]`
5. `/appworld` 只是历史入口的 301 shim，会按 `?tab=Explore|Templates|MyProjects` 跳到 `/discover`、`/templates`、`/my-projects`；新 Demo 不应再把 AppWorld 当作一级 IA。`[代码确认]`
6. Discover/Templates 共用 `appworld-list-shell`：顶部资源 segmented tabs 为 Discover、Templates、Projects；登录后 H1 是 `Resources`，右侧有 `My Profile`。Discover 的模式包含 All、Tag、Latest；排序 Store 白名单为 `-updated_at`（Latest）、`-trending`（Trending）、`-view_count`（Popular），并持久化到 `appworld_current_filter_v2`，但已下载 chunk 中未找到排序下拉控件，因此 Demo 若提供排序控件属于补全 Store 能力。`[代码确认]` `[代码推断]`
7. 线上画廊采用两阶段数据协议：先 `GET /v1/public/chat/ids` 拿 ID 池，再 `GET /v1/public/chats?chat_ids=...` 批量水合；推荐场景可走 `POST /v1/feeds/items/`。Demo 可拍平为 `GET /api/discover` 单接口，但应保留卡片、分类、分页和来源字段，方便日后替换。`[代码确认]`
8. 模板有两条转化路径：**Use template/Remix** 复制为新 Chat；**Customize template** 调详情接口取 `scene_generation.prompt`，把 Prompt 和模板引用暂存到 Dashboard Composer 后跳转 `/dashboard`，不会自动发送。Demo P0 可只做“点击模板填入 Composer”，这与 Customize 语义更接近且不会误创建。`[代码确认]`
9. `/my-projects` 原生页面极简：只有 All/Starred、卡片网格、Show More 和卡片菜单；搜索在“Your project history”弹窗，Folder 在侧栏。Demo 若在 My Projects 页加入搜索/排序/Folder，应在 README 标为体验增强。`[代码确认]`
10. Automations 管理面是 Workspace 级资源，绑定目标 Chat；编辑器有完整 ScheduleSpec、target chat、通知范围、ETag/幂等和异步 operation 语义。Demo 只实现本地模拟器和简化 Run 状态，不应宣称实现真实调度、Proposal 审批或工作区并发控制。`[代码确认]`

---

## 14. 公开资料索引

以下为可公开访问、适合在 README 参考资料中列出的 Atoms Help 文章类别（不复制原文）：

- Welcome / Create Account / Quick Start / Dashboard Overview。
- Output Types、Working with Agents、Choose an LLM、Build or Plan Mode、Engineer and Team Modes、Race Mode。
- Project Chat、Prompting Guide、Input Chat。
- Design and Preview、App Viewer、Overview、Message Timeline、Project History。
- Files and Media、Code and Files、Manage Disk Space。
- Atoms Cloud、Database、Authentication、Keys and Secrets、App Storage、Use AI in Your App、AI and Cloud Wallet、Emails、Jobs。
- Integrations：GitHub、Supabase、GA4、Google Search Console、Google Ads、Stripe、MCP/Connector。
- Share a Project、Remix a Project、Access and Permissions。
- Publish Your Project、Domains、Domain and SSL Troubleshooting。
- Analytics、SEO Agent、Ads Agent。
- Account/Workspace/Project Settings、Account Security。
- Plans and Credits、Credits and Usage、Subscriptions、Payments and Invoices。
- Changelog、Troubleshooting、Key Terms Glossary。

公开入口：

- `https://atoms.dev/dashboard`（未认证访问可能重定向到 `/`）。
- `https://atoms.dev/my-projects`（未认证通常进入登录流程）。
- `https://atoms.dev/discover`。
- `https://atoms.dev/templates`。
- `https://atoms.dev/automations`。
- `https://help.atoms.dev/en`。

> 本文件中的 Atoms 名称、产品短标签和路由仅用于兼容性分析与学习参考；`my-atoms` Demo 应使用原创品牌、原创视觉、原创文案和自有代码，不复制 Atoms Logo、专有插画、截图、营销素材或帮助文章大段文本。
