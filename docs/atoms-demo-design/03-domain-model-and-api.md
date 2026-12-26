# 03 · 领域模型、AppSpec 协议与 API 设计

## 1. 核心领域概念

| 概念 | 说明 | 不可变/可变 |
|---|---|---|
| Workspace | 演示用匿名工作区分区，默认 `local`；不是认证或权限边界 | 本地/服务端元数据可变 |
| Folder | My Projects 中的项目分组，只用于组织项目，不代表代码目录 | 可重命名、排序、删除 |
| Project | 一个 Atoms-like 项目，对应一个工作台和一份当前工作稿 | 可变元数据与 `workingSpec` |
| Message | 用户或 Agent 在项目聊天中的消息 | 追加为主，不提供编辑 |
| AgentRun | 一次生成/修改任务的状态机 | 状态可迁移，事件追加 |
| AgentEvent | Run 中的步骤、工具调用、结果、错误事件 | 不可变、按 sequence 排序 |
| AppSpec | 生成应用的完整声明式描述 | 每次保存为新版本 |
| AppVersion | AppSpec 的不可变快照与命名版本卡 | 不可变 |
| Entity | AppSpec 中的业务实体，如 Customer、Booking、Task | 随 Spec 版本变化 |
| EntityRecord | 实体对应的一条业务数据 | 可 CRUD |
| PublishedSite | 公开站点，绑定某个已发布 Version 和 Slug | 可更新指针/状态 |
| RemixLineage | 新项目来源 Project/Version | 创建后记录，不改变原项目 |

核心关系：

```mermaid
erDiagram
  Workspace ||--o{ Folder : contains
  Workspace ||--o{ Project : contains
  Folder ||--o{ Project : groups
  Project ||--o{ Message : has
  Project ||--o{ AgentRun : has
  Project ||--o{ AppVersion : has
  Project ||--o{ EntityRecord : stores
  Project ||--o{ Automation : configures
  Project ||--o| PublishedSite : publishes
  Automation ||--o{ AutomationRun : runs
  AgentRun ||--o{ AgentEvent : emits
  AppVersion ||--o{ AgentRun : produced_by
  PublishedSite }o--|| AppVersion : points_to
  Project }o--o| Project : remixed_from
```

> 上图是**逻辑领域关系图**。首版 Prisma Schema 只为 `Folder → Project`、`Project → Message/AgentRun/AppVersion/EntityRecord/Automation/PublishedSite`、`AgentRun → AgentEvent` 等明确声明外键；`Project.sourceProjectId/sourceVersionId` 与 `AppVersion ↔ AgentRun` 血缘可先作为带索引的标量 ID，不强制数据库外键，以便源项目删除后保留 Remix/Run 历史。

> `Workspace` 在首版不是独立鉴权表，而是 `Project.workspaceId` / `Folder.workspaceId` 上的字符串分区；默认值为 `local`。公共部署若所有评审共用 `local`，My Projects 会看到彼此创建的演示项目；这是可接受的匿名 Demo 数据池，但 UI/README 必须说明不要输入隐私数据。若希望减少混杂，前端可在 `localStorage` 生成随机 `demoWorkspaceId` 并在请求中传递；该 ID 仍不是鉴权凭证。如果后续实现真实登录，再把它升级为带成员关系和 RBAC 的实体。

---

## 2. AppSpec：AI 与运行时之间的契约

`AppSpec` 是整个 Demo 最重要的协议。它必须满足：

1. 足够表达一个可交互的小型业务应用。
2. 能被 Zod 严格校验，拒绝未知字段和不安全值。
3. 能由确定性模板稳定生成，也能让 LLM 在受限 JSON Schema 内生成。
4. 能被通用 React Runtime 渲染，不需要为每个项目重新构建代码。
5. 能版本化、Diff、回滚、Remix 和导出。

### 2.1 推荐 TypeScript/Zod 定义

以下代码可直接作为 `packages/shared/src/app-spec.ts` 的实现基础。

