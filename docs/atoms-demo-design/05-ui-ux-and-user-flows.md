# 05 · UI/UX 设计、页面线框与关键用户流程

## 1. 设计原则

1. **30 秒内理解产品**：`/dashboard` 必须说明“输入想法 → Agent 生成 → 可使用/发布的应用”，并提供可点击示例。
2. **生成过程可见**：不能只有一个 Loading；用户要看到 Agent 角色、步骤、工具卡、校验和版本结果。
3. **主流程无需培训**：Prompt、Chat、Preview、Publish 四个核心区域符合 Atoms 类产品直觉。
4. **所有可见控件必须有真实反馈**：来不及实现的高级控件不放成“死按钮”，可放入“后续路线”或明确的 Demo 禁用态。
5. **Preview 首先是可用应用**：按钮、表单、筛选、导航必须工作；视觉保真服务于可完成任务。
6. **明确区分工作区、预览和线上版本**：发布按钮、版本徽标和公开链接要持续提示当前状态。
7. **桌面工作台优先，生成应用必须移动可用**：评审主要在桌面操作 Studio，但会切换手机预览或用手机打开公开链接。
8. **视觉语言保持原创**：参考信息架构和交互模式，不复制 Atoms Logo、截图、专有插画或受版权保护的文案。

---

## 2. 信息架构与路由

Demo 采用真实 Atoms 登录后产品的 **窄 App Shell + 工作区页面 + 项目 Workbench** 结构，而不是营销顶部导航。评审打开根路径时直接进入 `/dashboard`，避免在官网式首页寻找创建入口。

```text
/                                  重定向到 /dashboard
/dashboard                         Dashboard：中央 Composer + Discover/Projects/Templates 标签
/my-projects                       Projects：All/Starred、项目卡片、Show More；搜索/Folder 为 Demo 增强
/appworld                          兼容历史 IA：按 ?tab=Explore|Templates|MyProjects 重定向到 /discover、/templates 或 /my-projects；默认 /discover
/discover                          Resources/Discover：已发布应用画廊
/discover/:category/:appSlug       Discover 应用详情（P1，可先直接打开 /p/:slug）
/templates                         Resources/Templates：模板分类与模板卡片
/templates/:category/:templateId   模板详情（P1，可用 Modal 替代）
/automations                       Automations：推荐模板、本地 Automation 与模拟 Run
/settings/account                  Settings Shell：?settings=<section>
/settings/workspace                P2 兼容入口：复用 Settings Shell 并预选 workspaceGeneral（或重定向到 /settings/account?settings=workspaceGeneral）
/projects/:projectId                Studio/Dev Mode canonical 工作台（等价 Atoms /chat/:chatId）
/chat/:projectId                    Atoms 风格兼容别名；block=Editor|Preview|History|Data 映射到 panel/drawer
/preview/:projectId                 无工作台外壳的工作稿预览
/p/:slug                            已发布公开应用
/p/:slug?remix=1                    可在公开页直接触发 Remix（按钮也可直接 POST）
*                                   原创 404
```

Settings Query：

```text
/settings/account?settings=profile
  | globalControl
  | buildCredits
  | cloudAiBalance
  | aiProvider
  | plan
  | diskSpace
  | workspaceGeneral
  | people
  | connectors
```

Studio 内部不强制使用多层路由，用 Query/Tab State 管理面板：

```text
/projects/:projectId
  ?panel=build|data|design|versions|publish|code|preview
  &drawer=history
  &device=desktop|mobile
  &page=<pageId>
  &run=<runId>
  &versionId=<versionId>
  &block=Editor|Preview|History|Data   # /chat 兼容别名使用，进入 canonical 后归一化
```

这样刷新页面后能恢复评审正在查看的面板、设备、页面、Run 和历史版本；Query 参数应通过 `useSearchParams` 读写。

### 2.1 全局 App Shell

桌面端（≥1024px）使用固定窄侧栏，宽度约 `248–272px`：

```text
┌──────────────────────────────┐
│ ◆ Demo Workspace        ⌄    │  WorkspaceSwitcherMock
├──────────────────────────────┤
│ 🏠 Home                      │  → /dashboard
│ 🧭 Resources                 │  → /discover（Tab=Discover）
│ 📁 Projects                  │  → /my-projects
│ ⚡ Automations               │  → /automations
├──────────────────────────────┤
│ Folders                    + │
│  ○ 客户项目                   │
│  ○ 活动落地页                 │
│ Recents                      │
│  · CRM Demo                  │
│  · Cafe Booking              │
├──────────────────────────────┤
│ [Invite] [Upgrade]           │  P2/静态演示，点击显示 Roadmap
│ 👤 Demo User          ⚙      │  → /settings/account
└──────────────────────────────┘
```

交互要求：

- 当前路由对应导航项有 `aria-current="page"` 和高亮态。
- Workspace Switcher、Invite、Upgrade、通知等未实现能力必须打开明确的 Demo 说明 Popover/Modal，不能成为死按钮。
- `<1024px` 时侧栏隐藏为 Hamburger Drawer；Dashboard 中央 Composer 保持首屏可见。
- `/projects/:projectId` 可使用 Studio 自己的紧凑 TopBar，但保留“Back to Dashboard”和全局导航抽屉。
- App Shell 视觉可参考信息密度与分组，但必须使用原创颜色、图标组合、产品名和文案，不复制 Atoms Logo、促销插画或专有横幅。

