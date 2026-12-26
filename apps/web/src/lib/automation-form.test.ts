import { describe, expect, it } from 'vitest';
import type { Automation } from './types';
import {
  applyFrequencyPreset,
  applyRepeatUnit,
  automationToForm,
  buildAutomationPayload,
  clampIntervalValue,
  createDefaultAutomationForm,
  formatTimezoneOption,
  getTimezoneOffsetMinutes,
  isAutomationFormValid,
  isValidTimezoneValue,
  validateAutomationForm,
  type AutomationFormState,
} from './automation-form';

const PROJECT_IDS = ['proj_a', 'proj_b'];

function validForm(overrides: Partial<AutomationFormState> = {}): AutomationFormState {
  return {
    ...createDefaultAutomationForm(),
    task: 'Summarize today’s project runs and flag failures.',
    ...overrides,
  };
}

describe('createDefaultAutomationForm', () => {
  it('matches the screenshot contract: new chat, daily custom, 09:00 Shanghai, important', () => {
    const form = createDefaultAutomationForm();
    expect(form).toMatchObject({
      task: '',
      runScope: 'new_chat',
      projectId: '',
      frequency: 'custom',
      repeatUnit: 'daily',
      intervalValue: 1,
      timeOfDay: '09:00',
      timezone: 'Asia/Shanghai',
      notifyLevel: 'important',
    });
  });

  it('starts invalid only because the task is empty', () => {
    const form = createDefaultAutomationForm();
    expect(validateAutomationForm(form, PROJECT_IDS)).toEqual({ task: 'task_required' });
    expect(isAutomationFormValid(form, PROJECT_IDS)).toBe(false);
  });
});

describe('validateAutomationForm', () => {
  it('accepts a complete new-chat form', () => {
    expect(validateAutomationForm(validForm(), PROJECT_IDS)).toEqual({});
    expect(isAutomationFormValid(validForm(), PROJECT_IDS)).toBe(true);
  });

  it('distinguishes an empty task from a too-short task after trimming', () => {
    expect(validateAutomationForm(validForm({ task: '   ' }), PROJECT_IDS).task).toBe('task_required');
    expect(validateAutomationForm(validForm({ task: ' a ' }), PROJECT_IDS).task).toBe('task_too_short');
    expect(validateAutomationForm(validForm({ task: 'ab' }), PROJECT_IDS).task).toBeUndefined();
  });

  it('requires a known project only for the existing-chat scope', () => {
    const missing = validForm({ runScope: 'existing_chat', projectId: '' });
    expect(validateAutomationForm(missing, PROJECT_IDS).projectId).toBe('project_required');

    const unknown = validForm({ runScope: 'existing_chat', projectId: 'proj_deleted' });
    expect(validateAutomationForm(unknown, PROJECT_IDS).projectId).toBe('project_required');

    const known = validForm({ runScope: 'existing_chat', projectId: 'proj_a' });
    expect(validateAutomationForm(known, PROJECT_IDS).projectId).toBeUndefined();

    // New-chat scope ignores a stale/empty project id.
    const fresh = validForm({ runScope: 'new_chat', projectId: '' });
    expect(validateAutomationForm(fresh, PROJECT_IDS).projectId).toBeUndefined();
  });

  it('validates interval as an integer within 1–365', () => {
    for (const intervalValue of [0, -1, 366, 1.5, Number.NaN]) {
      expect(validateAutomationForm(validForm({ intervalValue }), PROJECT_IDS).intervalValue).toBe('interval_range');
    }
    for (const intervalValue of [1, 7, 365]) {
      expect(validateAutomationForm(validForm({ intervalValue }), PROJECT_IDS).intervalValue).toBeUndefined();
    }
  });

  it('validates HH:MM unless the repeat unit is hourly', () => {
    const badTime = validForm({ timeOfDay: '9:00' });
    expect(validateAutomationForm(badTime, PROJECT_IDS).timeOfDay).toBe('time_format');
    expect(validateAutomationForm(validForm({ timeOfDay: '24:00' }), PROJECT_IDS).timeOfDay).toBe('time_format');

    const goodTime = validForm({ timeOfDay: '23:59' });
    expect(validateAutomationForm(goodTime, PROJECT_IDS).timeOfDay).toBeUndefined();

    const hourly = validForm({ repeatUnit: 'hourly', timeOfDay: '' });
    expect(validateAutomationForm(hourly, PROJECT_IDS).timeOfDay).toBeUndefined();
  });

  it('rejects unknown IANA timezones', () => {
    expect(validateAutomationForm(validForm({ timezone: 'Mars/Olympus' }), PROJECT_IDS).timezone).toBe('timezone_unknown');
    expect(validateAutomationForm(validForm({ timezone: 'Asia/Shanghai' }), PROJECT_IDS).timezone).toBeUndefined();
  });
});