```ts
import { z } from 'zod';

export const SCHEMA_VERSION = '1.0' as const;

export const idSchema = z
  .string()
  .trim()
  .min(2)
  .max(48)
  .regex(/^[a-z][a-z0-9_-]*$/, '必须是小写字母开头的 kebab/snake 标识');

const shortText = z.string().trim().min(1).max(80);
const mediumText = z.string().trim().min(1).max(240);
const longText = z.string().trim().min(1).max(2000);

const safeUrl = z
  .string()
  .trim()
  .max(500)
  .refine((value) => {
    if (value.startsWith('#') || value.startsWith('/')) return true;
    try {
      const url = new URL(value);
      return ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol);
    } catch {
      return false;
    }
  }, '仅允许 http/https/mailto/tel、站内路径或 hash');

export const FieldTypeSchema = z.enum([
  'text',
  'textarea',
  'number',
  'email',
  'phone',
  'url',
  'date',
  'select',
  'boolean',
]);

export const EntityFieldSchema = z
  .object({
    name: idSchema,
    label: shortText,
    type: FieldTypeSchema,
    required: z.boolean().optional(),
    placeholder: mediumText.optional(),
    helpText: mediumText.optional(),
    options: z.array(shortText).max(30).optional(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    defaultValue: z.union([z.string(), z.number(), z.boolean()]).optional(),
  })
  .strict();

export const EntityCapabilitiesSchema = z
  .object({
    create: z.boolean().default(true),
    edit: z.boolean().default(true),
    delete: z.boolean().default(true),
    search: z.boolean().default(true),
  })
  .strict();

export const EntitySchema = z
  .object({
    name: idSchema,
    label: shortText,
    labelPlural: shortText,
    icon: z.enum(['users', 'calendar', 'box', 'check', 'message', 'chart', 'file', 'star']).optional(),
    fields: z.array(EntityFieldSchema).min(1).max(30),
    capabilities: EntityCapabilitiesSchema.optional(),
    seed: z.array(z.record(z.string(), z.unknown())).max(50).optional(),
  })
  .strict();

export const ThemeSchema = z
  .object({
    mode: z.enum(['light', 'dark']).default('light'),
    brandName: shortText,
    colors: z
      .object({
        primary: z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/),
        accent: z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/).optional(),
        background: z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/).optional(),
        surface: z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/).optional(),
        text: z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/).optional(),
      })
      .strict(),
    fontPreset: z.enum(['inter', 'rounded', 'serif', 'mono']).default('inter'),
    radius: z.enum(['none', 'sm', 'md', 'lg', 'xl']).default('lg'),
    density: z.enum(['compact', 'comfortable']).default('comfortable'),
  })
  .strict();

const LinkSchema = z
  .object({
    label: shortText,
    pageId: idSchema.optional(),
    href: safeUrl.optional(),
  })
  .strict()
  .refine((link) => Boolean(link.pageId || link.href), {
    message: '链接必须包含 pageId 或 href',
  });

const NavbarPropsSchema = z.object({
  brandLabel: shortText.optional(),
  links: z.array(LinkSchema).max(8).optional(),
  ctaLabel: shortText.optional(),
  ctaPageId: idSchema.optional(),
}).strict();

const HeroPropsSchema = z.object({
  eyebrow: mediumText.optional(),
  title: longText,
  subtitle: longText.optional(),
  primaryCta: LinkSchema.optional(),
  secondaryCta: LinkSchema.optional(),
  bullets: z.array(mediumText).max(6).optional(),
  imageUrl: safeUrl.optional(),
  imageAlt: mediumText.optional(),
}).strict();

const FeatureItemSchema = z.object({
  icon: z.string().max(40).optional(),
  title: shortText,
  description: mediumText,
}).strict();

const FeaturesPropsSchema = z.object({
  eyebrow: shortText.optional(),
  title: mediumText,
  subtitle: longText.optional(),
  items: z.array(FeatureItemSchema).min(1).max(12),
  columns: z.union([z.literal(2), z.literal(3), z.literal(4)]).default(3),
}).strict();

const StatItemSchema = z.object({
  label: shortText,
  value: shortText,
  hint: mediumText.optional(),
}).strict();

const StatsPropsSchema = z.object({
  items: z.array(StatItemSchema).min(1).max(6),
}).strict();

const EntityTablePropsSchema = z.object({
  entity: idSchema,
  title: shortText.optional(),
  description: mediumText.optional(),
  columns: z.array(idSchema).max(12).optional(),
  pageSize: z.number().int().min(3).max(50).default(8),
  searchable: z.boolean().default(true),
  showCreate: z.boolean().default(true),
  createLabel: shortText.optional(),
  showRowActions: z.boolean().default(true),
}).strict();

const RecordFormPropsSchema = z.object({
  entity: idSchema,
  title: shortText.optional(),
  description: mediumText.optional(),
  fields: z.array(idSchema).max(30).optional(),
  submitLabel: shortText.default('提交'),
  successMessage: mediumText.default('已保存'),
  redirectPageId: idSchema.optional(),
}).strict();

const CardItemSchema = z.object({
  title: shortText,
  description: mediumText.optional(),
  imageUrl: safeUrl.optional(),
  meta: mediumText.optional(),
  badge: shortText.optional(),
  pageId: idSchema.optional(),
}).strict();

const CardsPropsSchema = z.object({
  title: mediumText.optional(),
  subtitle: longText.optional(),
  entity: idSchema.optional(),
  items: z.array(CardItemSchema).max(24).optional(),
  columns: z.union([z.literal(2), z.literal(3), z.literal(4)]).default(3),
}).strict();

const ChartPropsSchema = z.object({
  entity: idSchema.optional(),
  title: shortText.optional(),
  chartType: z.enum(['bar', 'donut']).default('bar'),
  xField: idSchema.optional(),
  yField: idSchema.optional(),
  aggregation: z.enum(['count', 'sum', 'avg']).default('count'),
}).strict();

const FaqItemSchema = z.object({
  question: mediumText,
  answer: longText,
}).strict();

const FaqPropsSchema = z.object({
  title: mediumText.optional(),
  items: z.array(FaqItemSchema).min(1).max(20),
}).strict();

const CtaPropsSchema = z.object({
  title: mediumText,
  subtitle: longText.optional(),
  button: LinkSchema.optional(),
}).strict();

const FooterPropsSchema = z.object({
  description: mediumText.optional(),
  links: z.array(LinkSchema).max(12).optional(),
  copyright: mediumText.optional(),
}).strict();

const RichTextPropsSchema = z.object({
  title: mediumText.optional(),
  body: longText,
}).strict();

export const BlockSchema = z.discriminatedUnion('type', [
  z.object({ id: idSchema, type: z.literal('navbar'), props: NavbarPropsSchema }).strict(),
  z.object({ id: idSchema, type: z.literal('hero'), props: HeroPropsSchema }).strict(),
  z.object({ id: idSchema, type: z.literal('features'), props: FeaturesPropsSchema }).strict(),
  z.object({ id: idSchema, type: z.literal('stats'), props: StatsPropsSchema }).strict(),
  z.object({ id: idSchema, type: z.literal('entityTable'), props: EntityTablePropsSchema }).strict(),
  z.object({ id: idSchema, type: z.literal('recordForm'), props: RecordFormPropsSchema }).strict(),
  z.object({ id: idSchema, type: z.literal('cards'), props: CardsPropsSchema }).strict(),
  z.object({ id: idSchema, type: z.literal('chart'), props: ChartPropsSchema }).strict(),
  z.object({ id: idSchema, type: z.literal('faq'), props: FaqPropsSchema }).strict(),
  z.object({ id: idSchema, type: z.literal('cta'), props: CtaPropsSchema }).strict(),
  z.object({ id: idSchema, type: z.literal('footer'), props: FooterPropsSchema }).strict(),
  z.object({ id: idSchema, type: z.literal('richText'), props: RichTextPropsSchema }).strict(),
]);

export const PageSchema = z
  .object({
    id: idSchema,
    name: shortText,
    path: z.string().regex(/^\/[a-z0-9/_-]*$/),
    layout: z.enum(['default', 'blank', 'dashboard']).default('default'),
    blocks: z.array(BlockSchema).min(1).max(40),
  })
  .strict();

export const AppSpecSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    app: z
      .object({
        name: shortText,
        tagline: mediumText.optional(),
        description: longText.optional(),
        language: z.enum(['zh-CN', 'en-US']).default('zh-CN'),
        kind: z.enum(['landing', 'tool', 'dashboard', 'mixed']).default('mixed'),
        templateId: z.string().max(60).optional(),
      })
      .strict(),
    theme: ThemeSchema,
    navigation: z
      .object({
        items: z.array(z.object({ label: shortText, pageId: idSchema }).strict()).max(8),
      })
      .strict(),
    entities: z.array(EntitySchema).max(8),
    pages: z.array(PageSchema).min(1).max(8),
    settings: z
      .object({
        defaultPageId: idSchema,
        dataMode: z.literal('server').default('server'),
        showAttribution: z.boolean().default(true),
      })
      .strict(),
  })
  .strict();

export type AppSpec = z.infer<typeof AppSpecSchema>;
export type Block = z.infer<typeof BlockSchema>;
export type Entity = z.infer<typeof EntitySchema>;
export type EntityField = z.infer<typeof EntityFieldSchema>;
```

### 2.2 跨字段语义校验

Zod 只做结构校验，`validateAppSpec(spec)` 还应检查：

1. `settings.defaultPageId` 必须存在于 `pages`。
2. 有且仅有一个 `path === '/'` 的首页，或明确指定首页路径。
3. Page ID、Block ID、Entity name、Field name 在各自集合内唯一。
4. `navigation.items[].pageId`、`Link.pageId`、`ctaPageId`、`redirectPageId` 必须指向存在的页面。
5. `entityTable/recordForm/chart/cards(entity)` 引用的 Entity 必须存在。
6. Table/Form 的 `columns/fields` 必须是对应 Entity 的字段名。
7. 每个 Entity 至少有一个可展示字段；`select` 必须提供非空 `options`。
8. Seed 数据必须能通过对应 Entity 的动态字段校验；无效 Seed 应拒绝或在生成阶段清洗。
9. 页面 Path 唯一且不能是 `/api`、`/p` 等保留前缀。
10. 字符串中不得包含明显的 `<script>`、`javascript:`、事件处理器属性等危险内容；React 转义之外再加一层生成器约束。

返回结构：

```ts
type SpecValidationIssue = {
  path: string;
  message: string;
  code: 'UNKNOWN_REFERENCE' | 'DUPLICATE_ID' | 'INVALID_SEED' | 'UNSAFE_VALUE' | 'INVALID_NAVIGATION';
};

type SpecValidationResult = {
  ok: boolean;
  issues: SpecValidationIssue[];
};
```

### 2.3 最小示例：客户跟进 CRM 的 Spec 骨架

