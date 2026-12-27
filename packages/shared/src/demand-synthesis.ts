import type { AppSpec, FeatureItem } from './app-spec.js';

/**
 * Demand-driven AppSpec synthesis.
 *
 * Unlike the five preset templates, a synthesized spec is assembled from the
 * user's prompt requirements: detected capabilities become blocks/features and
 * the requested app name/theme are applied. The only special capability consumed
 * here is the generic `game2048` runtime block; it is not exposed as a
 * template-library entry.
 */

export type DemandKind = 'game2048';

export interface DemandSpecInput {
  prompt: string;
  appName: string;
  primaryColor?: string;
  mode?: 'light' | 'dark';
  radius?: number;
}

interface RequirementRule {
  title: string;
  description: string;
  icon: string;
  pattern: RegExp;
}

const GAME2048_REQUIREMENTS: RequirementRule[] = [
  {
    title: '方向键移动',
    description: '使用方向键（或 WASD、屏幕方向按钮）控制方块移动。',
    icon: 'zap',
    pattern: /方向键|键盘|arrow|wasd|移动/i,
  },
  {
    title: '相同数字合并',
    description: '两个相同数字相撞时会合并成一个更大的数字。',
    icon: 'sparkles',
    pattern: /合并|相同数字|merge/i,
  },
  {
    title: '分数统计',
    description: '实时累计本局得分，并记住你的最高分。',
    icon: 'chart',
    pattern: /分数|得分|score/i,
  },
  {
    title: '重新开始',
    description: '一键重开新一局，随时再次挑战。',
    icon: 'shield',
    pattern: /重新开始|重开|再来一局|重新玩|restart|new game/i,
  },
];

const GAME_MERGE_HINTS = ['2048', '数字合并', '相同数字', '合并数字', '方向键', 'number merge', 'merge tiles', 'number puzzle'];
const GAME_CONTEXT_HINTS = ['小游戏', '游戏', 'game', 'puzzle', '2048'];

/** Detect prompts that need a synthesized game spec rather than a preset template. */
export function detectDemandKind(prompt: string): DemandKind | null {
  const text = prompt.toLowerCase();
  if (text.includes('2048')) return 'game2048';
  const hasMergeHint = GAME_MERGE_HINTS.some((hint) => text.includes(hint));
  const hasGameHint = GAME_CONTEXT_HINTS.some((hint) => text.includes(hint));
  if (hasMergeHint && hasGameHint) return 'game2048';
  return null;
}

function pickRequirements(prompt: string, rules: RequirementRule[]): RequirementRule[] {
  const matched = rules.filter((rule) => rule.pattern.test(prompt));
  return matched.length > 0 ? matched : rules;
}

function buildGame2048Spec(input: DemandSpecInput): AppSpec {
  const appName = input.appName.trim() || '2048 小游戏';
  const requirements = pickRequirements(input.prompt, GAME2048_REQUIREMENTS);
  const requirementTitles = requirements.map((requirement) => requirement.title);
  const features: FeatureItem[] = requirements.map((requirement) => ({
    icon: requirement.icon,
    title: requirement.title,
    description: requirement.description,
  }));

  return {
    schemaVersion: '1.0',
    name: appName,
    description: `根据需求生成的 2048 小游戏：${requirementTitles.join('、')}。`,
    theme: {
      mode: input.mode ?? 'light',
      primaryColor: input.primaryColor ?? '#ea580c',
      accentColor: '#f59e0b',
      radius: input.radius ?? 20,
      font: 'rounded',
      density: 'comfortable',
    },
    navigation: {
      brand: appName,
      items: [
        { label: '游戏', pageId: 'page_game', icon: 'gamepad' },
        { label: '分数记录', pageId: 'page_scores', icon: 'trophy' },
      ],
    },
    pages: [
      {
        id: 'page_game',
        title: '2048',
        slug: 'home',
        blocks: [
          {
            id: 'hero_game',
            type: 'hero',
            eyebrow: '经典数字合并游戏',
            title: appName === '2048 小游戏' ? '2048 数字合并挑战' : appName,
            subtitle: `使用方向键移动方块并合并相同数字，目标是在棋盘上合成 2048。`,
            primaryCtaLabel: '查看分数记录',
            primaryCtaPageId: 'page_scores',
          },
          {
            id: 'game_2048',
            type: 'game2048',
            title: '开始挑战',
            subtitle: '方向键 / WASD 或下方按钮移动方块，相同数字会合并，随时可以重新开始。',
          },
          {
            id: 'features_game',
            type: 'features',
            title: '按你的需求生成的玩法',
            items: features,
          },
          {
            id: 'cta_game',
            type: 'cta',
            title: '把每一局的最高分记下来。',
            subtitle: '在分数记录页提交玩家名字与本局得分，记录会保存在 SQLite 数据库。',
            button: { label: '记录最高分', pageId: 'page_scores' },
          },
          { id: 'footer_game', type: 'footer', text: `${appName} · AtomKit Studio 生成` },
        ],
      },
      {
        id: 'page_scores',
        title: '分数记录',
        slug: 'scores',
        blocks: [
          {
            id: 'form_score',
            type: 'recordForm',
            entityName: 'Score',
            title: '记录你的最高分',
            submitLabel: '保存分数',
            successMessage: '分数已保存到演示数据库。',
          },
          {
            id: 'table_score',
            type: 'entityTable',
            entityName: 'Score',
            title: '历史分数',
            pageSize: 8,
          },
        ],
      },
    ],
    entities: [
      {
        name: 'Score',
        label: '分数记录',
        labelPlural: '分数记录',
        icon: 'trophy',
        description: '玩家提交的 2048 单局最高分。',
        fields: [
          { name: 'player', label: '玩家', type: 'text', required: true, placeholder: '你的名字' },
          { name: 'score', label: '分数', type: 'number', required: true, placeholder: '2048' },
          { name: 'note', label: '备注', type: 'textarea', placeholder: '这一局的策略或感想……' },
        ],
      },
    ],
  };
}

/** Build an AppSpec that matches the prompt's requirements instead of a fixed template. */
export function synthesizeDemandSpec(kind: DemandKind, input: DemandSpecInput): AppSpec {
  if (kind === 'game2048') return buildGame2048Spec(input);
  throw new Error(`Unsupported demand kind: ${kind}`);
}

/** Human-readable default app name for a synthesized demand kind. */
export function defaultDemandAppName(kind: DemandKind): string {
  return kind === 'game2048' ? '2048 小游戏' : '生成应用';
}