---

## 3. Dashboard `/dashboard`

Dashboard 是免注册评审的默认落地页，信息密度参考真实 Atoms 登录后 Home：左侧全局 App Shell，中央品牌标题与大型 Composer，下方是 Discover / Projects / Templates 标签和 `View All`。不复制真实 Atoms 的节日促销横幅、倒计时或专有装饰。

### 3.1 桌面线框图

```text
┌───────────────┬──────────────────────────────────────────────────────────────┐
│ App Shell     │ Free Demo Workspace · No login            Credits: Mock 15  │
│               │                                                              │
│ Home          │                    Build something useful                    │
│ Resources     │          从一句话生成可交互、可保存数据的 Web App             │
│ Projects      │                                                              │
│ Automations   │  ┌────────────────────────────────────────────────────────┐  │
│               │  │ 描述你的业务想法，例如：做一个客户跟进 CRM……             │  │
│ Folders       │  │                                                        │  │
│  · CRM        │  │                                                        │  │
│ Recents       │  └────────────────────────────────────────────────────────┘  │
│  · Cafe       │  [More] [Mode: Build ▾] [Team: Off] [Attach] [Send]          │
│               │  快捷：[客户 CRM] [预约系统] [咖啡店] [任务看板] [反馈墙]     │
│ Invite/Upgrade│  输出：[Slides] [Games] [Video]（Demo 禁用或 Roadmap）       │
│ User/Settings │                                                              │
│               │  ┌ Discover ──────── Projects ──────── Templates ────────┐  │
│               │  │ [View All →]                                          │  │
│               │  │  App Card   App Card   App Card   App Card             │  │
│               │  │  Open/Remix Open/Resume Use template                   │  │
│               │  └────────────────────────────────────────────────────────┘  │
└───────────────┴──────────────────────────────────────────────────────────────┘
```

### 3.2 DashboardComposer 交互

- `textarea` 自动增高，最大约 8 行；最少 2 字符，最多 4000，字符计数在接近上限时显示。
- `Enter` 提交，`Shift+Enter` 换行；同时支持 `Cmd/Ctrl + Enter`。
- 空输入或过短输入时 Send 禁用，Tooltip/辅助文字解释最小长度。
- 示例 Chip 点击后填入可编辑 Prompt、选择对应 `templateId` 并聚焦；Chip 上的箭头可直接提交。
- `Mode` 选择器提供 `Build（直接生成）` 与 `Plan（先出计划）`；Build 默认自动继续，Plan 可展示计划卡，显式审批配置开启后才阻塞。
- `Team` 开关默认开启并控制后端编排模式：开启时进入 Mike、Emma、Bob、Alex 的多 Agent 协商 Runtime；关闭时走 Alex/Engineer 单 Agent 快速路径。不能只切换前端假文案。
- Provider 选择入口可放在 Composer 底部或 Settings：默认显示 `Ark Agent Plan · ark-code-latest`（由服务端 Status 决定），无 Key 时显示 `Offline agents`；BYOK 入口明确提示 Key 仅用于本次 Run。
- `More` 菜单可包含：附件（本地元数据）、模板、Automations、Theme、Stop/Reset；未实现项显示“Demo scope”说明。
- Slides/Games/Video 是真实 Atoms 的输出模式入口，但本 Demo 不实现多模态生成；使用带 Tooltip 的禁用态或跳转到 `/templates?category=game` 等原创示例集合。
- 提交时生成 `clientRequestId`（UUID），按钮进入 Loading，禁止重复提交；后端唯一约束用于处理网络重试。
- 创建成功后立即跳转 `/projects/:projectId?run=:runId`，不在 Dashboard 内播完整生成过程。

### 3.3 Dashboard 底部 Tab

使用 URL Query 同步状态：`/dashboard?tab=discover|projects|templates`。

| Tab | 数据来源 | 卡片操作 | 空态 |
|---|---|---|---|
| Discover（默认） | `GET /api/discover?sort=latest` | Open `/p/:slug`、Remix | 显示内置示例模板和“发布第一个应用”说明 |
| Projects | `GET /api/projects?sort=updatedAt&pageSize=6` | Resume、Star、更多菜单 | `No projects yet` + “Create from Composer” CTA |
| Templates | 静态模板目录 + `GET /api/templates` | Use template、查看详情 | 模板是本地静态数据，不应出现加载失败空态 |

`View All` 分别跳转 `/discover`、`/my-projects`、`/templates`。Tab 内容应可键盘左右切换，遵循 Tabs ARIA 模式。

### 3.4 页面状态

- 提交中：按钮 Loading “Creating…”，输入内容保留，禁止重复提交。
- 创建成功：跳转 Studio 并连接 Run/SSE。
- 创建失败：Toast + 输入内容保留，显示 Retry；若收到 `clientRequestId` 冲突，直接打开已创建项目。
- Discover/Projects 请求失败：Tab 内显示错误卡和 Retry，不阻塞 Composer。
- 模板数据使用本地静态目录兜底；服务端模板接口仅用于扩展元数据。

---

## 3A. My Projects、Gallery、Automations 与 Settings

### 3A.1 `/my-projects`

页面结构（P0 优先贴近实测的 `/my-projects`）：

