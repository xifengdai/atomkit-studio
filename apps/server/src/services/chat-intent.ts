const STRONG_EDIT_REQUEST_PATTERN = /(?:增加|新增|添加|加一个|加个|创建|新建|生成一个|做一个|制作|设计|实现|修改|改成|改为|改下|调整|更换|替换|删除|移除|去掉|重命名|命名为|设置成|配置成|\b(?:add|create|implement|delete|remove|rename|configure)\b)/i;

// Status words followed by UI/code nouns are questions about editing or inspecting
// an attribute, not requests for the current generation progress report.
const ATTRIBUTIVE_STATUS_PATTERN = /(?:progress|status|state|进度|进展|状态|情况)\s*(?:的)?\s*(?:color|colour|badge|field|column|indicator|dot|bar|toggle|icon|label|code|component|text|value|option|options|颜色|色值|徽章|字段|列|指示器|圆点|进度条|开关|图标|标签|代码|组件|文案|数值|选项)/i;

const CHINESE_STATUS_NOUN = '(?:进度|进展|状态|情况)';
const CHINESE_STATUS_CONTEXT_TOKENS = [
  '当前', '现在', '目前', '最新', '这会儿', '这个', '那个', '本', '项目', '应用',
  '生成', '构建', '处理', '运行', 'agent', '任务', 'run', '啥', '什么', '怎么样',
  '怎样', '如何', '的', '一下', '下', '帮我', '帮忙', '给我', '请问', '问一下',
  '问下', '看看', '看下', '查看', '检查', '了解', '汇报', '报告', '说一下', '说下', '看',
].join('|');
const CHINESE_STATUS_PREFIX = `(?:(?:${CHINESE_STATUS_CONTEXT_TOKENS})\\s*){0,14}`;
const CHINESE_STATUS_TAIL = '(?:如何|怎么样|怎样|是什么|怎么样了|如何了|怎样了|咋样|啥|什么)?(?:报告|汇报|情况)?(?:了|呀|啊|吧|呢|吗|嘛)?[?？]?$';

const STATUS_PATTERNS: RegExp[] = [
  new RegExp(`^${CHINESE_STATUS_PREFIX}${CHINESE_STATUS_NOUN}${CHINESE_STATUS_TAIL}`),
  /(?:进度|进展|状态|情况)?(?:现在|当前|目前|这会儿)?(?:做到|进行到|处理到|生成到|跑到|进展到|推进到|到)哪(?:里|儿|一步|些)?(?:了)?[?？]?$/,
  /^(?:最新|当前|现在|目前)?(?:的)?(?:进度|进展|状态|情况)(?:更新|变化|变动)?(?:了)?(?:吗|么|没有|没)?[?？]?$/,
  /(?:完成|结束|成功|跑完|处理完|搞定|弄好|做好|搞好|做完|弄完|干完|好)(?:了)?(?:(?:吗|么|没有|没)[?？]?|[?？])$/,
  /^(?:最新|当前|现在|目前|这个|那个)?\s*(?:的)?\s*(?:run|agent|task|job|任务|运行)?\s*(?:怎么样|咋样|如何|什么情况|啥情况|状态|进度|进展)(?:了)?[?？]?$/i,
  /^(?:现在|当前|目前|这会儿)?\s*(?:还在|在|还)?\s*(?:跑|运行|处理|生成|执行|工作)(?:中|着|完|好)?了?(?:(?:吗|么|没有|没|嘛)[?？]?|[?？])$/,
  /^(?:还需要|还要|还得|大概还需要|大概还要|大约还要)?\s*(?:多久|多长时间|多少时间|几分钟)(?:能|才|可以|才能)?(?:完成|结束|跑完|处理好|搞定|好)?[?？]?$/,
  /^(?:current|latest)?\s*(?:project|app|application|agent|run|generation|build|task|job)?\s*(?:progress|status|state)\s*(?:report|update)?\s*[?]?$/i,
  /^(?:what|how)(?:'s|\s+(?:is|are|was|were))\s+(?:the|this|my|that)?\s*(?:current|latest)?\s*(?:project|app|application|agent|run|generation|build|task|job)?\s*(?:progress|status|state)\s*(?:of\s+(?:the|this|my|that)?\s*(?:project|app|application|agent|run|generation|build|task|job|build))?\s*(?:report|update)?\s*[?]?$/i,
  /^(?:give|show|tell)\s+(?:me|us)\s+(?:the\s+)?(?:current|latest)?\s*(?:project|app|application|agent|run|generation|build|task|job)?\s*(?:progress|status|state)\s*(?:report|update)?\s*[?]?$/i,
  /^how\s+is\s+it\s+going\??$/i,
  /^how(?:'s|\s+(?:is|are|was|were))\s+(?:it|you|the\s+(?:current|latest)?\s*(?:project|app|application|agent|run|generation|build|task|job|build))\s+going\??$/i,
  /^(?:is|are|was|were|has|have)\s+(?:it|this|that|you|the|my)?\s*(?:current|latest)?\s*(?:project|app|application|agent|run|generation|build|task|job)?\s*(?:done|finished|complete|completed|still\s+running|running|in\s+progress)\??$/i,
];

export function isProgressStatusPrompt(content: string): boolean {
  const normalized = content.trim().toLowerCase();
  if (!normalized || normalized.length > 500) return false;

  const compact = normalized.replace(/[\s,.!?，。！？、~～:：;；'"“”‘’()（）[\]{}_-]+/g, '');
  if (ATTRIBUTIVE_STATUS_PATTERN.test(normalized) || ATTRIBUTIVE_STATUS_PATTERN.test(compact)) {
    return false;
  }

  const looksLikeStatus = STATUS_PATTERNS.some((pattern) => pattern.test(normalized) || pattern.test(compact));
  if (!looksLikeStatus) return false;

  // Anchored status patterns are already precise; this override keeps an
  // explicit imperative edit (for example "add a status field") on the edit path.
  return !STRONG_EDIT_REQUEST_PATTERN.test(normalized);
}