```json
{
  "schemaVersion": "1.0",
  "app": {
    "name": "客户跟进台",
    "language": "zh-CN",
    "kind": "tool",
    "templateId": "crm"
  },
  "theme": {
    "mode": "light",
    "brandName": "客户跟进台",
    "colors": { "primary": "#4f46e5", "accent": "#06b6d4" },
    "fontPreset": "inter",
    "radius": "lg",
    "density": "comfortable"
  },
  "navigation": {
    "items": [
      { "label": "工作台", "pageId": "home" },
      { "label": "客户", "pageId": "customers" },
      { "label": "新增", "pageId": "new-customer" }
    ]
  },
  "entities": [
    {
      "name": "customer",
      "label": "客户",
      "labelPlural": "客户",
      "icon": "users",
      "fields": [
        { "name": "name", "label": "客户名称", "type": "text", "required": true },
        { "name": "company", "label": "公司", "type": "text" },
        { "name": "email", "label": "邮箱", "type": "email" },
        { "name": "status", "label": "状态", "type": "select", "options": ["新线索", "跟进中", "已成交", "已流失"] },
        { "name": "dealValue", "label": "意向金额", "type": "number", "min": 0 },
        { "name": "nextFollowUp", "label": "下次跟进", "type": "date" },
        { "name": "note", "label": "备注", "type": "textarea" }
      ],
      "seed": [
        { "name": "林小姐", "company": "星云咖啡", "status": "跟进中", "dealValue": 38000 }
      ]
    }
  ],
  "pages": [
    {
      "id": "home",
      "name": "工作台",
      "path": "/",
      "layout": "dashboard",
      "blocks": [
        { "id": "nav", "type": "navbar", "props": { "ctaLabel": "新增客户", "ctaPageId": "new-customer" } },
        { "id": "hero", "type": "hero", "props": { "title": "轻量客户跟进台", "subtitle": "管理线索、状态和下一步跟进。" } },
        { "id": "stats", "type": "stats", "props": { "items": [
          { "label": "客户总数", "value": "{{customer.count}}" },
          { "label": "跟进中", "value": "{{customer.count:status=跟进中}}" }
        ] } },
        { "id": "table", "type": "entityTable", "props": { "entity": "customer", "pageSize": 8 } }
      ]
    },
    {
      "id": "customers",
      "name": "客户",
      "path": "/customers",
      "blocks": [
        { "id": "nav", "type": "navbar", "props": {} },
        { "id": "table", "type": "entityTable", "props": { "entity": "customer" } }
      ]
    },
    {
      "id": "new-customer",
      "name": "新增客户",
      "path": "/customers/new",
      "blocks": [
        { "id": "nav", "type": "navbar", "props": {} },
        { "id": "form", "type": "recordForm", "props": { "entity": "customer", "submitLabel": "保存客户", "redirectPageId": "customers" } }
      ]
    }
  ],
  "settings": { "defaultPageId": "home", "dataMode": "server", "showAttribution": true }
}
```

> `{{customer.count}}` 这类统计表达式可在首版由 Runtime 用 Entity 数据计算；若时间不足，Stats 直接由生成器写入静态示例值，P1 再做动态聚合。

---

## 3. Prisma 数据模型

SQLite 不使用 Prisma Enum，状态字段用 `String` + 应用层 Union 约束；JSON 统一序列化为 `String`，由共享 Zod Schema 解析。

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "sqlite"
  url      = env("DATABASE_URL")
}

// P1 Demo enhancement：真实 Atoms 的 Folder 主要出现在侧栏；P0 可先不迁移/不暴露 Folder API。
model Folder {
  id          String    @id @default(cuid())
  workspaceId String    @default("local")
  name        String
  sortOrder   Int       @default(0)
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  projects    Project[]

  @@unique([workspaceId, name])
  @@index([workspaceId, sortOrder])
}

model Project {
  id                 String          @id @default(cuid())
  workspaceId        String          @default("local")
  folderId           String?
  clientRequestId    String?         @unique
  name               String
  initialPrompt      String
  templateId         String?
  inputMode          String          @default("build") // build | plan
  teamMode           Boolean         @default(true) // v1.2：默认进入多 Agent 协商 Runtime；false 为单 Agent 快速路径
  starred            Boolean         @default(false)
  status             String          @default("draft") // draft | generating | ready | failed；Run 启动时服务端迁移为 generating，首版成功后为 ready
  workingSpecJson    String?
  currentVersionId   String?
  sourceProjectId    String?
  sourceVersionId    String?
  createdAt          DateTime        @default(now())
  updatedAt          DateTime        @updatedAt
  lastOpenedAt       DateTime?

  folder             Folder?         @relation(fields: [folderId], references: [id], onDelete: SetNull)
  messages           Message[]
  runs               AgentRun[]
  versions           AppVersion[]
  records            EntityRecord[]
  automations        Automation[]
  publishedSite      PublishedSite?

  @@index([workspaceId, updatedAt])
  @@index([workspaceId, starred, updatedAt])
  @@index([workspaceId, folderId, updatedAt])
  @@index([sourceProjectId])
}

model Message {
  id              String    @id @default(cuid())
  projectId       String
  clientMessageId String?   @unique
  role            String    // user | assistant | system
  agentRole       String?   // mike | emma | bob | alex | system
  content         String
  status          String    @default("sent") // sent | streaming | done | error
  metadataJson    String?
  createdAt       DateTime  @default(now())

  project         Project   @relation(fields: [projectId], references: [id], onDelete: Cascade)

  @@index([projectId, createdAt])
}

model AgentRun {
  id                String       @id @default(cuid())
  projectId         String
  triggerMessageId  String?
  status            String       @default("queued") // queued | running | awaiting_approval | succeeded | failed | stopped
  orchestrationMode String       @default("multi-agent-auto") // multi-agent-real | multi-agent-auto | multi-agent-local | single-agent
  generatorMode     String       @default("auto") // 兼容旧字段：deterministic | llm-first | llm-only；新实现优先读 orchestrationMode
  providerId        String?
  provider          String?      // 兼容旧字段：provider kind/name
  providerSource    String?      // run-override | project | admin-db | env | fallback
  model             String?
  currentStep       String?
  cancelRequested   Boolean      @default(false)
  errorCode         String?
  errorMessage      String?
  promptTokens      Int?
  completionTokens  Int?
  totalTokens       Int?
  budgetJson        String?
  negotiationStateJson String?
  interactionId     String?
  startedAt         DateTime?
  finishedAt        DateTime?
  createdAt         DateTime     @default(now())

  project           Project      @relation(fields: [projectId], references: [id], onDelete: Cascade)
  events            AgentEvent[]

  @@index([projectId, createdAt])
  @@index([status])
}

model AgentEvent {
  id          String   @id @default(cuid())
  runId       String
  sequence    Int
  type        String
  agentRole   String?
  title       String
  message     String?
  payloadJson String?
  createdAt   DateTime @default(now())

  run         AgentRun @relation(fields: [runId], references: [id], onDelete: Cascade)

  @@unique([runId, sequence])
  @@index([runId, sequence])
  @@index([type])
}

model AppVersion {
  id              String   @id @default(cuid())
  projectId       String
  versionNumber   Int
  label           String
  title           String?  // History 卡片标题；缺省回退 label 或触发 Prompt 摘要
  description     String?  // 人工/Agent 可读版本描述；创建时由确定性摘要填充
  summary         String?  // 兼容字段：短摘要；AI 长摘要优先读 aiSummary
  changeSummaryJson String? // 结构化 diff + highlights + filesChanged
  aiSummary       String?
  summaryStatus   String   @default("ready") // pending | ready | failed | skipped
  summaryProvider String?
  summaryModel    String?
  summaryGeneratedAt DateTime?
  tag             String?  // 展示标签：original | v1 | restored | manual 等；不替代 versionNumber
  thumbnailJson   String?  // P0 可用 CSS/SVG 骨架描述；P1 可存截图 URL/元数据
  source          String   // initial | import | chat | theme | restore | remix | manual
  specJson        String
  artifactJson    String?  // 可选：虚拟文件清单、生成摘要、工具结果
  parentVersionId String?
  createdBy       String   @default("agent") // agent | user | system
  creatorDisplayName String? // Demo 显示名，如 Demo User / Alex · Engineer；不存真实账号隐私
  createdAt       DateTime @default(now())

  project         Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)

  @@unique([projectId, versionNumber])
  @@index([projectId, createdAt])
}

