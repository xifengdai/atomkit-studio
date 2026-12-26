import type { AppSpec } from './app-spec.js';

export type TemplateId = 'crm' | 'cafe' | 'tasks' | 'feedback' | 'landing';

export interface TemplateMeta {
  id: TemplateId;
  name: string;
  category: string;
  description: string;
  prompt: string;
  accent: string;
  icon: string;
}

export const TEMPLATES: TemplateMeta[] = [
  {
    id: 'crm',
    name: 'Acme 客户 CRM',
    category: '销售',
    description: '联系人、商机、跟进日期与销售管道工作台。',
    prompt: '搭建一个客户跟进 CRM，包含联系人、商机、状态和清爽的蓝色仪表盘。',
    accent: '#2563eb',
    icon: 'briefcase',
  },
  {
    id: 'cafe',
    name: '海港咖啡馆',
    category: '预订',
    description: '咖啡馆官网、菜单卡片、私密订座请求与营业常见问题。',
    prompt: '创建一个温暖的咖啡馆网站，包含菜单精选和餐位预订表单。',
    accent: '#b45309',
    icon: 'coffee',
  },
  {
    id: 'tasks',
    name: 'Flow 任务看板',
    category: '效率',
    description: '任务看板数据模型、优先级、截止日期与团队统计。',
    prompt: '做一个任务追踪工具，包含优先级、状态、截止日期和专注的效率界面。',
    accent: '#7c3aed',
    icon: 'check-square',
  },
  {
    id: 'feedback',
    name: 'Loop 反馈板',
    category: '调研',
    description: '客户反馈表单、评分、分类与回复记录表。',
    prompt: '搭建一个客户反馈收集应用，包含评分和回复记录表。',
    accent: '#0f766e',
    icon: 'message-square',
  },
  {
    id: 'landing',
    name: 'Nova 发布页',
    category: '市场',
    description: '原创产品落地页，包含特性、常见问题、行动号召与候补名单收集。',
    prompt: '设计一个现代 SaaS 落地页，包含特性卡片、常见问题和候补名单表单。',
    accent: '#db2777',
    icon: 'rocket',
  },
];

