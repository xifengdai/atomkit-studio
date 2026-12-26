import type { AppSpec } from './app-spec.js';

export type SeedRecord = Record<string, unknown>;

export function getSeedRecords(spec: AppSpec): Record<string, SeedRecord[]> {
  const byEntity: Record<string, SeedRecord[]> = {};
  for (const entity of spec.entities) byEntity[entity.name] = [];

  if (spec.templateId === 'crm' || spec.entities.some((entity) => entity.name === 'Contact')) {
    byEntity.Contact = [
      { id: 'seed_contact_1', name: '林梅', email: 'maya@northwind.example', phone: '+1 555 014 2201', company: '北风工作室', status: '已确认', lastContactAt: '2026-12-22', notes: '安全评审后希望开通团队试点。' },
      { id: 'seed_contact_2', name: '周丹', email: 'daniel@blueriver.example', phone: '+1 555 014 8842', company: '蓝河诊所', status: '沟通中', lastContactAt: '2026-12-24', notes: '对预约和提醒功能感兴趣。' },
      { id: 'seed_contact_3', name: '艾莎', email: 'aisha@brightlabs.example', phone: '+1 555 019 0034', company: '明亮实验室', status: '新客户', lastContactAt: '2026-12-25', notes: '来自发现页画廊的 inbound 线索。' },
    ];
    byEntity.Deal = [
      { id: 'seed_deal_1', title: '工作室年度方案', contactName: '林梅', amount: 18000, stage: '方案报价', dueDate: '2027-01-15' },
      { id: 'seed_deal_2', title: '诊所预约系统推广', contactName: '周丹', amount: 9600, stage: '商务谈判', dueDate: '2027-01-08' },
    ];
  }

  if (spec.templateId === 'cafe' || spec.entities.some((entity) => entity.name === 'Booking')) {
    byEntity.Booking = [
      { id: 'seed_booking_1', name: '林薇', phone: '+1 555 010 7788', date: '2026-12-26', time: '09:30', partySize: 2, seating: '露台', notes: '两杯咖啡和杏仁可颂。' },
      { id: 'seed_booking_2', name: '索菲亚', phone: '+1 555 011 2045', date: '2026-12-27', time: '12:30', partySize: 4, seating: '室内', notes: '一位素食客人。' },
    ];
    byEntity.MenuItem = [
      { id: 'seed_menu_1', name: '海港馥芮白', category: '咖啡', price: 4.8, description: '双份浓缩配丝滑奶泡。', available: true },
      { id: 'seed_menu_2', name: '杏仁可颂', category: '烘焙', price: 5.5, description: '二次烘烤，夹杏仁奶油。', available: true },
    ];
  }

  if (spec.templateId === 'tasks' || spec.entities.some((entity) => entity.name === 'Task')) {
    byEntity.Task = [
      { id: 'seed_task_1', title: '起草新人入职清单', status: '进行中', priority: '高', dueDate: '2026-12-27', description: '覆盖项目创建、对话修改和发布。' },
      { id: 'seed_task_2', title: '在手机上复查公开运行时', status: '待办', priority: '中', dueDate: '2026-12-29', description: '在 390px 宽度下检查表单、表格和导航。' },
      { id: 'seed_task_3', title: '准备演示脚本', status: '已完成', priority: '紧急', dueDate: '2026-12-25', description: '三分钟评审路径。' },
    ];
  }

  if (spec.templateId === 'feedback' || spec.entities.some((entity) => entity.name === 'Feedback')) {
    byEntity.Feedback = [
      { id: 'seed_feedback_1', customerName: '评审员 A', email: 'reviewer-a@example.com', rating: 5, category: '产品', message: '生成的 CRM 表格在刷新后仍能显示新增记录。', wouldRecommend: true },
      { id: 'seed_feedback_2', customerName: '评审员 B', email: 'reviewer-b@example.com', rating: 4, category: '网站', message: '历史 Diff 和恢复操作很容易理解。', wouldRecommend: true },
    ];
  }

  if (spec.entities.some((entity) => entity.name === 'Lead')) {
    byEntity.Lead = [
      { id: 'seed_lead_1', name: '李乔丹', email: 'jordan@example.com', company: 'Demo 创投', useCase: '在没有后端团队的情况下上线一个预订产品。' },
    ];
  }

  return byEntity;
}