model AgentMessage {
  id              String   @id @default(cuid())
  runId           String
  sequence        Int
  round           Int      @default(0)
  fromAgent       String   // mike | emma | bob | alex | validator | system | user
  toAgent         String?
  kind            String   // text | handoff | proposal | critique | vote | question | answer | decision | tool_request | tool_result
  topicKey        String?
  proposalId      String?
  parentMessageId String?
  content         String?
  payloadJson     String?
  confidence      Float?
  promptTokens    Int?
  completionTokens Int?
  durationMs      Int?
  createdAt       DateTime @default(now())

  @@unique([runId, sequence])
  @@index([runId, createdAt])
  @@index([runId, kind])
  @@index([proposalId])
}

model AgentProposal {
  id               String   @id @default(cuid())
  runId            String
  round            Int      @default(0)
  topicKey         String
  authorAgent      String
  kind             String   // mission | plan | architecture | spec_patch | question | decision | version_summary
  baseVersionId    String?
  parentProposalId String?
  status           String   @default("proposed") // proposed | critiquing | revising | accepted | rejected | superseded
  title            String?
  rationale        String?
  payloadJson      String
  confidence       Float?
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt

  @@index([runId, topicKey, status])
  @@index([authorAgent])
}

model AgentCritique {
  id                 String   @id @default(cuid())
  runId              String
  proposalId         String
  reviewerAgent      String
  verdict            String   // approve | request_changes | block
  severity           String?  // info | low | medium | high | critical
  content            String?
  issuesJson         String?
  suggestedPatchJson String?
  createdAt          DateTime @default(now())

  @@index([proposalId, createdAt])
  @@index([runId, verdict])
}

model AgentInteraction {
  id             String    @id @default(cuid())
  runId          String?
  projectId      String
  kind           String    // question | plan_approval | issue | feedback
  status         String    @default("pending") // pending | answered | dismissed | expired
  title          String
  prompt         String?
  schemaJson     String
  responseJson   String?
  createdByAgent String?
  expiresAt      DateTime?
  answeredAt     DateTime?
  createdAt      DateTime  @default(now())

  @@index([projectId, status, createdAt])
  @@index([runId])
}

model PromptQueueItem {
  id              String   @id @default(cuid())
  projectId       String
  messageId       String?
  content         String
  position        Int
  status          String   @default("queued") // queued | sending | sent | canceled | failed | paused
  clientMessageId String?
  requestedBy     String?
  lastError       String?
  enqueuedAt      DateTime @default(now())
  updatedAt       DateTime @updatedAt
  sentAt          DateTime?

  @@unique([projectId, clientMessageId])
  @@index([projectId, status, position])
}

model ProviderConfig {
  id               String   @id @default(cuid())
  workspaceId      String   @default("local")
  label            String
  kind             String   // ark-agent-plan | openai-compatible | anthropic-compatible
  protocol         String   @default("openai-compatible")
  baseUrl          String
  model            String
  apiKeyCiphertext String?
  apiKeyMasked     String?
  settingsJson     String?
  enabled          Boolean  @default(true)
  isDefault        Boolean  @default(false)
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt

  @@index([workspaceId, enabled, isDefault])
}

model EntityRecord {
  id          String   @id @default(cuid())
  projectId   String
  entityName  String
  dataJson    String
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  project     Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)

  @@index([projectId, entityName, createdAt])
}

model PublishedSite {
  id                 String    @id @default(cuid())
  projectId          String    @unique
  slug               String    @unique
  title              String
  description        String?
  category           String?   // landing | game | website | tool | other
  coverGradient      String?
  publishedVersionId String
  status             String    @default("live") // live | paused | unpublished
  visibility         String    @default("public") // public | private-link
  showInDiscover     Boolean   @default(true)
  viewCount          Int       @default(0)
  remixCount         Int       @default(0)
  publishedAt        DateTime?
  createdAt          DateTime  @default(now())
  updatedAt          DateTime  @updatedAt

  project            Project   @relation(fields: [projectId], references: [id], onDelete: Cascade)

  @@index([status, showInDiscover, publishedAt])
  @@index([status, category, publishedAt])
}

// P1 可选：只做本地模拟器，不接真实 cron、外部抓取或邮件发送。
model Automation {
  id           String   @id @default(cuid())
  workspaceId  String   @default("local")
  projectId    String?
  templateKey  String   // competitor-watch | content-idea | business-brief | custom
  name         String
  description  String?
  triggerType  String   @default("manual") // manual | daily | weekly | event
  enabled      Boolean  @default(true)
  configJson   String?
  lastRunAt    DateTime?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  project      Project? @relation(fields: [projectId], references: [id], onDelete: SetNull)
  runs         AutomationRun[]

  @@index([workspaceId, enabled, updatedAt])
  @@index([projectId, createdAt])
}