const crmSpec: AppSpec = {
  schemaVersion: '1.0',
  name: 'Acme 客户 CRM',
  description: '一个聚焦客户与商机管理的轻量客户关系工作台。',
  templateId: 'crm',
  theme: { mode: 'light', primaryColor: '#2563eb', accentColor: '#0ea5e9', radius: 16, font: 'inter', density: 'comfortable' },
  navigation: {
    brand: 'Acme 客户 CRM',
    items: [
      { label: '总览', pageId: 'page_home', icon: 'layout-dashboard' },
      { label: '客户', pageId: 'page_customers', icon: 'users' },
      { label: '商机', pageId: 'page_deals', icon: 'target' },
    ],
  },
  pages: [
    {
      id: 'page_home',
      title: '总览',
      slug: 'home',
      blocks: [
        { id: 'hero_home', type: 'hero', eyebrow: '客户工作台', title: '让每一段客户关系，都清晰地向前推进。', subtitle: '在一个快速的工作台里跟踪联系人、下一步跟进与商机。', primaryCtaLabel: '新增客户', primaryCtaPageId: 'page_customers', secondaryCtaLabel: '查看商机', secondaryCtaPageId: 'page_deals' },
        { id: 'stats_home', type: 'stats', items: [
          { label: '活跃联系人', value: '1,248', hint: '本月新增 128' },
          { label: '进行中商机', value: '36', hint: '管道金额 ¥8.4 万' },
          { label: '今日待跟进', value: '9', hint: '3 条已逾期' },
          { label: '赢单率', value: '42%', hint: '较上季度 +6%' },
        ] },
        { id: 'features_home', type: 'features', title: '为真正跟进到底而设计的精简 CRM', subtitle: '生成的应用把真实记录存入 SQLite，而不是渲染静态演示卡片。', items: [
          { icon: 'users', title: '联系人上下文', description: '公司、来源、状态和最近联系时间都集中在每位客户身旁。' },
          { icon: 'target', title: '管道一目了然', description: '用阶段、金额和预计成交日期为商机建模。' },
          { icon: 'calendar', title: '跟进有纪律', description: '日期字段与状态让下一步行动清晰可见。' },
          { icon: 'shield-check', title: '记录经过校验', description: '服务端字段白名单与 Zod 校验共同保护数据。' },
        ] },
        { id: 'cta_home', type: 'cta', title: '从今天价值最高的一次跟进开始。', description: '打开客户页并新增一位真实联系人；记录在刷新和服务重启后依然保留。', buttonLabel: '新建联系人', targetPageId: 'page_customers' },
        { id: 'footer_home', type: 'footer', text: 'AtomKit 生成的 CRM 演示', links: [{ label: '客户', pageId: 'page_customers' }, { label: '商机', pageId: 'page_deals' }] },
      ],
    },
    {
      id: 'page_customers',
      title: '客户',
      slug: 'customers',
      description: '创建并浏览客户记录。',
      blocks: [
        { id: 'form_contact', type: 'recordForm', entityName: 'Contact', title: '新增客户', submitLabel: '保存客户', successMessage: '客户已保存到演示数据库。' },
        { id: 'table_contact', type: 'entityTable', entityName: 'Contact', title: '客户记录', allowCreate: true, allowEdit: true, allowDelete: true, pageSize: 8, searchFields: ['name', 'company', 'email', 'status'] },
      ],
    },
    {
      id: 'page_deals',
      title: '商机',
      slug: 'deals',
      description: '跟踪销售机会与阶段。',
      blocks: [
        { id: 'stats_deals', type: 'stats', items: [
          { label: '管道金额', value: '¥84,200' },
          { label: '谈判中', value: '8' },
          { label: '本月赢单', value: '14' },
          { label: '平均周期', value: '18 天' },
        ] },
        { id: 'form_deal', type: 'recordForm', entityName: 'Deal', title: '新增商机', submitLabel: '保存商机' },
        { id: 'table_deal', type: 'entityTable', entityName: 'Deal', title: '商机管道', allowCreate: true, allowEdit: true, allowDelete: true, pageSize: 8 },
      ],
    },
  ],
  entities: [
    {
      name: 'Contact', label: '客户', labelPlural: '客户', icon: 'users', description: '一位客户或销售线索。',
      fields: [
        { name: 'name', label: '姓名', type: 'text', required: true, placeholder: '李雷' },
        { name: 'email', label: '邮箱', type: 'email', required: true, placeholder: 'name@example.com' },
        { name: 'phone', label: '电话', type: 'phone', placeholder: '+86 138 0000 0000' },
        { name: 'company', label: '公司', type: 'text', placeholder: 'Acme 集团' },
        { name: 'status', label: '状态', type: 'select', required: true, options: ['新客户', '已确认', '沟通中', '已成交', '已流失'], defaultValue: '新客户' },
        { name: 'lastContactAt', label: '最近联系时间', type: 'date' },
        { name: 'notes', label: '备注', type: 'textarea', placeholder: '背景、下一步、偏好……' },
      ],
    },
    {
      name: 'Deal', label: '商机', labelPlural: '商机', icon: 'target',
      fields: [
        { name: 'title', label: '商机标题', type: 'text', required: true, placeholder: '年度工作台采购方案' },
        { name: 'contactName', label: '联系人', type: 'text', required: true },
        { name: 'amount', label: '金额', type: 'number', placeholder: '12000' },
        { name: 'stage', label: '阶段', type: 'select', required: true, options: ['初步接触', '方案报价', '商务谈判', '已成交', '已流失'], defaultValue: '初步接触' },
        { name: 'dueDate', label: '预计成交日期', type: 'date' },
      ],
    },
  ],
  settings: { language: 'zh-CN', publicCreation: true, showBranding: true },
};