```text
App Shell │ Resources: [Discover] [Templates] [Projects*]   [My Profile（P2）]
          │ Projects
          │ [All] [Starred]
          │ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐
          │ │ Project  │ │ Project  │ │ Project  │ │ Show     │
          │ │ status   │ │ starred  │ │ updated  │ │ More     │
          │ │ Open  ⋯  │ │ Open  ⋯  │ │ Open  ⋯  │ │          │
          │ └──────────┘ └──────────┘ └──────────┘ └──────────┘
```

P1 Demo 增强控件（真实 Atoms `/my-projects` 原生页面未确认存在，UI 与文档需标注为 Demo enhancement）：

```text
[Search projects...] [Folder ▾] [Sort ▾] [Grid/List]
```

- P0：All/Starred 与 `filter=all|starred` 或 `starred=true` 同步；All 列表使用分页/Show More，Starred 只显示收藏项目。
- P0 项目卡显示名称、Prompt 摘要、模板/类型、状态、更新时间、当前版本和 Star 按钮；只有已发布项目才显示 Open Live/Slug。
- 卡片主点击进入 `/projects/:projectId`；Star 点击停止冒泡并乐观更新，失败回滚 + Toast。
- P0 `⋯` 菜单至少包含 Open、Copy Studio Link、Rename、Star/Unstar、Delete；P1 再补 Move to folder、Duplicate/Remix、Open Live、Unpublish。
- Delete 必须打开确认 Modal，说明会删除消息、版本、记录和发布站点；Demo 使用 `DELETE /api/projects/:projectId`。
- 无项目空态引导创建；P1 启用页内搜索后，搜索无结果必须是独立空态并提供 Clear search/filters。
- 真实 Atoms 的搜索位于侧栏 “Your project history” 弹窗（250ms 防抖、多选删除、行内重命名），Folder 管理主要在侧栏；Demo 若把搜索/Folder 放到 `/my-projects` 页面主体，属于体验增强，不能称为像素级还原。

### 3A.2 `/discover` 与 `/templates`

`/discover` 页面 H1 使用 `Resources`，内部 Tab 为 Discover / Templates，与真实 Atoms 走查一致；也可在 `/templates` 保持同一 Shell 并把 Templates Tab 选中。

Discover：

- 顶部控件：Discover/Templates Tabs、`Saved`（P2 或本地收藏）、`Latest/Popular` 排序、分类 Chip、语言选择（Demo 可只显示 English/中文禁用项）、`Show More` 分页。
- 卡片：原创封面渐变、标题、Creator 展示名（Demo 可用 “AtomKit Examples” 或本地匿名 Workspace 名）、分类、View/Remix 数。
- P0 卡片点击直接打开 `/p/:slug`；P1 详情页包含 About、Creator、Open in Browser、Copy Link、Save、Remix。
- 不复制真实 Atoms 画廊中的作品名称、作者名、封面或专有数据；预置 Demo 应用使用原创 Seed。

Templates：

- 分类至少包含 `All`、`Landing Page`、`Tool/Dashboard`、`Game`（Game 可只展示静态示例或禁用生成）、`Full Website`。
- 模板卡显示名称、场景、实体/页面数量、预计生成时间、Use template。
- 点击 Use template 回到 `/dashboard?template=<id>` 并填入示例 Prompt；如果用户已经在 Dashboard，可直接更新 Composer。
- P1 详情路由 `/templates/:category/:templateId` 展示预览线框、包含区块、数据实体、示例 Prompt 和“Use this template”。

### 3A.3 `/automations`

- 加载态显示骨架和 `Loading automations…` 风格文案（使用原创英文/中文均可）。
- 副标题说明：可运行本地模拟的定时任务、提醒、监控或内容摘要；Demo 不连接真实调度器。
- Recommended 三张模板卡参考真实 Atoms 的产品类别，但使用原创描述：
  1. Competitor offer watch：生成竞品价格/促销变化的模拟摘要。
  2. Daily content idea：生成一个营销点子和草稿大纲。
  3. Daily business brief：汇总模拟业务指标和一个行动项。
- 点击卡片打开配置 Drawer：名称、触发方式（Manual/Daily/Weekly，Daily/Weekly 标记为 Demo simulator）、关联项目、Run once、Enable。
- Run 后在 Run History 中显示状态、时间、Summary 和结果 JSON/文本；不发送真实邮件/通知。

### 3A.4 `/settings/account`

使用左侧 Settings Nav + 右侧分区：

- Workspace：`workspaceGeneral`、`people`、`connectors`。
- Account：`profile`、`globalControl`。
- Usage：`buildCredits`、`cloudAiBalance`、`plan`、`diskSpace`。

P1 建议至少实现：

- `workspaceGeneral`：Workspace 名称/描述本地保存，字符计数参考真实限制（名称 100、描述 500）。
- `profile`：显示 Demo 用户、Language 选择、Username/Email 只读或本地表单；明确不做登录。
- `globalControl`：默认访问权限（Public/Private-link）、声音、通知、Badge 等本地偏好。
- `connectors`：GitHub、Supabase、Stripe、GA4、GSC、Google Ads、Linear、Asana、Dropbox 等静态卡片，按钮显示 “Roadmap” 或展开 Demo 说明。
- 其余 Credits/Cloud/Billing/Disk 使用明确标注的 mock 数据，不接入支付，不复制真实促销价格。

