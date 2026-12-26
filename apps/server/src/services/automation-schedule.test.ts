import { describe, expect, it } from 'vitest';
import {
  COMMON_TIMEZONES,
  computeNextRunAt,
  describeScheduleZh,
  getZonedParts,
  isValidTimeOfDay,
  isValidTimezone,
  normalizeTimezone,
  zonedWallTimeToUtc,
} from './automation-schedule.js';

describe('automation schedule validation', () => {
  it('accepts IANA timezones used by the product modal', () => {
    for (const timezone of ['Asia/Shanghai', 'Europe/Berlin', 'America/New_York', 'UTC']) {
      expect(isValidTimezone(timezone)).toBe(true);
    }
    expect(COMMON_TIMEZONES).toContain('Asia/Shanghai');
  });

  it('rejects unknown and oversized timezone strings', () => {
    expect(isValidTimezone('Atlantis/Unknown')).toBe(false);
    expect(isValidTimezone('A'.repeat(80))).toBe(false);
    expect(normalizeTimezone('Atlantis/Unknown')).toBe('Asia/Shanghai');
    expect(normalizeTimezone('Europe/Paris')).toBe('Europe/Paris');
  });

  it('validates HH:MM 24-hour wall times', () => {
    expect(isValidTimeOfDay('09:00')).toBe(true);
    expect(isValidTimeOfDay('23:59')).toBe(true);
    expect(isValidTimeOfDay('24:00')).toBe(false);
    expect(isValidTimeOfDay('9:00')).toBe(false);
    expect(isValidTimeOfDay(null)).toBe(false);
  });
});

describe('zoned wall-time conversion', () => {
  it('maps Shanghai 09:00 to 01:00 UTC (fixed UTC+8)', () => {
    expect(zonedWallTimeToUtc(2026, 12, 26, 9, 0, 'Asia/Shanghai').toISOString()).toBe('2026-12-26T01:00:00.000Z');
  });

  it('uses the correct New York offset across winter and summer (DST)', () => {
    expect(zonedWallTimeToUtc(2026, 1, 15, 9, 0, 'America/New_York').toISOString()).toBe('2026-01-15T14:00:00.000Z');
    expect(zonedWallTimeToUtc(2026, 7, 1, 9, 0, 'America/New_York').toISOString()).toBe('2026-07-01T13:00:00.000Z');
  });

  it('reads zoned parts including the engine midnight quirk', () => {
    const parts = getZonedParts(new Date('2026-12-26T01:00:00Z'), 'Asia/Shanghai');
    expect(parts).toMatchObject({ year: 2026, month: 12, day: 26, hour: 9, minute: 0, weekday: 6 });
  });
});

describe('computeNextRunAt — daily', () => {
  it('returns today’s wall time when it is still in the future', () => {
    // 08:00 Shanghai, target 09:00 Shanghai same day.
    const next = computeNextRunAt({
      from: new Date('2026-12-26T00:00:00Z'),
      repeatUnit: 'daily',
      intervalValue: 1,
      timeOfDay: '09:00',
      timezone: 'Asia/Shanghai',
    });
    expect(next.toISOString()).toBe('2026-12-26T01:00:00.000Z');
  });

  it('rolls to the next day when today’s wall time has passed', () => {
    // 09:30 Shanghai — 09:00 already passed.
    const next = computeNextRunAt({
      from: new Date('2026-12-26T01:30:00Z'),
      repeatUnit: 'daily',
      intervalValue: 1,
      timeOfDay: '09:00',
      timezone: 'Asia/Shanghai',
    });
    expect(next.toISOString()).toBe('2026-12-27T01:00:00.000Z');
  });

  it('steps every N days anchored to the zoned calendar date', () => {
    const next = computeNextRunAt({
      from: new Date('2026-12-26T02:00:00Z'), // 10:00 Shanghai
      repeatUnit: 'daily',
      intervalValue: 2,
      timeOfDay: '09:00',
      timezone: 'Asia/Shanghai',
    });
    expect(next.toISOString()).toBe('2026-12-28T01:00:00.000Z');
  });

  it('treats the exact firing instant as due and moves strictly after it', () => {
    const fireAt = new Date('2026-12-26T01:00:00.000Z'); // exactly 09:00 Shanghai
    const next = computeNextRunAt({
      from: fireAt,
      repeatUnit: 'daily',
      intervalValue: 1,
      timeOfDay: '09:00',
      timezone: 'Asia/Shanghai',
    });
    expect(next.toISOString()).toBe('2026-12-27T01:00:00.000Z');
  });
});