model AutomationRun {
  id           String   @id @default(cuid())
  automationId String
  status       String   @default("succeeded") // queued | running | succeeded | failed | stopped
  triggerSource String  @default("manual") // manual | simulator | schedule
  summary      String?
  resultJson   String?
  startedAt    DateTime?
  finishedAt   DateTime?
  createdAt    DateTime @default(now())

  automation   Automation @relation(fields: [automationId], references: [id], onDelete: Cascade)

  @@index([automationId, createdAt])
}
```

---

## 4. API 总览

所有 `/api` 响应（SSE 除外）使用统一 Envelope：

```ts
type ApiSuccess<T> = { ok: true; data: T; meta?: PaginationMeta };
type ApiFailure = {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
    retryable?: boolean;
  };
};
```

路径参数以端点清单中的 `:projectId`、`:runId`、`:folderId`、`:versionId`、`:entityName`、`:recordId`、`:slug` 为 canonical 命名；后文示例若简写为 `:id`，按该 URL 所属资源替换为对应参数，不表示存在另一条 `/api/.../:id` 泛化路由。

### 4.1 端点清单

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查、DB 探活与脱敏 Provider 状态 |
| GET | `/api/provider/presets` | Ark Agent Plan/OpenAI-compatible/离线 Provider 预设 |
| GET | `/api/provider/status` | 当前默认 Provider、模式、Model、Key 配置状态与能力位；不返回明文 Key |
| POST | `/api/provider/test` | 临时/管理 Provider 连通性测试（严格限流，可能产生外部调用） |
| PUT | `/api/settings/provider` | P1：管理端加密 Provider 配置；需 `ADMIN_TOKEN` 或未来 Auth |
| GET | `/api/templates` | 模板列表，支持 `category` 筛选 |
| GET | `/api/templates/:templateId` | 模板详情/示例 Prompt |
| GET | `/api/projects` | My Projects 列表；P0 支持 `workspaceId/starred/filter/page/pageSize`，`q/folderId/sort/order` 为 P1 增强查询 |
| POST | `/api/projects` | 创建项目并启动首次生成 |
| GET | `/api/projects/:projectId` | 项目详情、当前版本、发布状态 |
| PATCH | `/api/projects/:projectId` | 重命名、Star、模式等元数据更新；`folderId` 属于 P1 Folder 能力 |
| DELETE | `/api/projects/:projectId` | 删除演示项目（级联消息、版本、记录和发布站点） |
| GET | `/api/folders` | P1：当前 Workspace 的 Folder 列表 |
| POST | `/api/folders` | P1：新建 Folder |
| PATCH | `/api/folders/:folderId` | P1：重命名/排序 Folder |
| DELETE | `/api/folders/:folderId` | P1：删除 Folder；其中项目的 `folderId` 置空 |
| GET | `/api/projects/:projectId/working-spec` | 获取当前工作稿 AppSpec |
| PUT | `/api/projects/:projectId/working-spec` | 保存结构化编辑后的工作稿（校验后落库） |
| GET | `/api/projects/:projectId/messages` | 合并主聊天 transcript：原始 `Message` 与只读派生的 `run-summary:<runId>` Assistant 摘要 |
| POST | `/api/projects/:projectId/messages` | 发送迭代指令；高置信进度询问同步返回只读报告，Run 忙时入队，否则启动新 Run |
| GET | `/api/projects/:projectId/versions` | 版本列表 |
| GET | `/api/projects/:projectId/versions/:versionId` | 版本详情与 Spec |
| POST | `/api/projects/:projectId/versions` | 从工作稿手动创建命名版本，可带 `description` |
| PATCH | `/api/projects/:projectId/versions/:versionId` | 编辑版本标题/描述等非 Spec 元数据 |
| GET | `/api/projects/:projectId/versions/:versionId/summary` | 获取结构化 Diff、确定性摘要与 AI 摘要状态 |
| POST | `/api/projects/:projectId/versions/:versionId/summarize` | 重新生成 AI 变更总结；失败时保留确定性摘要 |
| POST | `/api/projects/:projectId/versions/:versionId/restore` | 非破坏式恢复为新版本 |
| GET | `/api/projects/:projectId/files` | Code 工作区虚拟文件树 |
| GET | `/api/projects/:projectId/files/content` | 读取虚拟文件内容，query：`path` |
| GET | `/api/projects/:projectId/export` | 导出 JSON 工件包；`format=zip` 为 P1 |
| GET | `/api/runs/:runId` | Run 状态、Provider/Token/协商模式 |
| GET | `/api/runs/:runId/events` | SSE 事件流，支持 `afterSequence` |
| GET | `/api/runs/:runId/agent-messages` | 刷新后恢复 Agent 协商消息 |
| GET | `/api/runs/:runId/proposals` | Agent Proposal 列表 |
| GET | `/api/runs/:runId/critiques` | Agent Critique 列表 |
| GET | `/api/runs/:runId/negotiation` | 当前 Blackboard、轮次、共识和预算状态 |
| POST | `/api/runs/:runId/stop` | P0：请求停止 Run，在 Agent Turn/工具边界迁移到 `stopped` |
| POST | `/api/runs/:runId/retry` | P1：从失败 Run/消息重试；P0 也可通过发送新消息创建新 Run |
| POST | `/api/runs/:runId/approve-plan` | 批准 Plan 并继续生成；审批阻塞可按配置启用 |
| POST | `/api/runs/:runId/decline-plan` | 拒绝 Plan，返回聊天调整 |
| POST | `/api/runs/:runId/answers` | 提交 Question Card 答案并恢复 Run |
| GET | `/api/projects/:projectId/interactions` | Question/Plan/Feedback 交互列表 |
| POST | `/api/projects/:projectId/interactions/:interactionId/respond` | 提交单个 Question/Interaction 响应 |
| GET | `/api/projects/:projectId/queue` | Prompt Queue 列表 |
| POST | `/api/projects/:projectId/queue` | 入队消息；Run 忙时可持久化等待 |
| PATCH | `/api/projects/:projectId/queue/:itemId` | P1：编辑内容、调整 `position` 或状态 |
| DELETE | `/api/projects/:projectId/queue/:itemId` | 删除队列项 |
| POST | `/api/projects/:projectId/queue/:itemId/send` | 提升为下一项或请求安全 Stop 后发送 |
| POST | `/api/projects/:projectId/queue/pause` | 暂停自动 drain |
| POST | `/api/projects/:projectId/queue/resume` | 恢复自动 drain |
| POST | `/api/messages/:messageId/feedback` | P1：持久化 Message Feedback |
| GET | `/api/projects/:projectId/data/:entityName` | 项目态记录列表 |
| POST | `/api/projects/:projectId/data/:entityName` | 新增记录 |
| PATCH | `/api/projects/:projectId/data/:entityName/:recordId` | 更新记录 |
| DELETE | `/api/projects/:projectId/data/:entityName/:recordId` | 删除记录 |
| GET | `/api/projects/:projectId/publish/check` | 发布前检查 |
| POST | `/api/projects/:projectId/publish` | 首次发布或更新线上版本 |
| DELETE | `/api/projects/:projectId/publish` | 下线公开站点 |
| PATCH | `/api/projects/:projectId/publish` | P1 可选：更新 `live/paused/unpublished`、可见性或 Discover 开关 |
| GET | `/api/discover` | Gallery/Discover 的 canonical 列表 API；只返回已发布且 `showInDiscover=true` 的站点，支持 `category/q/sort/page/pageSize` |
| GET | `/api/published-sites` | 可选兼容别名；若实现，必须复用 `DiscoverService` 与同一公开投影，不能成为列出全部管理态项目的接口 |
| GET | `/api/automations` | P1：Automation 模板与已创建任务列表 |
| POST | `/api/automations` | P1：从推荐模板创建本地 Automation |
| PATCH | `/api/automations/:automationId` | P1：启用/停用、改名或修改配置 |
| DELETE | `/api/automations/:automationId` | P1：删除本地 Automation 与 Run 历史 |
| GET | `/api/automations/:automationId/runs` | P1：模拟 Run 历史 |
| POST | `/api/automations/:automationId/runs` | P1：立即执行一次确定性模拟 Run |
| GET | `/api/public/sites/:slug` | 公开站点元数据 + 已发布 Spec |
| POST | `/api/public/sites/:slug/visit` | 公开页访问计数（服务端可做简单去重/限流） |
| GET | `/api/public/sites/:slug/data/:entityName` | 公开态记录列表 |
| POST | `/api/public/sites/:slug/data/:entityName` | 公开表单新增 |
| PATCH | `/api/public/sites/:slug/data/:entityName/:recordId` | 公开编辑（受能力和限流约束） |
| DELETE | `/api/public/sites/:slug/data/:entityName/:recordId` | 公开删除（受能力和限流约束） |
| POST | `/api/public/sites/:slug/remix` | 复制为新项目 |

---

## 5. 关键接口契约

### 5.1 `POST /api/projects`

请求：

```ts
type CreateProjectRequest = {
  prompt: string;              // 2..4000
  templateId?: string;         // 最多 60
  appKind?: 'landing' | 'tool' | 'dashboard' | 'mixed';
  projectName?: string;        // 1..80
  clientRequestId?: string;    // 前端 UUID，防重复提交
  workspaceId?: string;        // 默认 local；只允许字母数字 _-，最多 64
  folderId?: string | null;    // 必须属于同一 workspace
  inputMode?: 'build' | 'plan'; // 默认 build；plan 可按配置进入审批状态
  teamMode?: boolean;          // 默认 true；false 走单 Agent 快速路径
  providerOverride?: ProviderOverrideRequest; // 仅本次 Run 使用的 BYOK/Provider 覆盖
  selection?: SelectionContext; // Visual Editor 选中的 block/field 上下文
};

type ProviderOverrideRequest = {
  kind?: 'ark-agent-plan' | 'openai-compatible' | 'anthropic-compatible';
  baseUrl?: string;
  model?: string;
  apiKey?: string; // 仅 HTTPS 请求体；服务端不落明文
  persist?: false;
};