---

## 4. Studio 工作台 `/projects/:projectId`

Atoms 公开文档与 v1.2 二轮截图显示，桌面项目界面更接近“顶部高密度 Project Toolbar + 左侧 Project Chat + 主 Preview/Code 工作区 + 浮动 Popover/Drawer”，Preview/组件/Code/Files/More、History 时钟、Follow agents、Share/Upgrade/Publish 均集中在顶部。本 Demo 保留这一信息架构，同时将右侧 Inspector 作为**可折叠增强面板**承载 Build/Data/Design/Versions/Publish；History 使用更贴近截图的左侧 Drawer，Code 使用中央工作区而不是挤在窄右栏。所有视觉均为原创实现，不复制截图中的真实项目名、域名、账号名、头像或专有素材。

### 4.1 桌面线框（≥1280px）

```text
┌─────────────────────────────────────────────────────────────────────────────────┐
│ ☰ AtomKit / 客户跟进台 ▾   [Build|Preview|Code]   v3 ● Saved   [Share] [Publish]│
├───────────────┬──────────────────────────────────────────┬──────────────────────┤
│ Project Chat  │ Preview Toolbar                          │ Inspector            │
│               │ [桌面|手机] [页面▾] [刷新] [新标签] [↗]  │ [Build][Data][Design]│
│ Mike | Leader │ ┌──────────────────────────────────────┐ │ [Versions][Publish] │
│ 已收到需求...  │ │                                      │ │                      │
│               │ │        AppRuntime Canvas             │ │ 当前 Agent Plan      │
│ ActivityCard  │ │        （设备宽度容器）               │ │ ✓ 需求               │
│ Processed 6 ▾ │ │                                      │ │ ✓ 数据模型           │
│ ToolCard ...  │ │                                      │ │ ✓ 页面               │
│               │ │                                      │ │                      │
│ VersionCard   │ └──────────────────────────────────────┘ │ Data Studio          │
│ v1 客户台  ↩  │                                          │ Entity: customer ▾   │
│               │                                          │ [Search] [+ New]     │
│ User bubble   │                                          │ Table rows...        │
│               │                                          │                      │
│ ┌───────────┐ │                                          │ Versions             │
│ │ Message   │ │                                          │ v3 Green theme       │
│ │           │ │                                          │ v2 Add field         │
│ └───────────┘ │                                          │ v1 Initial           │
│ [Send] [Stop] │                                          │                      │
└───────────────┴──────────────────────────────────────────┴──────────────────────┘
```

推荐尺寸：

- 左栏：`360–400px`，可折叠到 `56px` 或隐藏。
- 右栏：`340–400px`，可折叠；在 1280px 以下默认改为 Drawer/Tab。
- 中间 Canvas：自适应剩余空间，背景 `#eef2f7`，设备框居中。
- 顶栏高度 `56px`；Preview Toolbar 高度 `48px`。

### 4.2 顶栏 `StudioTopBar`

从左到右（参考真实 Atoms Project Toolbar 的术语，但不复制其专有图标资源）：

1. 返回 Dashboard 的 Logo/项目菜单；菜单包含 Go to Dashboard、Rename、Project settings、Remix this project。
2. 项目名：点击可内联重命名，调用 `PATCH /api/projects/:projectId`，防抖保存；旁边的 History 时钟打开 Versions/Messages 抽屉。
3. 项目状态徽标：`Generating`、`Ready`、`Failed`、`Stopped`。
4. 主工具切换：`Preview`（默认）、组件/Blocks（P1）、`Code`（文件树/搜索/Tab/只读工件）、`Files/Export`、Data、Charts、History、Publish/Security、`More`；P0 未实现项放入 More 并显示 Demo scope，不保留死按钮。
5. 当前版本：`v{{versionNumber}}`；预览历史版本时显示 “Viewing vN” 警示条和 `Back to latest`；有未发布工作稿时显示 “Draft changes” 小点。
6. `Follow agents/Following agents` 开关：开启后自动滚动并高亮当前发言 Agent，关闭后可自由查看历史；状态只影响前端视图偏好。
7. Provider/用量状态：显示 `Ark · ark-code-latest`、`Offline agents` 或 Token/Rate Limit；点击打开 Provider Settings/Popover，不显示伪造 Credits。
8. `Share`：打开 Share Modal，区分 Studio 编辑链接、Public/Private-link、Show in Discover 和 App Card；`Upgrade/Demo Plan` 仅打开本地 Provider/Quota 说明，不接支付。
9. `Publish` 优先打开紧凑 Publish Popover：状态、Website URL/Slug、Add domain（P2/禁用说明）、Settings、真实发布检查和 Publish；完整字段可进入 Publish Modal/右侧 Publish Tab。
10. `Publish/Update` 主按钮状态：
   - 未发布：`Publish`。
   - 发布中：`Publishing…/Updating…`，禁用重复提交。
   - 已发布且工作稿与线上版本相同：`Up to date` 或 `Live ✓`，次要样式。
   - 已发布但有新工作稿：`Update`，高亮提示。

### 4.3 左侧 Chat Panel

#### 消息结构

- 用户消息靠右，主色浅底气泡。
- Agent 消息靠左，显示头像、`Name · Role`、时间。
- 系统消息居中，低对比胶囊样式。
- 消息列表自动滚动到底部；用户向上滚动后，新消息显示“回到底部”按钮，避免强制拉回。