const cafeSpec: AppSpec = {
  schemaVersion: '1.0',
  name: '海港咖啡馆',
  description: '一家温暖的社区咖啡馆网站，包含菜单精选与在线订座。',
  templateId: 'cafe',
  theme: { mode: 'light', primaryColor: '#b45309', accentColor: '#65a30d', radius: 22, font: 'rounded', density: 'comfortable' },
  navigation: { brand: '海港咖啡馆', items: [
    { label: '门店', pageId: 'page_home', icon: 'coffee' },
    { label: '菜单', pageId: 'page_menu', icon: 'utensils' },
    { label: '订座', pageId: 'page_book', icon: 'calendar-check' },
  ] },
  pages: [
    { id: 'page_home', title: '门店', slug: 'home', blocks: [
      { id: 'hero_cafe', type: 'hero', eyebrow: '咖啡 · 早午餐 · 海港景观', title: '缓慢的早晨、明亮的杯子，以及值得分享的餐盘。', subtitle: '一个可交互的咖啡馆体验，带真实的订座台账和可编辑的菜单数据。', primaryCtaLabel: '预订餐位', primaryCtaPageId: 'page_book', secondaryCtaLabel: '查看菜单', secondaryCtaPageId: 'page_menu' },
      { id: 'features_cafe', type: 'features', items: [
        { icon: 'coffee', title: '店内烘焙浓缩', description: '季节性豆子、丝滑奶咖与手冲选择。' },
        { icon: 'croissant', title: '每日新鲜烘焙', description: '可颂、酸种面包与素食早午餐盘。' },
        { icon: 'sun', title: '海港露台', description: '天气宜人时开放允许宠物进入的户外座位。' },
      ] },
      { id: 'cards_menu_preview', type: 'cards', title: '今日精选', items: [
        { icon: 'coffee', title: '海港馥芮白', body: '双份低因浓缩、蒸奶与可可。', tag: '招牌' },
        { icon: 'croissant', title: '杏仁可颂', body: '二次烘烤，夹满烤杏仁奶油。', tag: '烘焙' },
        { icon: 'salad', title: '绿意花园盘', body: '香草、水波蛋、籽类与柑橘酱汁。', tag: '素食' },
      ] },
      { id: 'stats_cafe', type: 'stats', items: [
        { label: '每日营业', value: '7:30–17:00' },
        { label: '餐位', value: '28' },
        { label: '评分', value: '4.8/5' },
        { label: '欢迎散客', value: '是' },
      ] },
      { id: 'faq_cafe', type: 'faq', title: '到店之前', items: [
        { question: '可以预订餐位吗？', answer: '可以。请使用订座页面；提交内容会保存在演示数据库中。' },
        { question: '可以修改用餐人数吗？', answer: '重新创建一条预订，或在表单下方的表格中编辑预订记录。' },
        { question: '有无障碍通道吗？', answer: '海港入口无台阶，并提供无障碍洗手间。' },
      ] },
      { id: 'cta_cafe', type: 'cta', title: '预订下一顿放松的早午餐。', description: '预订表单完全可交互，刷新页面后记录依然保留。', buttonLabel: '立即预订', targetPageId: 'page_book' },
      { id: 'footer_cafe', type: 'footer', text: '海港咖啡馆演示 · 码头巷 18 号', links: [{ label: '菜单', pageId: 'page_menu' }, { label: '预订', pageId: 'page_book' }] },
    ] },
    { id: 'page_menu', title: '菜单', slug: 'menu', blocks: [
      { id: 'cards_menu_full', type: 'cards', title: '菜单精选', subtitle: '可以在下方新增和编辑菜品记录。', items: [
        { title: '浓缩咖啡', body: '均衡、清甜而直接。', tag: '咖啡 · ¥3.5' },
        { title: '馥芮白', body: '丝滑奶泡配双份浓缩。', tag: '咖啡 · ¥4.8' },
        { title: '当日手冲', body: '单一产地的季节萃取。', tag: '咖啡 · ¥4.2' },
        { title: '杏仁可颂', body: '酥脆层次与杏仁奶油。', tag: '烘焙 · ¥5.5' },
        { title: '花园餐盘', body: '时令蔬菜、香草与鸡蛋。', tag: '早午餐 · ¥14' },
        { title: '烟熏鱼吐司', body: '酸种面包、莳萝、柠檬与水瓜柳。', tag: '早午餐 · ¥16' },
      ] },
      { id: 'form_menu_item', type: 'recordForm', entityName: 'MenuItem', title: '新增菜品', submitLabel: '加入菜单' },
      { id: 'table_menu_item', type: 'entityTable', entityName: 'MenuItem', title: '菜品列表', pageSize: 10 },
    ] },
    { id: 'page_book', title: '订座', slug: 'book', blocks: [
      { id: 'form_booking', type: 'recordForm', entityName: 'Booking', title: '预订请求', subtitle: '不会向真实餐厅发送预订；这是一个持久化的产品演示。', submitLabel: '申请订座', successMessage: '预订已保存。本演示中的咖啡馆团队可以在下方查看。' },
      { id: 'table_booking', type: 'entityTable', entityName: 'Booking', title: '预订台账', allowCreate: true, allowEdit: true, allowDelete: true, pageSize: 8 },
    ] },
  ],
  entities: [
    { name: 'Booking', label: '预订', labelPlural: '预订', icon: 'calendar-check', fields: [
      { name: 'name', label: '姓名', type: 'text', required: true },
      { name: 'phone', label: '电话', type: 'phone', required: true },
      { name: 'date', label: '日期', type: 'date', required: true },
      { name: 'time', label: '时间', type: 'select', required: true, options: ['08:00', '09:30', '11:00', '12:30', '14:00', '15:30'] },
      { name: 'partySize', label: '用餐人数', type: 'number', required: true, defaultValue: 2 },
      { name: 'seating', label: '座位偏好', type: 'select', options: ['无偏好', '室内', '露台', '无障碍桌'], defaultValue: '无偏好' },
      { name: 'notes', label: '备注', type: 'textarea', placeholder: '过敏信息、儿童椅、庆祝安排……' },
    ] },
    { name: 'MenuItem', label: '菜品', labelPlural: '菜品', icon: 'utensils', fields: [
      { name: 'name', label: '菜品名称', type: 'text', required: true },
      { name: 'category', label: '分类', type: 'select', required: true, options: ['咖啡', '烘焙', '早午餐', '饮品', '甜点'] },
      { name: 'price', label: '价格', type: 'number', required: true },
      { name: 'description', label: '描述', type: 'textarea' },
      { name: 'available', label: '今日供应', type: 'boolean', defaultValue: true },
    ] },
  ],
  settings: { language: 'zh-CN', publicCreation: true, showBranding: true },
};