type SelectionContext = {
  blockId?: string;
  fieldPath?: string;
  selectorLabel?: string;
  rect?: { x: number; y: number; width: number; height: number };
};
```

`inputMode/teamMode` 是对真实 Atoms 两组正交模式的简化映射：**谁来工作**（Solo/Team）与**如何开始**（Build/Plan）。v1.2 中 `teamMode=true` 不再只改变事件文案，而是进入后端多 Agent 协商 Runtime；`teamMode=false` 才走单 Agent 快速路径。P0 即使接收 `plan` 也可以快速自动批准或走 Plan 信息事件，但响应中的 Run 状态必须真实；只有持久化 Question/Approval 或显式审批配置才能让 Run 进入 `awaiting_approval`，不应让前端假定一个不存在的审批流程。

### 5.1.1 `GET /api/projects`

Query：

```ts
type ProjectListQuery = {
  workspaceId?: string; // 默认 local
  filter?: 'all' | 'starred'; // UI 语义参数；filter=starred 等价于 starred=true
  starred?: 'true' | 'false'; // 显式布尔过滤；若与 filter 同时出现，以 starred 为准
  folderId?: string;    // P1；传 'uncategorized' 表示 folderId = null
  q?: string;           // P1；匹配 name / initialPrompt / templateId
  sort?: 'updatedAt' | 'lastOpenedAt' | 'createdAt' | 'name'; // P1
  order?: 'asc' | 'desc'; // P1
  page?: number;        // 默认 1
  pageSize?: number;    // 默认 24，最大 100
};
```

响应：

```ts
type ProjectListItem = {
  id: string;
  name: string;
  initialPrompt: string;
  templateId: string | null;
  workspaceId: string;
  folderId: string | null;
  starred: boolean;
  status: 'draft' | 'generating' | 'ready' | 'failed';
  currentVersionId: string | null;
  latestVersionNumber: number | null;
  publish: {
    slug: string;
    status: 'live' | 'paused' | 'unpublished';
    showInDiscover: boolean;
  } | null;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string | null;
};
```

列表查询必须按 `workspaceId` 过滤；Demo 无鉴权时它只是演示分区，不能在文档或 UI 中表述为安全隔离。`q` 使用 Prisma `contains`；SQLite 默认不区分 ASCII 大小写，中文搜索仍为子串匹配。

### 5.1.2 `GET /api/discover`

```ts
type DiscoverListQuery = {
  category?: string;
  q?: string;
  sort?: 'latest' | 'popular' | 'trending'; // 默认 latest
  page?: number;        // 默认 1
  pageSize?: number;    // 默认 24，最大 100
};
```

Demo 排序字段映射为：`latest → updatedAt desc`，`popular → viewCount desc`，`trending → remixCount + 近期访问的确定性权重`。这是对真实 Atoms Bundle 中 `-updated_at`、`-view_count`、`-trending` 排序白名单的简化映射；真实排序控件可能受 feature flag 控制，Demo 常显控件属于补全，不声称像素级一致。响应只包含公开投影：`slug/title/description/category/coverGradient/viewCount/remixCount/publishedAt`，不返回 `workspaceId`、内部 Project ID、工作稿 Spec 或管理字段。

`PATCH /api/projects/:projectId` 支持：

```ts
type UpdateProjectRequest = Partial<{
  name: string;          // 1..80
  starred: boolean;
  folderId: string | null;
  inputMode: 'build' | 'plan';
  teamMode: boolean;
  lastOpenedAt: string;  // 服务端也可在 GET 详情时原子更新
}>;
```

响应 `201`：

```json
{
  "ok": true,
  "data": {
    "project": {
      "id": "p_01J...",
      "name": "客户跟进台",
      "status": "generating",
      "templateId": "crm",
      "createdAt": "2026-12-25T10:00:00.000Z"
    },
    "userMessage": { "id": "m_...", "role": "user", "content": "..." },
    "run": {
      "id": "run_...",
      "status": "queued",
      "eventsUrl": "/api/runs/run_.../events"
    }
  }
}
```

服务端在响应后用 `void orchestrator.start(run.id)` 启动；必须 `.catch()` 并把 Run 标记失败，不能产生 Unhandled Promise Rejection。

### 5.2 聊天 Transcript 与 `POST /api/projects/:projectId/messages`

#### 5.2.0 `GET /api/projects/:projectId/messages`

该接口返回主聊天的**合并读模型**，而不是只查询 `Message` 表：

```ts
type TranscriptMessage = MessageDTO;

// 原始用户/主聊天 Assistant 行：
// id 为 cuid，kind 通常是 prompt | edit | progress-report | ...

// 每个 Run 额外派生一条不落库的 Assistant 摘要：
type RunSummaryMessage = MessageDTO & {
  id: `run-summary:${string}`;
  role: 'assistant';
  authorAgent: 'mike' | 'alex';
  agentRole: 'mike' | 'alex';
  kind: 'run-summary';
  metadata: {
    kind: 'run-summary';
    runId: string;
    status: RunStatus;
    orchestrationMode: 'multi-agent-local' | 'multi-agent-real' | 'single-agent';
    generatorMode: 'deterministic' | 'remote-brain' | 'fallback';
    agentMessageCount: number;
    version: { versionId?: string; versionNumber?: number; label?: string } | null;
    processAvailable: true;
  };
};
```

设计原因是主聊天历史与 Agent 协商历史拥有不同的持久化边界：用户消息和主聊天 Assistant 投影在 `Message`，而 Mike/Emma/Bob/Alex/Validator 的完整过程在 `AgentMessage`、`AgentProposal`、`AgentCritique` 与 `AgentEvent`；`AgentRun.messageId` 只指向触发该 Run 的用户消息。旧版前端仅读取 `Message`，Run 完成后若没有主聊天 Assistant 行，就会表现为“消息已发送但对话/Agent 历史没有显示”。

当前读模型查询最近 200 条 `Message` 与最近 100 个 `AgentRun`（均先按时间倒序取窗口再反转为时间正序），批量统计每个 Run 的 `AgentMessage` 数量，并查询这些 Run 的 `version.created` 事件以填充版本摘要。合并结果按 `createdAt` 稳定排序；同一时间戳下原始消息在前、`run-summary` 在后，再以 `id` 做确定性兜底。摘要时间使用 `run.finishedAt ?? run.startedAt ?? run.createdAt`。这是向后兼容的读取层修复，不做数据库迁移，也不把派生摘要回写成 `Message`，因此不会改变 Queue drain、Run 外键或既有 API 写入语义。

#### 5.2.1 `POST /api/projects/:projectId/messages`

请求：

```ts
type CreateMessageRequest = {
  content: string; // 1..12000
  clientMessageId?: string; // 最多 160；当前数据库尚未加唯一约束，不能把它视为强幂等键
  selection?: SelectionContext;
  providerOverride?: ProviderOverrideRequest;
  guided?: boolean; // true 时首 Run 可停在持久化 Question Card
};
```

当前实现未暴露 `queueIfBusy: false`；若项目已有 `queued/running/awaiting_approval` 等活跃 Run，该请求会通过 `PromptQueueItem` 持久化排队消息并返回 `202`。显式队列管理仍可使用 `/api/projects/:projectId/queue` 的增删改、Pause/Resume 接口。Run 完成且队列未 Pause 时，由 Orchestrator 按 `position` 自动 drain 为新 Message + Run。

服务端按以下顺序处理：

1. **高置信进度/状态询问**：`isProgressStatusPrompt(content)` 命中时，先构建只读报告，再在一个 Prisma 事务中写入用户 `Message` 与 Assistant `progress-report`，返回 `200`。该分支不创建 `AgentRun`、不修改 `AppSpec`、不创建 `AppVersion`；`run` 字段是用于跳转 Working Process 的最近 Run DTO，可能为 `null`。
2. **项目存在活跃 Run**：调用 `queuePromptForActiveRun()`，返回 `202` 与持久化 `queueItemId`、`activeRunId`。
3. **项目空闲**：先持久化用户 `Message`，再启动新的编辑 Run，返回 `201 { queued: false, message, run }`。
4. **无法识别且无有效 AppSpec 编辑**：确定性编辑层返回 `changed: false` 与空 operations；Orchestrator 将 Run 正常结束为 `succeeded` 并记录 no-op 决策/`done` 事件，但不再伪造 RichText 或创建新版本。历史上已由旧 fallback 误创建的版本不会被自动删除；修复只阻止新的误判写入。

进度询问同步响应 `200`：

```json
{
  "success": true,
  "data": {
    "progress": true,
    "queued": false,
    "message": { "id": "m_progress_user", "role": "user", "content": "当前进度" },
    "assistantMessage": {
      "id": "m_progress_report",
      "role": "assistant",
      "kind": "progress-report",
      "authorAgent": "system",
      "content": "当前进度（只读状态查询；这条消息不会修改 AppSpec 或创建新版本）..."
    },
    "run": { "id": "run_recent", "status": "succeeded" }
  }
}
```

忙 Run 排队响应 `202`：

```json
{
  "success": true,
  "data": {
    "queued": true,
    "queueItemId": "queue_item_id",
    "activeRunId": "active_run_id"
  }
}
```

正常启动响应 `201`：

```json
{
  "success": true,
  "data": {
    "queued": false,
    "message": { "id": "m2", "role": "user", "content": "把主题改成绿色" },
    "run": { "id": "run2", "status": "queued" }
  }
}
```

> 兼容说明：早期设计稿使用 `{ ok: true, data: ... }` 与 `queueIfBusy`、`message/run` 排队响应等表述；当前代码统一使用 `{ success: true, data: ... }` 响应信封，忙 Run 分支以实际持久化 Queue 契约为准。前端类型应允许进度响应中的 `run: null` 以及排队响应中的 `queueItemId`。

### 5.2.2 Plan / Question / Interaction 契约

Question Card 与持久化 Interaction 在 v1.2 进入 P0 最小闭环；阻塞式 Plan Approval 仍可按配置作为 P1。需要人工输入的 Run 进入 `awaiting_approval`：

```ts
type PlanApprovalRequest = {
  draftRevision?: string; // 前端从 plan.ready 事件中获得，防止旧计划被批准
  note?: string;          // Approve 时可选补充
};