#### Working Process / Processed Steps

运行中卡片标题可显示 `Working Process`、当前 Agent（如 `Alex · Engineer`）和 `Preparing your project...`；完成后折叠为 `✓ Processed N steps ⌄`。

展开态：

- 使用竖向虚线时间轴展示步骤：图标、第一人称叙述、耗时、成功/失败/运行中状态。
- 每条 Agent Turn 显示角色头像、`Name · Role`、时间和可选 Token/耗时。
- Tool Card 使用文件/工具图标 + 工具名 + 等宽参数摘要，例如 `Read file` `site.ts`、`Validate AppSpec`、`Create version`；可展开 Input/Output 摘要，但不展示 Key、环境变量或完整敏感 Payload。
- 运行中在当前 Agent 气泡下方显示 `Alex is thinking` 与轻量 Pulse/Spinner；状态必须来自 `agent.turn.started/completed` 或 Run 当前步骤，不能用纯前端定时器伪造。
- 消息操作：复制、更多菜单；P1 提供 Feedback Popover（赞/踩/评论）和 `Worked for <duration>`。
- 遵循 `prefers-reduced-motion`。

#### Version Card

```text
┌──────────────────────────────────────────────┐
│ 🟣 Version 1 · 客户跟进台首版                 │
│ 生成客户实体、3 个页面、表格和表单             │
│ [Preview] [Restore] [Remix]                 │
└──────────────────────────────────────────────┘
```

- Preview：中间画布切到该版本只读预览（可通过 `?versionId=` 或直接加载 Version Spec）。
- Restore：确认弹窗说明“将基于该版本创建新版本，不会删除历史”。
- Remix：调用版本 Remix 或跳转到 Remix 流程。

#### Chat Composer 与 Queue Dock

- Textarea 支持 Enter 发送、Shift+Enter 换行；Run 进行中占位符可显示 `Press Return to queue the message`。
- Run 进行中主按钮变为 `Stop`，调用 Stop API；发送按钮仍可把消息持久化到 Queue，而不是禁用整个 Composer。
- Queue Dock 浮在 Composer 上方：标题 `Queue (N)`，操作包含关闭/清空、Pause/Resume、折叠；每条队列项有拖拽手柄、内容摘要，hover/选中时显示 Return to editor、Edit、Delete；P1 支持拖拽排序和内联编辑。
- Queue 状态来自 `GET /api/projects/:id/queue` 与 `queue.updated` SSE；刷新后恢复。当前 Run 完成后按 `position` 自动 drain；Pause 后保留队列但不启动下一条。
- `Send now` 采用安全语义：提升为下一优先项，或请求当前 Run 在步骤边界 Stop 后发送，不强制中断数据库事务。
- 错误时保留输入内容并显示 Retry。
- 快捷指令 Chips：`改成绿色主题`、`增加搜索`、`新增常见问题`、`发布应用`；Guided Rebrand 场景可触发 Question Card。

#### Question Card

- 卡片位于 Agent 消息流中，标题 `Questions`，可折叠；未回答显示 `Unanswered`，提交后显示 `Read-only` 和用户答案。
- 支持 single choice/multiple choice/文本；选项包含标题、描述和推荐标记；底部主按钮 `Submit`。
- 提交调用 answers/interaction respond，成功后禁用控件并通过 Query/SSE 恢复；刷新页面仍显示已提交答案。
- Question 可由 Emma（产品范围）、Alex（工程分支）或 Mike（仲裁选择）发起；卡片数据必须来自 `AgentInteraction`，不能是本地一次性假状态。

### 4.4 中间 Preview Canvas

#### Preview Toolbar

- Device Toggle：`Desktop` / `Mobile`，使用图标 + 文字，当前项有 `aria-pressed`。
- Page Selector：下拉显示 Spec 页面名称，切换 Canvas 内页面。
- Refresh：重新挂载 Runtime 并使 Records Query 失效。
- Open New Tab：打开 `/preview/:projectId`。
- Version Selector（P1）：查看历史版本；默认显示 Working Spec。
- Console（P2）：通过 Runtime 错误边界收集错误，首版可不做完整控制台。

#### Device Frame

- Desktop：宽度 100%，最小高度 `calc(100vh - 104px)`，白色背景，圆角和轻阴影。
- Mobile：宽度 `390px`，高度约 `780px`，圆角 `36px`，边框 `8px solid #111827`，内部滚动；小屏高度可降为 `70vh`。
- 设备切换用 `width` transition，但 `prefers-reduced-motion` 时禁用动画。
- Canvas 背景使用点阵或浅灰，避免和应用白色背景融为一体。

#### Runtime 交互要求

- 所有导航链接可切换页面，浏览器 Hash 同步。
- 表单提交后有 Loading、成功 Toast、列表刷新或跳转。
- 表格搜索防抖 250ms，避免每个字符发请求。
- 删除必须二次确认。
- 空数据时提供“新增第一条”按钮。
- 移动端导航使用汉堡菜单，点击链接后自动关闭。

### 4.5 右侧 Inspector Tabs

#### Build

展示 Agent Plan 的持久化结果：

- 目标摘要。
- 识别出的 App Type、语言、模板。
- Pages 列表和 Blocks 数量。
- Entities 与字段类型。
- 生成工件文件列表（可跳转 Code）。