const tasksSpec: AppSpec = {
  schemaVersion: '1.0', name: 'Flow 任务看板', description: '一个让团队保持专注的安静任务追踪器。', templateId: 'tasks',
  theme: { mode: 'light', primaryColor: '#7c3aed', accentColor: '#06b6d4', radius: 18, font: 'inter' },
  navigation: { brand: 'Flow 任务看板', items: [{ label: '工作台', pageId: 'page_tasks', icon: 'check-square' }] },
  pages: [{ id: 'page_tasks', title: '工作台', slug: 'tasks', blocks: [
    { id: 'hero_tasks', type: 'hero', eyebrow: '专注的团队工作台', title: '把计划变成完成的任务。', subtitle: '创建、更新并完成真实任务，演示数据会持久保存。', primaryCtaLabel: '新建任务', primaryCtaPageId: 'page_tasks' },
    { id: 'stats_tasks', type: 'stats', items: [
      { label: '今日', value: '12' }, { label: '进行中', value: '5' }, { label: '已完成', value: '28' }, { label: '已逾期', value: '2' },
    ] },
    { id: 'features_tasks', type: 'features', items: [
      { icon: 'flag', title: '优先级字段', description: '把紧急工作与锦上添花的想法区分开。' },
      { icon: 'calendar', title: '截止日期', description: '让截止时间在表格中清晰可见、可排序。' },
      { icon: 'database', title: '持久化记录', description: '每个任务都经过校验并存储在 SQLite 中。' },
    ] },
    { id: 'form_task', type: 'recordForm', entityName: 'Task', title: '创建任务', submitLabel: '添加任务' },
    { id: 'table_task', type: 'entityTable', entityName: 'Task', title: '全部任务', pageSize: 10 },
  ] }],
  entities: [{ name: 'Task', label: '任务', labelPlural: '任务', icon: 'check-square', fields: [
    { name: 'title', label: '标题', type: 'text', required: true },
    { name: 'status', label: '状态', type: 'select', required: true, options: ['待办', '进行中', '已完成', '已阻塞'], defaultValue: '待办' },
    { name: 'priority', label: '优先级', type: 'select', required: true, options: ['低', '中', '高', '紧急'], defaultValue: '中' },
    { name: 'dueDate', label: '截止日期', type: 'date' },
    { name: 'description', label: '描述', type: 'textarea' },
  ] }],
};

