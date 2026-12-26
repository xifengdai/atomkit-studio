import type {
  Automation,
  AutomationFrequency,
  AutomationNotifyLevel,
  AutomationRepeatUnit,
  AutomationRunScope,
  AutomationUpsertInput,
} from './types';

/**
 * Pure form model for the manual Automation create/edit modal. The component
 * owns translated copy (the i18n completeness gate only scans t('literal')
 * calls); this module owns state shape, validation codes and wire mapping.
 */

export interface AutomationFormState {
  task: string;
  runScope: AutomationRunScope;
  projectId: string;
  frequency: AutomationFrequency;
  repeatUnit: AutomationRepeatUnit;
  intervalValue: number;
  timeOfDay: string;
  timezone: string;
  notifyLevel: AutomationNotifyLevel;
}

export type AutomationFormField = 'task' | 'projectId' | 'intervalValue' | 'timeOfDay' | 'timezone';
export type AutomationFormErrorCode =
  | 'task_required'
  | 'task_too_short'
  | 'project_required'
  | 'interval_range'
  | 'time_format'
  | 'timezone_unknown';

export type AutomationFormErrors = Partial<Record<AutomationFormField, AutomationFormErrorCode>>;

export const AUTOMATION_TIMEZONES: readonly string[] = [
  'Asia/Shanghai',
  'Asia/Hong_Kong',
  'Asia/Taipei',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Asia/Seoul',
  'Asia/Dubai',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Australia/Sydney',
  'UTC',
];

const HHMM_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTimezoneValue(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function getTimezoneOffsetMinutes(timezone: string, at: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const lookup = new Map(parts.map((part) => [part.type, part.value]));
  const asUtc = Date.UTC(
    Number(lookup.get('year')),
    Number(lookup.get('month')) - 1,
    Number(lookup.get('day')),
    Number(lookup.get('hour')) % 24,
    Number(lookup.get('minute')),
    Number(lookup.get('second')),
  );
  return Math.round((asUtc - at.getTime()) / 60_000);
}

export function formatTimezoneOption(timezone: string): string {
  const offset = getTimezoneOffsetMinutes(timezone);
  const sign = offset >= 0 ? '+' : '-';
  const absolute = Math.abs(offset);
  const hours = String(Math.floor(absolute / 60)).padStart(2, '0');
  const minutes = String(absolute % 60).padStart(2, '0');
  const city = timezone.split('/').pop()?.replace(/_/g, ' ') ?? timezone;
  return `${city} (UTC${sign}${hours}:${minutes})`;
}

export function createDefaultAutomationForm(): AutomationFormState {
  return {
    task: '',
    runScope: 'new_chat',
    projectId: '',
    frequency: 'custom',
    repeatUnit: 'daily',
    intervalValue: 1,
    timeOfDay: '09:00',
    timezone: 'Asia/Shanghai',
    notifyLevel: 'important',
  };
}

export function automationToForm(automation: Automation): AutomationFormState {
  return {
    task: automation.task,
    runScope: automation.runScope,
    projectId: automation.projectId ?? '',
    frequency: automation.frequency,
    repeatUnit: automation.repeatUnit,
    intervalValue: automation.intervalValue,
    timeOfDay: automation.timeOfDay ?? '09:00',
    timezone: automation.timezone,
    notifyLevel: automation.notifyLevel,
  };
}

export function validateAutomationForm(form: AutomationFormState, projectIds: readonly string[]): AutomationFormErrors {
  const errors: AutomationFormErrors = {};
  const task = form.task.trim();
  if (task.length < 2) errors.task = task.length === 0 ? 'task_required' : 'task_too_short';
  if (form.runScope === 'existing_chat' && !projectIds.includes(form.projectId)) {
    errors.projectId = 'project_required';
  }
  if (!Number.isInteger(form.intervalValue) || form.intervalValue < 1 || form.intervalValue > 365) {
    errors.intervalValue = 'interval_range';
  }
  if (form.repeatUnit !== 'hourly' && !HHMM_PATTERN.test(form.timeOfDay)) {
    errors.timeOfDay = 'time_format';
  }
  if (!isValidTimezoneValue(form.timezone)) errors.timezone = 'timezone_unknown';
  return errors;
}

export function isAutomationFormValid(form: AutomationFormState, projectIds: readonly string[]): boolean {
  return Object.keys(validateAutomationForm(form, projectIds)).length === 0;
}

/** Map modal state to the flat camelCase payload accepted by the server. */
export function buildAutomationPayload(form: AutomationFormState, workspaceId: string): AutomationUpsertInput {
  return {
    task: form.task.trim(),
    runScope: form.runScope,
    projectId: form.runScope === 'existing_chat' ? form.projectId : null,
    workspaceId,
    frequency: form.frequency,
    repeatUnit: form.repeatUnit,
    intervalValue: form.intervalValue,
    timeOfDay: form.repeatUnit === 'hourly' ? null : form.timeOfDay,
    timezone: form.timezone,
    notifyLevel: form.notifyLevel,
  };
}

/**
 * Choosing a high-level Frequency preset implies its repeat contract; choosing
 * the fine-grained Repeat unit switches Frequency back to "custom".
 */
export function applyFrequencyPreset(form: AutomationFormState, frequency: AutomationFrequency): AutomationFormState {
  if (frequency === 'custom') return { ...form, frequency };
  return { ...form, frequency, repeatUnit: frequency, intervalValue: 1 };
}

export function applyRepeatUnit(form: AutomationFormState, repeatUnit: AutomationRepeatUnit): AutomationFormState {
  return { ...form, frequency: 'custom', repeatUnit };
}

export function clampIntervalValue(raw: string): number {
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return 1;
  return Math.min(365, Math.max(1, parsed));
}
