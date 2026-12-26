import {
  Users,
  Coffee,
  ClipboardList,
  Rocket,
  CalendarDays,
  BarChart3,
  HelpCircle,
  Store,
  type LucideIcon,
} from 'lucide-react';

export interface StarterTemplate {
  id: string;
  name: string;
  category: 'Landing Page' | 'Tool/Dashboard' | 'Full Website' | 'Guided Flow';
  description: string;
  prompt: string;
  appKind: 'landing' | 'tool' | 'dashboard' | 'mixed';
  gradient: string;
  icon: LucideIcon;
  tags: string[];
}

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'crm',
    name: 'Acme 客户 CRM',
    category: 'Tool/Dashboard',
    description: '客户线索、跟进状态、金额与下次回访，支持新增和搜索。',
    prompt: '创建一个中文客户跟进 CRM：包含客户名称、公司、邮箱、状态（新线索/跟进中/已成交/已流失）、意向金额、下次跟进和备注；首页展示统计、客户表格和新增客户表单。',
    appKind: 'dashboard',
    gradient: 'linear-gradient(135deg,#4f46e5,#06b6d4)',
    icon: Users,
    tags: ['CRM', 'CRUD', 'Agent 协商'],
    // CRM/CRUD are universal product/engineering acronyms and stay untranslated.
  },
  {
    id: 'cafe-booking',
    name: '演示咖啡馆预订',
    category: 'Full Website',
    description: '咖啡店官网、菜单亮点、预订表单和预订记录管理。',
    prompt: '创建一个温暖风格的 Demo Cafe 咖啡店官网与预订应用：包含 Hero、招牌咖啡卡片、门店特色、常见问题、预订表单（姓名、电话、日期、人数、备注），并在后台表格查看预订。',
    appKind: 'mixed',
    gradient: 'linear-gradient(135deg,#92400e,#f59e0b)',
    icon: Coffee,
    tags: ['在线预订', '落地页', '表单'],
  },
  {
    id: 'guided-questions',
    name: '引导式项目简报',
    category: 'Guided Flow',
    description: 'Agent 先提出单选/多选/文本题，再生成活动管理应用。',
    prompt: '我想做一个活动报名管理工具。请先通过 Questions 询问活动类型、需要收集的信息和是否需要签到，再生成包含活动介绍、报名表单和报名记录表格的应用。',
    appKind: 'tool',
    gradient: 'linear-gradient(135deg,#0f766e,#84cc16)',
    icon: HelpCircle,
    tags: ['问题卡片', '交互恢复'],
  },
  {
    id: 'saas-landing',
    name: '产品发布页',
    category: 'Landing Page',
    description: 'SaaS 产品发布页：Hero、功能、数据、FAQ 和 CTA。',
    prompt: '创建一个现代 SaaS 产品发布官网，包含醒目的 Hero、3 个核心功能、产品数据、客户常见问题、底部 CTA 和页脚，主色使用靛蓝与青色。',
    appKind: 'landing',
    gradient: 'linear-gradient(135deg,#1d4ed8,#8b5cf6)',
    icon: Rocket,
    tags: ['落地页', '市场营销'],
  },
  {
    id: 'appointment',
    name: '服务预约管理',
    category: 'Tool/Dashboard',
    description: '服务预约、日期选择、状态流转和客户联系方式。',
    prompt: '创建一个小型服务预约管理应用：客户可以提交姓名、服务类型、预约日期、时间段和问题描述；管理员可以在表格中更新预约状态并删除记录。',
    appKind: 'tool',
    gradient: 'linear-gradient(135deg,#be123c,#fb7185)',
    icon: CalendarDays,
    tags: ['在线预约', 'CRUD'],
  },
  {
    id: 'survey-dashboard',
    name: '反馈看板',
    category: 'Tool/Dashboard',
    description: '反馈收集表、反馈列表、分类统计和简单图表。',
    prompt: '创建一个产品反馈看板：用户提交标题、类型、优先级和详细描述；首页显示反馈总数、待处理数量、按类型展示的 CSS 图表，以及可搜索和编辑的反馈表格。',
    appKind: 'dashboard',
    gradient: 'linear-gradient(135deg,#0f172a,#334155)',
    icon: BarChart3,
    tags: ['仪表盘', '图表'],
  },
  {
    id: 'task-board',
    name: '团队任务清单',
    category: 'Tool/Dashboard',
    description: '轻量任务清单：负责人、优先级、截止日期和状态。',
    prompt: '创建一个团队任务管理应用，包含任务标题、负责人、优先级、状态、截止日期和说明；提供任务表格、新增任务表单和状态统计卡片。',
    appKind: 'tool',
    gradient: 'linear-gradient(135deg,#7c3aed,#ec4899)',
    icon: ClipboardList,
    tags: ['任务管理', 'CRUD'],
  },
  {
    id: 'local-shop',
    name: '社区小店官网',
    category: 'Full Website',
    description: '社区小店官网、商品卡片、到店咨询和联系表单。',
    prompt: '创建一个社区生活商店官网，展示店内精选商品卡片、服务特色、营业时间、常见问题和联系咨询表单，风格亲切、圆角、适合手机浏览。',
    appKind: 'mixed',
    gradient: 'linear-gradient(135deg,#166534,#22c55e)',
    icon: Store,
    tags: ['商店', '移动端'],
  },
];

export function getTemplate(id: string | null): StarterTemplate | undefined {
  return STARTER_TEMPLATES.find((template) => template.id === id);
}