#### Data（Data Studio）

- Entity 下拉。
- 搜索、筛选、刷新、`+ New Record`。
- 表格或记录列表；支持行内“编辑/删除”。
- 新增/编辑使用与 Runtime 相同的动态表单 Modal，保证 Schema 一致。
- 显示记录总数和 `updatedAt`。
- 注意：Data Studio 操作的是项目级数据；首版 Preview 与 Published 共用同一数据库，README 需说明没有 Dev/Prod 数据隔离。

#### Design（Theme Studio）

表单控件：

- Primary Color：`<input type="color">` + Hex 文本输入，双向同步并校验。
- Mode：Light/Dark Segmented Control。
- Font：Inter / Rounded / Serif / Mono。
- Radius：None / Small / Medium / Large / XL。
- Density：Compact / Comfortable。
- 操作：
  - `Apply to working draft`：PUT WorkingSpec，Canvas 即时更新。
  - `Save as version`：POST Version，创建可回滚版本。
  - `Reset to last version`：恢复到 currentVersion Spec。
- 若时间不足，Design Tab 可只读展示主题 Token，修改通过 Chat 完成；但建议至少实现颜色和明暗两个控件。

#### History Drawer 与 Versions

History 优先使用左侧 Drawer（宽度约 `360–420px`），顶部为 `History`、关闭按钮和 `Versions` Tab；右侧 Inspector 的 Versions Tab 保留为聚合/宽屏补充视图。

版本卡片包含：

- 缩略图：P0 使用主题渐变 + Block 骨架 SVG/CSS；P1 使用只读 Runtime 缩放截图。
- 标题（`title/label` 或触发 Prompt 摘要）、描述（`description`）、AI Summary（`aiSummary`，pending 时 skeleton）和 3–7 条 Highlights。
- 创建者：Demo User 或 Agent 显示名；不使用真实账号名/头像。
- 绝对时间 + 相对时间、Tag（`v1`、`original`、`restored`、`manual`）、分享/比较图标。
- 当前版本高亮且不显示 Restore（或显示 `Current`）；非当前版本显示 Preview、Restore、Remix/Share。
- 点击卡片进入只读版本预览，顶部出现 `Viewing vN` 与 `Back to latest`。
- Restore 弹确认说明“复制旧 Spec 创建新版本，不删除历史；线上发布版本直到 Update 才改变”。
- 顶部说明：“Restore creates a new version; published site is unchanged until Update.”

#### Publish Popover 与 Modal

顶栏 Publish 先打开紧凑 Popover：

- 状态点与 `Not published/Live/Update available/Publishing`。
- Website URL：默认 `/p/:slug`，可编辑 Slug 并做可用性检查；`Add domain` 为 P2/禁用并说明 Demo 使用同主机路径。
- `Settings ›` 打开发布完整 Modal 或右侧 Publish Tab：标题、描述、分类、Discover/可见性。
- 安全/质量行来自真实 `GET /publish/check`：Spec、默认页、实体引用、参数化数据、疑似密钥、Slug、主流程；不得伪造无法解释的安全扫描结果。
- 主按钮 Publish/Update 调用发布 API，发布中禁用重复提交。

完整 Modal/Tab 保留以下字段：

- Slug 输入，前缀显示 `https://<host>/p/`。
- 标题、描述、Discover 开关。
- 发布检查清单：Spec、默认页、实体引用、疑似密钥、主流程提醒。
- Publish/Update 按钮和发布状态。
- 发布成功后显示：
  - 公开 URL。
  - `Copy link`、`Open live site`、`Test in incognito` 提示。
  - `Remix` 链接说明。
- Unpublish 放在危险操作区，需输入项目名或二次确认。

#### Code 工作区

Code 模式占用中央工作区，而不是窄右栏：

- 左：可搜索文件树，包含 `app.spec.json`、`generated/content.site.ts`、`theme.css`、`database-schema.sql`、`api-contract.json`、`manifest.json`、`README.md`、`seed.json`。
- 中：文件 Tab、关闭 Tab、行号、语言高亮、面包屑、复制当前文件；未选文件时显示原创空状态 `Select a file to inspect generated artifacts`。
- 底：`Export Project`，P0 导出 JSON 工件，P1 导出 ZIP。
- 顶部说明：“This demo generates a validated AppSpec and derived code artifacts. The shared AppRuntime executes the Spec.”
- P1 可编辑 `app.spec.json`/`content.json`，经校验后 Apply & Create Version；派生 TS/TSX 仍只读，不做在线构建或任意代码执行。

#### Visual Editor（P1，时间余量充足可提升为 P0）

- Preview 内进入选择模式；可编辑节点带 `data-block-id`，叶子节点带 `data-field-path`。
- Hover/Click 显示 outline、标签 Chip（如 `hero.title`）和浮动样式 Popover；点击链接/按钮时拦截默认导航。
- Popover 包含 `Ask AtomKit to change...`、Corner radius、Item Flow、Background Color、Shadow；P1 增加字号、文字颜色、间距、对齐和多选。
- 底部提示条显示 `Click to select, Ctrl/Cmd + Click for multiple` 与 `Exit`；Esc 退出。
- 控件通过不可变 `updateSpecBySelector()` 更新工作稿，防抖保存；Ask 输入携带 `SelectionContext` 创建消息和 Run。
- 多选 P1；若未实现，不展示 Ctrl/Cmd 多选提示。

