import type { TFunction } from '../i18n';
import type { Automation } from './types';

/**
 * Localized, deterministic schedule summaries for the Automations UI.
 * The server also returns a Chinese `scheduleLabel`, but the English UI must
 * render through the i18n dictionary, so the client rebuilds the human label
 * from the same structured fields.
 */
export function repeatUnitLabel(unit: string, interval: number, t: TFunction): string {
  if (unit === 'hourly') {
    return interval === 1 ? t('每小时') : t('每 {n} 小时', { n: interval });
  }
  if (unit === 'weekly') {
    return interval === 1 ? t('每周') : t('每 {n} 周', { n: interval });
  }
  if (unit === 'monthly') {
    return interval === 1 ? t('每月') : t('每 {n} 个月', { n: interval });
  }
  return interval === 1 ? t('每天') : t('每 {n} 天', { n: interval });
}

export function automationScopeLabel(automation: Automation, t: TFunction): string {
  if (automation.runScope === 'existing_chat') {
    const name = automation.projectName ?? automation.projectId ?? t('未命名会话');
    return t('在会话 “{name}” 中运行', { name });
  }
  return t('每次在独立的新会话中运行');
}

export function automationStatusTone(status: string | null | undefined): 'success' | 'danger' | 'primary' | 'neutral' {
  if (status === 'succeeded') return 'success';
  if (status === 'failed') return 'danger';
  if (status === 'running') return 'primary';
  return 'neutral';
}

export function automationStatusLabel(status: string | null | undefined, t: TFunction): string {
  if (status === 'succeeded') return t('上次成功');
  if (status === 'failed') return t('上次失败');
  if (status === 'running') return t('运行中');
  return t('尚未运行');
}