type PlanDeclineRequest = {
  reasonText?: string;    // 1..1000
};

type QuestionAnswerRequest = {
  answers: Array<{
    questionId: string;
    value: string | string[] | boolean;
  }>;
};
```

服务端状态迁移：

```text
queued/running
  → awaiting_approval（type=plan.ready 或 question.requested）
  → running（approve-plan / answers）
  → succeeded | failed | stopped

awaiting_approval
  → running 或 stopped（decline-plan 后根据产品选择回到聊天或结束当前 Run）
```

Question 场景必须开放 `answers` 或 Interaction respond 入口，并在刷新后从 `AgentInteraction` 恢复题目、选项和已提交答案；Plan 审批 HTTP 入口可在未启用阻塞审批时返回 `RUN_NOT_WAITING`。事件命名统一使用 `interaction.requested` 作为新契约，同时兼容旧文档/前端中的 `question.requested` 别名。

### 5.3 SSE：`GET /api/runs/:runId/events`

查询参数：

- `afterSequence?: number`：重连时回放该序号之后的事件。
- `live?: boolean`：默认 `true`，回放历史后保持连接。

响应头：

```http
Content-Type: text/event-stream; charset=utf-8
Cache-Control: no-cache, no-transform
Connection: keep-alive
X-Accel-Buffering: no
```

事件格式：

```text
id: 18
event: agent.event
data: {"id":"evt_18","runId":"run_1","sequence":18,"type":"tool.succeeded","agentRole":"alex","title":"生成页面与数据结构","message":"已通过 AppSpec 校验","payload":{"versionId":"ver_...","versionNumber":1},"createdAt":"..."}

```

连接建立时先发送 `run.snapshot`：

```json
{ "type": "run.snapshot", "run": { "id": "run_1", "status": "running", "currentStep": "spec.validate" } }
```

然后按 sequence 回放缺漏事件，再订阅 EventBus。每 15 秒发送：

```text
: heartbeat

```

前端使用原生 `EventSource`；若部署平台缓冲 SSE，降级为每 1.5 秒轮询 `GET /api/runs/:runId` 和事件列表接口（可复用 `GET /api/runs/:runId/events` 的 JSON 模式，通过 `Accept: application/json` 区分）。

### 5.4 记录列表 `GET .../data/:entityName`

Query：

```ts
type RecordQuery = {
  q?: string;
  page?: number;       // 默认 1
  pageSize?: number;   // 默认 10，最大 100
  sort?: string;       // 如 createdAt 或 -updatedAt
  [field: string]: string | number | boolean | undefined;
};
```

响应：

```json
{
  "ok": true,
  "data": [
    { "id": "rec_1", "name": "林小姐", "status": "跟进中", "createdAt": "...", "updatedAt": "..." }
  ],
  "meta": { "page": 1, "pageSize": 10, "total": 1 }
}
```

过滤规则：

- 只接受 Entity 中声明的字段作为精确过滤键。
- `q` 只在 `text/textarea/email/phone` 等可搜索字段中做 `contains`。
- 排序字段必须存在于实体字段或系统字段 `createdAt/updatedAt`。
- 分页参数 clamp 到安全范围。

### 5.5 写入记录 `POST/PATCH .../data/:entityName`

请求体是普通字段 Map：

```json
{ "name": "周先生", "company": "示例公司", "status": "新线索", "dealValue": 12000 }
```

服务端动态构造校验：

```ts
const fieldSchema = buildRecordSchema(entity); // 由 EntityField[] 生成 ZodObject
const parsed = fieldSchema.safeParse(body);
```

处理要求：

- 剥离未声明字段，不能把 `__proto__`、`id`、`projectId` 等作为任意写入字段。
- `number` 类型转换有限数字，拒绝 `NaN/Infinity`。
- `select` 值必须在 `options` 中。
- `email/url/date` 使用对应校验。
- Create 时检查 required；Patch 时所有字段可选，但传 `null` 要根据字段是否可空处理（首版可统一拒绝 `null`，用空字符串清空可选文本）。
- 记录 ID 由服务端生成，不接受客户端指定。

### 5.6 版本与恢复

`GET /api/projects/:projectId/versions` 返回：

```ts
type VersionSummary = {
  id: string;
  versionNumber: number;
  label: string;
  title: string | null;
  description: string | null;
  summary: string | null;
  aiSummary: string | null;
  summaryStatus: 'pending' | 'ready' | 'failed' | 'skipped';
  summaryProvider: string | null;
  summaryModel: string | null;
  summaryGeneratedAt: string | null;
  changeSummary: VersionChangeSummary | null;
  tag: string | null;
  thumbnail: { kind: 'skeleton' | 'url'; value: string } | null;
  creator: { kind: 'agent' | 'user' | 'system'; displayName: string; agentRole?: string };
  source: 'initial' | 'import' | 'chat' | 'theme' | 'restore' | 'remix' | 'manual';
  parentVersionId: string | null;
  restorable: boolean;
  createdAt: string;
};