---

## 5. 完整发布 Modal 与 Share 体验

> 本节是上一节 Publish Popover 中 `Settings ›` 的展开态/完整 Publish Tab，不维护第二套发布状态。Popover 承载快速状态、Slug 和主操作；Modal/Tab 承载完整字段、检查清单和危险操作。

为减少右侧面板拥挤，可提供统一 `SharePublishModal`，但首版直接做 Publish Tab 也可。

### 5.1 发布表单线框

```text
Publish your app
─────────────────────────────────────────────
Public URL
https://atomkit-demo.example.com/p/[ demo-crm-01 ]
✓ Available

Title       [ 客户跟进台                    ]
Description [ 一个可新增、筛选和跟进客户的… ]
Discover    [✓] Show this app in Discover

Checks
✓ Valid AppSpec
✓ Default page exists
✓ Entity references resolved
! Demo database is shared; remove test data before sharing

[ Cancel ]                         [ Publish ]
```

发布中按钮显示进度状态：

```text
Publishing…  ✓ Validating  ✓ Saving version  ● Updating public pointer
```

实际实现不必模拟假进度太久；可以在 API 完成后直接显示成功，但应通过 Check List 和 Button Loading 给反馈。

### 5.2 Share 与 Publish 的文案区分

- **Studio link**：`/projects/:projectId`，用于继续编辑；因为无登录，任何拿到随机链接的人都可操作，文案需提示“Do not share with sensitive data”。
- **Live app link**：`/p/:slug`，访客使用的稳定公开链接。
- **Remix**：访客基于已发布版本创建自己的副本。
- 不把 Studio 链接说成正式公开应用链接；最终提交给评审的“Demo 可测试链接”优先给 `/dashboard` 或一个已发布 `/p/:slug`，并在 README 同时给出可创建新项目的 `/dashboard`。

---

## 6. 公开应用页 `/p/:slug`

### 6.1 页面结构

```text
┌──────────────────────────────────────────────────────────────┐
│ 由 AtomKit 生成 · [Remix this app] [Open Studio]             │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│                    Published AppRuntime                      │
│                    （完整响应式应用）                         │
│                                                              │
└──────────────────────────────────────────────────────────────┘
```

- 顶部可放一个很轻的 Demo Attribution Bar；若 `showAttribution=false` 或未来支持去除徽章，可隐藏，但笔试 Demo 建议保留“Generated with AtomKit Demo”以说明来源。
- `Remix this app` 按钮调用 Remix API，成功后跳转 `/projects/:newId`。
- 公开页必须是真实路由，不能只在 Modal 或 iframe 中可访问；刷新和分享 URL 应保持同一版本。
- 下线状态显示友好页面：“This app is offline”，不泄露内部 Project ID 或错误堆栈。

### 6.2 Discover 卡片

- 标题、描述、模板/类型标签、Remix 次数。
- Open：`/p/:slug`。
- Remix：直接 POST 后进入 Studio。
- 卡片封面首版可用 CSS Gradient + 应用名/页面名生成，不需要截图服务。

---

## 7. 关键用户流程

### 7.1 首次生成主流程（评审最关键路径）

```mermaid
sequenceDiagram
  participant U as 评审
  participant Dashboard
  participant Studio
  participant API
  participant Canvas

  U->>Dashboard: 打开 /dashboard，点击“客户 CRM”示例
  Dashboard->>Dashboard: 填入 Prompt 与 templateId
  U->>Dashboard: 点击生成
  Dashboard->>API: POST /projects
  API-->>Dashboard: projectId/runId
  Dashboard->>Studio: navigate /projects/:projectId?run=:runId
  Studio->>API: 连接 SSE / 拉取事件
  API-->>Studio: Agent 步骤与工具卡
  API-->>Studio: version.created
  Studio->>API: GET working-spec + records
  API-->>Canvas: AppSpec + seed records
  Canvas-->>U: 可点击 CRM 应用
  U->>Canvas: 新增客户
  Canvas->>API: POST record
  API-->>Canvas: created
  U->>Studio: 刷新浏览器
  Studio->>API: 重新加载项目与记录
  API-->>U: 数据仍存在
```

### 7.2 对话修改流程

1. 用户输入“把主题改成绿色，主标题改成我的客户增长台”。
2. 前端乐观地把用户消息加入列表（或等待 POST 返回后加入；推荐等待返回以避免 ID 不一致）。
3. 创建 Run，SSE 显示 Emma/Bob/Alex 事件。
4. Patcher 修改 Theme 和 Hero Props，校验并创建 v2。
5. Query 失效，Canvas 以新 Spec 重渲染。
6. Version Card 出现；用户可回滚或继续编辑。

### 7.3 发布与无痕验证流程

1. 点击 Publish。
2. 输入唯一 Slug，等待校验。
3. 阅读 Checks，点击 Publish。
4. 成功后复制 `/p/:slug`。
5. 打开无痕窗口：
   - 页面加载已发布版本。
   - 提交一条表单数据。
   - 刷新后数据存在。
   - 移动端宽度下导航和表格可用。
6. 回到 Studio 再做一个修改，确认公开页不变；点击 Update 后公开页变化。