describe('computeNextRunAt — hourly', () => {
  it('aligns to the hourly grid strictly after the reference instant', () => {
    const next = computeNextRunAt({
      from: new Date('2026-12-26T03:07:00Z'),
      repeatUnit: 'hourly',
      intervalValue: 1,
      timezone: 'UTC',
    });
    expect(next.toISOString()).toBe('2026-12-26T04:00:00.000Z');
  });

  it('aligns every-N-hours to the epoch interval grid', () => {
    const next = computeNextRunAt({
      from: new Date('2026-12-26T03:07:00Z'),
      repeatUnit: 'hourly',
      intervalValue: 2,
      timezone: 'UTC',
    });
    // Even-hour grid: 00:00, 02:00, 04:00 …
    expect(next.toISOString()).toBe('2026-12-26T04:00:00.000Z');
  });
});

describe('computeNextRunAt — weekly', () => {
  it('preserves the zoned weekday and wall time for weekly interval', () => {
    const from = new Date('2026-12-26T02:00:00Z'); // Saturday 10:00 Shanghai
    const next = computeNextRunAt({
      from,
      repeatUnit: 'weekly',
      intervalValue: 1,
      timeOfDay: '09:00',
      timezone: 'Asia/Shanghai',
    });
    const parts = getZonedParts(next, 'Asia/Shanghai');
    expect(parts).toMatchObject({ year: 2027, month: 1, day: 2, hour: 9, minute: 0, weekday: 6 });
    expect(next.toISOString()).toBe('2027-01-02T01:00:00.000Z');
  });

  it('supports every-N-weeks stepping', () => {
    const from = new Date('2026-12-26T02:00:00Z');
    const next = computeNextRunAt({
      from,
      repeatUnit: 'weekly',
      intervalValue: 2,
      timeOfDay: '09:00',
      timezone: 'Asia/Shanghai',
    });
    expect(next.toISOString()).toBe('2027-01-09T01:00:00.000Z');
  });
});

describe('computeNextRunAt — monthly', () => {
  it('clamps day 31 to the short month’s last day (Feb 28, 2027)', () => {
    const next = computeNextRunAt({
      from: new Date('2027-01-31T02:00:00Z'), // Jan 31 10:00 Shanghai
      repeatUnit: 'monthly',
      intervalValue: 1,
      timeOfDay: '09:00',
      timezone: 'Asia/Shanghai',
    });
    expect(next.toISOString()).toBe('2027-02-28T01:00:00.000Z');
  });

  it('keeps the same day when the next month has it', () => {
    const next = computeNextRunAt({
      from: new Date('2026-12-15T02:00:00Z'), // Dec 15 10:00 Shanghai
      repeatUnit: 'monthly',
      intervalValue: 1,
      timeOfDay: '09:00',
      timezone: 'Asia/Shanghai',
    });
    expect(next.toISOString()).toBe('2027-01-15T01:00:00.000Z');
  });
});

describe('describeScheduleZh', () => {
  it('renders the daily wall-time and timezone label', () => {
    expect(describeScheduleZh({ repeatUnit: 'daily', intervalValue: 1, timeOfDay: '09:00', timezone: 'Asia/Shanghai' }))
      .toBe('每天 09:00（Asia/Shanghai）');
  });

  it('renders interval wording for every N days and hourly', () => {
    expect(describeScheduleZh({ repeatUnit: 'daily', intervalValue: 3, timeOfDay: '09:00', timezone: 'Asia/Shanghai' }))
      .toBe('每 3 天 09:00（Asia/Shanghai）');
    expect(describeScheduleZh({ repeatUnit: 'hourly', intervalValue: 2, timezone: 'UTC' }))
      .toBe('每 2 小时（UTC）');
  });
});