const feedbackSpec: AppSpec = {
  schemaVersion: '1.0', name: 'Loop 反馈板', description: '收集并查看客户反馈。', templateId: 'feedback',
  theme: { mode: 'light', primaryColor: '#0f766e', accentColor: '#f59e0b', radius: 20, font: 'rounded' },
  navigation: { brand: 'Loop 反馈板', items: [
    { label: '总览', pageId: 'page_home', icon: 'bar-chart' },
    { label: '提交反馈', pageId: 'page_new', icon: 'message-square' },
  ] },
  pages: [
    { id: 'page_home', title: '总览', slug: 'home', blocks: [
      { id: 'hero_feedback', type: 'hero', eyebrow: '客户倾听闭环', title: '让反馈落入一张真实的数据表。', subtitle: '一个精简的调研工具，包含评分、分类与持久化回复。', primaryCtaLabel: '分享反馈', primaryCtaPageId: 'page_new' },
      { id: 'stats_feedback', type: 'stats', items: [{ label: '回复数', value: '342' }, { label: '平均评分', value: '4.6' }, { label: '推荐率', value: '88%' }, { label: '待归纳主题', value: '7' }] },
      { id: 'cards_feedback', type: 'cards', title: '团队可以收集什么', items: [
        { title: '结构化评分', body: '数字分数字段由服务端校验。' },
        { title: '分类趋势', body: '选择字段让筛选与表格复核更轻松。' },
        { title: '跟进上下文', body: '可选的留言与联系方式保留完整来龙去脉。' },
      ] },
      { id: 'cta_feedback', type: 'cta', title: '试试反馈表单。', buttonLabel: '填写反馈', targetPageId: 'page_new' },
    ] },
    { id: 'page_new', title: '提交反馈', slug: 'new-feedback', blocks: [
      { id: 'form_feedback', type: 'recordForm', entityName: 'Feedback', title: '你的反馈', submitLabel: '提交回复', successMessage: '感谢你的反馈——回复已保存到演示数据库。' },
      { id: 'table_feedback', type: 'entityTable', entityName: 'Feedback', title: '最近回复', pageSize: 8 },
    ] },
  ],
  entities: [{ name: 'Feedback', label: '反馈', labelPlural: '反馈回复', icon: 'message-square', fields: [
    { name: 'customerName', label: '姓名', type: 'text', required: true },
    { name: 'email', label: '邮箱', type: 'email' },
    { name: 'rating', label: '评分 1–5', type: 'number', required: true },
    { name: 'category', label: '分类', type: 'select', required: true, options: ['产品', '服务', '网站', '定价', '其他'] },
    { name: 'message', label: '反馈内容', type: 'textarea', required: true },
    { name: 'wouldRecommend', label: '是否愿意推荐', type: 'boolean', defaultValue: true },
  ] }],
};