### 7.4 Remix 流程

1. 在 `/p/:slug` 点击 Remix this app。
2. 可选输入新项目名、勾选复制数据。
3. 后端复制已发布 Spec 和记录，返回新项目 ID。
4. 进入 Studio，标题显示 “Remix of …”。
5. 修改主题/数据不影响原公开应用。
6. 发布自己的 Slug。

### 7.5 错误恢复流程

- SSE 断开：显示“实时连接断开，正在轮询…”，自动降级，不弹阻断式错误。
- Run failed：Chat 末尾显示 Issue Card，包含可读原因、Retry、Copy error。
- Runtime 数据加载失败：Canvas 内显示错误卡和 Retry，不影响 Chat/Publish。
- 发布 Slug 冲突：表单字段下方显示“Slug 已被占用”，并提供 3 个建议。
- 服务重启导致 Run 中断：进入项目后显示“上次生成被服务重启中断”，提供 Retry。

---

## 8. Studio 视觉规范

### 8.1 色彩（工作台外壳）

```css
:root {
  --studio-bg: #f5f7fb;
  --studio-panel: #ffffff;
  --studio-border: #e3e8f0;
  --studio-text: #0f172a;
  --studio-muted: #64748b;
  --studio-primary: #5b5bd6;
  --studio-primary-hover: #4a4ac4;
  --studio-accent: #06b6d4;
  --studio-success: #16a34a;
  --studio-warning: #d97706;
  --studio-danger: #dc2626;
  --studio-radius: 14px;
  --studio-shadow: 0 10px 30px rgba(15, 23, 42, 0.08);
}
```

生成应用自身颜色来自 `AppSpec.theme`，不要和 Studio 外壳变量混用。

### 8.2 字体与间距

- 字体栈：`Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`。
- Studio 基础字号 `14px`，Chat 消息 `14px/1.65`，代码 `12.5px`。
- 间距使用 4px 基数：4、8、12、16、20、24、32。
- 面板内边距 `16px`；卡片内边距 `16–20px`。
- 点击目标至少 `36px` 高，移动端至少 `44px`。

### 8.3 动效

- 仅用于状态反馈和层级：Modal 淡入/上移 160ms，卡片 Hover 提升 1–2px。
- Agent 步骤可用 1.2s 循环的柔和 Shimmer。
- 尊重 `prefers-reduced-motion: reduce`，关闭非必要位移和循环动画。

---

## 9. 可访问性与可用性检查

- 所有输入有可见 Label；图标按钮有 `aria-label`。
- 错误信息通过 `aria-live="polite"` 或 `role="alert"` 关联。
- Modal 打开时焦点进入 Dialog，Tab 循环，Esc 关闭，关闭后焦点回到触发按钮。
- 颜色不是唯一状态：成功/失败同时使用图标和文字。
- 文本对比度至少 WCAG AA（普通文本 4.5:1）。
- 键盘可完成：输入 Prompt、发送、切换 Tab、操作表格、打开 Modal、提交表单。
- 焦点样式可见，不使用 `outline: none` 而不提供替代。
- 生成应用中的表单错误要聚焦第一个无效字段。
- 移动端无横向页面滚动；数据表格在窄屏转为卡片或内部横向滚动并提供提示。

---

## 10. 响应式策略

| 断点 | Studio | 公开/生成应用 |
|---|---|---|
| `<640px` | 不保证完整三栏；提供底部 Tab 或抽屉，核心 Chat + Preview 可切换 | 单列、汉堡导航、卡片式记录、触控按钮 ≥44px |
| `640–1023px` | 左 Chat 可抽屉，Canvas 优先，Inspector 为右侧 Drawer | 两列 Grid 降为单列/两列，表格可横向滚动 |
| `1024–1279px` | 三栏可折叠，左 340、右 320，Canvas 自适应 | 正常桌面布局 |
| `≥1280px` | 完整三栏，最佳评审体验 | 最大内容宽度 1200–1280px 居中 |

评审演示建议使用 1440×900 或 1680×1050 桌面视口，并提前准备 390×844 移动预览。

---

## 11. 文案与演示脚本建议

README 或演示视频可按以下脚本：

1. “打开 `/dashboard` 不需要注册，选择一个 CRM 示例。”
2. “左侧可以看到 Agent 如何分析需求、设计数据模型、生成并校验 AppSpec。”
3. “中间不是截图，而是由通用运行时渲染的真实应用；我现在新增一条客户记录。”
4. “刷新后数据仍在，因为它写入了服务端 SQLite。”
5. “我用一句话把主题改成绿色并增加 FAQ，系统生成了新版本。”
6. “版本可以回滚，工作稿和线上版本分离。”
7. “现在发布到 `/p/demo-...`，无痕窗口打开并 Remix。”

所有 Demo 文案应避免宣称：

- “完整复刻 Atoms 全部能力”。
- “真实多 Agent 自主协作”（若实现是固定编排）。
- “生产级安全/多租户权限”（首版无登录）。
- “任意代码都能生成并执行”（首版是受控 AppSpec）。

推荐表述：

> 这是一个聚焦 Atoms 核心闭环的可运行 Demo：Agent 生成经过校验的应用规格，通用运行时提供真实交互和持久化，支持版本、发布与 Remix；复杂代码沙箱、认证、计费和第三方集成保留了清晰扩展点。