describe('buildAutomationPayload', () => {
  it('trims the task, pins the workspace and nulls projectId for new chats', () => {
    const payload = buildAutomationPayload(validForm({ task: '  Run daily digest  ' }), 'ws_1');
    expect(payload).toMatchObject({
      task: 'Run daily digest',
      runScope: 'new_chat',
      projectId: null,
      workspaceId: 'ws_1',
      repeatUnit: 'daily',
      intervalValue: 1,
      timeOfDay: '09:00',
      timezone: 'Asia/Shanghai',
      notifyLevel: 'important',
    });
  });

  it('keeps the selected project for existing chats', () => {
    const payload = buildAutomationPayload(
      validForm({ runScope: 'existing_chat', projectId: 'proj_b' }),
      'local',
    );
    expect(payload.runScope).toBe('existing_chat');
    expect(payload.projectId).toBe('proj_b');
  });

  it('sends null timeOfDay for hourly schedules', () => {
    const payload = buildAutomationPayload(validForm({ repeatUnit: 'hourly', timeOfDay: '09:00' }), 'local');
    expect(payload.timeOfDay).toBeNull();
  });
});

describe('frequency/repeat transitions', () => {
  it('applying a frequency preset implies its repeat contract and resets interval to 1', () => {
    const form = validForm({ repeatUnit: 'daily', intervalValue: 12 });
    const weekly = applyFrequencyPreset(form, 'weekly');
    expect(weekly).toMatchObject({ frequency: 'weekly', repeatUnit: 'weekly', intervalValue: 1 });
    // Original stays untouched (immutability).
    expect(form.frequency).toBe('custom');
    expect(form.intervalValue).toBe(12);

    const custom = applyFrequencyPreset(form, 'custom');
    expect(custom.frequency).toBe('custom');
    expect(custom.repeatUnit).toBe('daily');
  });

  it('choosing a fine-grained repeat unit switches frequency back to custom', () => {
    const form = validForm({ frequency: 'monthly', repeatUnit: 'monthly' });
    const next = applyRepeatUnit(form, 'hourly');
    expect(next).toMatchObject({ frequency: 'custom', repeatUnit: 'hourly' });
    expect(form.frequency).toBe('monthly');
  });
});

describe('clampIntervalValue', () => {
  it('parses, clamps to 1–365 and falls back to 1 for non-numeric input', () => {
    expect(clampIntervalValue('12')).toBe(12);
    expect(clampIntervalValue('366')).toBe(365);
    expect(clampIntervalValue('999')).toBe(365);
    expect(clampIntervalValue('0')).toBe(1);
    expect(clampIntervalValue('-5')).toBe(1);
    expect(clampIntervalValue('abc')).toBe(1);
    expect(clampIntervalValue('12.9')).toBe(12);
  });
});

describe('timezone helpers', () => {
  it('validates IANA timezone names via Intl', () => {
    expect(isValidTimezoneValue('Asia/Shanghai')).toBe(true);
    expect(isValidTimezoneValue('UTC')).toBe(true);
    expect(isValidTimezoneValue('Not/A/Zone')).toBe(false);
  });

  it('computes the Shanghai fixed offset and formats the screenshot-style label', () => {
    // Shanghai has no DST: UTC+08:00 all year.
    expect(getTimezoneOffsetMinutes('Asia/Shanghai', new Date('2026-01-15T00:00:00Z'))).toBe(480);
    expect(formatTimezoneOption('Asia/Shanghai')).toBe('Shanghai (UTC+08:00)');
    expect(formatTimezoneOption('UTC')).toBe('UTC (UTC+00:00)');
  });
});

describe('automationToForm', () => {
  it('maps server DTO fields and applies modal fallbacks for nullables', () => {
    const automation: Automation = {
      id: 'aut_1',
      workspaceId: 'local',
      name: 'Daily digest',
      task: 'Run the digest',
      enabled: true,
      runScope: 'existing_chat',
      projectId: 'proj_a',
      projectName: 'CRM',
      frequency: 'custom',
      repeatUnit: 'weekly',
      intervalValue: 2,
      timeOfDay: null,
      timezone: 'Asia/Shanghai',
      notifyLevel: 'all',
      scheduleLabel: 'Every 2 weeks',
      nextRunAt: null,
      lastRunAt: null,
      lastStatus: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    };
    const form = automationToForm(automation);
    expect(form).toEqual({
      task: 'Run the digest',
      runScope: 'existing_chat',
      projectId: 'proj_a',
      frequency: 'custom',
      repeatUnit: 'weekly',
      intervalValue: 2,
      timeOfDay: '09:00',
      timezone: 'Asia/Shanghai',
      notifyLevel: 'all',
    });
  });
});