type VersionChangeSummary = {
  intent?: string;
  diff: {
    appNameChanged?: boolean;
    theme?: Record<string, boolean>;
    pagesAdded?: string[];
    blocksAdded?: string[];
    blocksChanged?: string[];
    entitiesAdded?: string[];
    fieldsAdded?: string[];
    copyPathsChanged?: string[];
  };
  highlights: string[];
  filesChanged: string[];
};
```

`POST /api/projects/:projectId/versions/:versionId/restore`：

1. 读取目标不可变版本 Spec。
2. 重新执行完整校验。
3. 创建新版本，`source: 'restore'`，`parentVersionId: targetVersionId`，Label 如 `恢复到 v3：绿色主题`，并生成恢复 Diff、描述与摘要状态。
4. 更新 Project `workingSpecJson/currentVersionId`。
5. 写 AgentEvent/系统消息，说明恢复来源；若 AI Summary 开启则异步生成并推送 `version.summary.updated`。
6. 不删除目标版本之后的历史。
7. History 中当前版本隐藏或禁用 Restore；非当前版本显示 Restore。

### 5.7 发布检查与发布

`GET /api/projects/:projectId/publish/check`：

```ts
type PublishCheck = {
  id: 'spec-valid' | 'default-page' | 'data-valid' | 'slug' | 'secret-scan' | 'main-flow';
  status: 'pass' | 'warning' | 'fail';
  message: string;
};
```

`POST /api/projects/:projectId/publish`：

```ts
type PublishRequest = {
  slug?: string;             // 不传则由项目名生成 + 短随机后缀
  versionId?: string;        // 不传使用 currentVersionId
  title?: string;
  description?: string;
  category?: 'landing' | 'game' | 'website' | 'tool' | 'other';
  coverGradient?: string;
  visibility?: 'public' | 'private-link';
  showInDiscover?: boolean;
};
```

Slug 规则（参考真实 Atoms Publish 面板的 6–30 字符约束，Demo 可保持一致）：

```ts
/^[a-z0-9][a-z0-9-]{4,28}[a-z0-9]$/
```

- 长度 6–30；全部小写；只能包含字母、数字、连字符。
- 不能以连字符开头/结尾，不能有连续连字符。
- 保留 `api`、`p`、`preview`、`projects`、`admin`、`login`、`health`、`assets`、`dashboard`、`discover`、`templates`、`automations`、`settings` 等。
- 唯一冲突返回 `409 SLUG_UNAVAILABLE` 和可选建议 Slug。
- 真实 Atoms 的公共后缀可能是 `*.pub.atoms.world`、`*.atoms.world` 或版本化 `*.app.atoms.dev`；本 Demo 固定使用同主机路径 `/p/:slug`，不声称复刻其部署域名体系。

发布语义：

- 首次发布：创建 `PublishedSite`，设置 `publishedAt` 和 `status=live`。
- 已发布且传新 `versionId`：更新 `publishedVersionId`，相当于 Update。
- 不传 `versionId` 时发布当前最新版本。
- `visibility=private-link` 时知道 Slug 仍可访问（Demo 无鉴权，不提供真正私有授权），但 `showInDiscover=false`；`showInDiscover` 与公开链接访问是两个独立开关，参考真实 Atoms Share 面板语义。
- 后续 WorkingSpec 修改不影响已发布站点，直到再次调用 Publish。
- `PATCH /api/projects/:projectId/publish`（若实现）可更新 `status=live|paused|unpublished`；P0 可只用 `DELETE` 下线，Paused 作为 P1 状态页演示。

### 5.8 公开站点与 Remix

`GET /api/public/sites/:slug`：

- 只返回 `status=live` 的站点。
- 返回站点元数据、发布版本的 `spec`、`publishedVersionId`、`publishedAt`。
- 增加 `viewCount` 时使用原子 `increment`，避免读-改-写竞态。

`POST /api/public/sites/:slug/remix`：

```ts
type RemixRequest = {
  projectName?: string;
  copyData?: boolean; // 默认 true，最多复制每个实体前 100 条
};
```

响应：

```json
{
  "ok": true,
  "data": {
    "projectId": "p_new",
    "versionId": "ver_new",
    "redirectUrl": "/projects/p_new",
    "copiedRecords": { "customer": 3 }
  }
}
```

Remix 必须：

- 复制已发布版本的 Spec，而不是原项目未发布工作稿。
- 新项目的 Slug/发布状态不复制；Remix 后是未发布的独立项目。
- 复制记录时重新生成记录 ID，避免与原项目主键/数据混淆。
- 记录 `sourceProjectId/sourceVersionId`。
- 原子增加 `PublishedSite.remixCount`。

### 5.9 Automation 模拟器契约（P1）

推荐模板由静态目录提供：

```ts
type AutomationTemplate = {
  key: 'competitor-watch' | 'content-idea' | 'business-brief';
  title: string;
  description: string;
  suggestedTrigger: 'daily' | 'weekly' | 'manual';
  defaultConfig: Record<string, unknown>;
};
```

创建 Automation：

```ts
type CreateAutomationRequest = {
  templateKey: string;
  name?: string;            // 1..80，缺省使用模板标题
  projectId?: string;
  triggerType?: 'manual' | 'daily' | 'weekly' | 'event';
  enabled?: boolean;
  config?: Record<string, unknown>;
};
```

执行模拟 Run：

```ts
type AutomationRunResult = {
  id: string;
  automationId: string;
  status: 'succeeded';
  triggerSource: 'manual' | 'simulator';
  summary: string;
  result: {
    title: string;
    bullets: string[];
    generatedAt: string;
    linkedProjectId?: string;
  };
};
```

Demo 不启动真实定时器。若部署为单实例，可在服务启动时注册可选 interval，但默认应关闭，避免免费平台休眠、重启或多实例重复执行。评审时通过“Run once / 立即生成示例 Brief”按钮触发即可。

---

## 6. 错误处理示例

### 6.1 Zod 校验失败

```json
{
  "ok": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "请求包含无效字段",
    "details": [
      { "path": ["prompt"], "message": "String must contain at least 2 character(s)" },
      { "path": ["appKind"], "message": "Invalid enum value" }
    ],
    "requestId": "req_..."
  }
}
```

### 6.2 实体未声明

```json
{
  "ok": false,
  "error": {
    "code": "ENTITY_NOT_DECLARED",
    "message": "当前应用不存在实体 ticket",
    "details": { "entityName": "ticket", "availableEntities": ["customer", "booking"] },
    "retryable": false
  }
}
```

### 6.3 Run 忙

```json
{
  "ok": false,
  "error": {
    "code": "RUN_BUSY",
    "message": "当前 Agent 正在执行，请等待完成或停止后再发送",
    "retryable": true
  }
}
```

---

## 7. 数据一致性与迁移

- 所有 Schema 变更通过 Prisma Migration 提交，不手改线上 SQLite 表结构。
- 部署启动命令：`pnpm prisma migrate deploy`，不要在生产使用 `prisma db push` 或 `migrate dev`。
- JSON 字段虽然存为 String，但写入前必须通过对应 Zod Schema；读取时也必须 Parse，损坏数据要记录错误并返回明确 500，而不是让前端白屏。
- 删除 Project 使用数据库外键 Cascade；公开 API 不暴露删除 Project。
- 若未来切换 PostgreSQL：
  - 将 `String` JSON 改为 `JsonB`。
  - 将 SQLite 自增/cuid 主键策略保持为应用生成 CUID。
  - 检查大小写敏感搜索和 `contains` 行为。
  - 迁移前备份 SQLite，再用脚本导出/导入 EntityRecord 和 Spec。

---

## 8. 可观测的 API 验收清单

实现完成后至少用以下请求验证：

```bash
curl -s http://localhost:8787/api/health
curl -s http://localhost:8787/api/provider/status

curl -s -X POST http://localhost:8787/api/projects \
  -H 'Content-Type: application/json' \
  -d '{"prompt":"做一个客户跟进 CRM，包含客户名称、公司、状态、备注"}'

curl -N http://localhost:8787/api/runs/<runId>/events
curl -s http://localhost:8787/api/runs/<runId>/agent-messages
curl -s http://localhost:8787/api/runs/<runId>/negotiation

curl -s http://localhost:8787/api/projects/<projectId>/versions
curl -s http://localhost:8787/api/projects/<projectId>/queue
curl -s http://localhost:8787/api/projects/<projectId>/files

curl -s http://localhost:8787/api/projects/<projectId>/working-spec

curl -s -X POST http://localhost:8787/api/projects/<projectId>/data/customer \
  -H 'Content-Type: application/json' \
  -d '{"name":"测试客户","status":"新线索"}'

curl -s -X POST http://localhost:8787/api/projects/<projectId>/publish \
  -H 'Content-Type: application/json' \
  -d '{"slug":"demo-crm-xxxx"}'

curl -s http://localhost:8787/api/public/sites/demo-crm-xxxx
```