const landingSpec: AppSpec = {
  schemaVersion: '1.0', name: 'Nova 发布页', description: '一个现代产品发布落地页，支持候补名单收集。', templateId: 'landing',
  theme: { mode: 'dark', primaryColor: '#db2777', accentColor: '#8b5cf6', radius: 24, font: 'inter' },
  navigation: { brand: 'Nova 发布页', items: [{ label: '产品', pageId: 'page_home', icon: 'rocket' }, { label: '加入', pageId: 'page_join', icon: 'mail' }] },
  pages: [
    { id: 'page_home', title: '产品', slug: 'home', blocks: [
      { id: 'hero_landing', type: 'hero', eyebrow: '现已开放早期体验', title: '几分钟内发布一个精致的产品体验。', subtitle: 'Nova 把受约束的产品规格变成真实可交互的网站与数据服务。', primaryCtaLabel: '加入候补名单', primaryCtaPageId: 'page_join', secondaryCtaLabel: '查看特性', secondaryCtaPageId: 'page_home' },
      { id: 'features_landing', type: 'features', title: '完成一个可信演示所需的一切', items: [
        { icon: 'layout', title: '响应式运行时', description: '一个运行时渲染页面、区块、表单与数据表。' },
        { icon: 'database', title: '持久化记录', description: 'SQLite 存储配合服务端校验。' },
        { icon: 'git-branch', title: '版本历史', description: '不可变版本、差异对比与非破坏式恢复。' },
        { icon: 'share-2', title: '公开发布', description: '发布到稳定的 /p/:slug 路由并允许 Remix。' },
      ] },
      { id: 'stats_landing', type: 'stats', items: [{ label: '区块', value: '12' }, { label: 'Agent 角色', value: '4+' }, { label: '配置', value: '零配置' }, { label: '模式', value: '离线可用' }] },
      { id: 'faq_landing', type: 'faq', title: '常见问题', items: [
        { question: '这是静态样机吗？', answer: '不是。表单和表格读写的是持久化的项目级记录。' },
        { question: '可以使用真实模型吗？', answer: '可以。配置火山方舟 Agent Plan 或 OpenAI 兼容 Key 即可；离线规则 Agent 使用同一套协议。' },
        { question: '可以导出结果吗？', answer: 'Code 工作台可把 AppSpec 及派生的 API/Schema 工件导出为 JSON。' },
      ] },
      { id: 'cta_landing', type: 'cta', title: '下一个演示，不必从空白页开始。', buttonLabel: '加入候补名单', targetPageId: 'page_join' },
      { id: 'footer_landing', type: 'footer', text: 'Nova 发布页 · AtomKit Studio 演示' },
    ] },
    { id: 'page_join', title: '加入', slug: 'join', blocks: [
      { id: 'form_lead', type: 'recordForm', entityName: 'Lead', title: '加入早期体验名单', submitLabel: '预留我的名额', successMessage: '你已进入演示候补名单，记录已保存在本地。' },
      { id: 'table_lead', type: 'entityTable', entityName: 'Lead', title: '候补名单记录', pageSize: 8 },
    ] },
  ],
  entities: [{ name: 'Lead', label: '候补线索', labelPlural: '候补线索', icon: 'mail', fields: [
    { name: 'name', label: '姓名', type: 'text', required: true },
    { name: 'email', label: '工作邮箱', type: 'email', required: true },
    { name: 'company', label: '公司', type: 'text' },
    { name: 'useCase', label: '你想搭建什么？', type: 'textarea' },
  ] }],
};

const specs: Record<TemplateId, AppSpec> = { crm: crmSpec, cafe: cafeSpec, tasks: tasksSpec, feedback: feedbackSpec, landing: landingSpec };

export function getTemplateMeta(id: string): TemplateMeta | undefined {
  return TEMPLATES.find((template) => template.id === id);
}

export function createTemplateSpec(templateId: TemplateId | string, appName?: string): AppSpec {
  const base = specs[templateId as TemplateId] ?? landingSpec;
  const spec: AppSpec = structuredClone(base);
  if (appName?.trim()) {
    spec.name = appName.trim();
    spec.navigation.brand = spec.name;
  }
  return spec;
}
