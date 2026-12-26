/**
 * Pure schedule math for Automations.
 *
 * The product modal offers a Frequency preset plus a Custom repeat contract:
 * repeatUnit (hourly/daily/weekly/monthly), intervalValue (every N units),
 * a wall-clock HH:MM time and an IANA timezone. Node + Intl give us correct
 * timezone offset/DST handling without adding a date library.
 */

export type RepeatUnit = 'hourly' | 'daily' | 'weekly' | 'monthly';
export type ScheduleFrequency = 'custom' | RepeatUnit;

export interface ScheduleContract {
  repeatUnit: RepeatUnit;
  intervalValue: number;
  timeOfDay?: string | null;
  timezone?: string | null;
}

export const REPEAT_UNITS: readonly RepeatUnit[] = ['hourly', 'daily', 'weekly', 'monthly'];

export const COMMON_TIMEZONES: readonly string[] = [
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

export function isValidTimezone(timezone: string): boolean {
  if (!timezone || timezone.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function normalizeTimezone(timezone: string | null | undefined): string {
  return timezone && isValidTimezone(timezone) ? timezone : 'Asia/Shanghai';
}

export function isValidTimeOfDay(value: string | null | undefined): value is string {
  return typeof value === 'string' && HHMM_PATTERN.test(value);
}

export function parseTimeOfDay(value: string | null | undefined): { hour: number; minute: number } | null {
  if (!isValidTimeOfDay(value)) return null;
  const match = HHMM_PATTERN.exec(value);
  if (!match) return null;
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number; // 0-23
  minute: number;
  weekday: number; // 0=Sunday … 6=Saturday
}

const ZONED_FORMAT_OPTIONS: Intl.DateTimeFormatOptions = {
  timeZone: 'UTC',
  hour12: false,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  weekday: 'short',
};

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
};

export function getZonedParts(date: Date, timezone: string): ZonedParts {
  const formatter = new Intl.DateTimeFormat('en-US', { ...ZONED_FORMAT_OPTIONS, timeZone: timezone });
  const parts = formatter.formatToParts(date);
  const lookup = new Map(parts.map((part) => [part.type, part.value]));
  const hourRaw = lookup.get('hour') ?? '0';
  // Some engines emit "24" for midnight with hour12:false.
  const hour = Number(hourRaw) % 24;
  return {
    year: Number(lookup.get('year')),
    month: Number(lookup.get('month')),
    day: Number(lookup.get('day')),
    hour,
    minute: Number(lookup.get('minute')),
    weekday: WEEKDAY_INDEX[lookup.get('weekday') ?? ''] ?? 0,
  };
}

/**
 * Convert a wall-clock time in the given IANA zone to the equivalent UTC
 * instant. Two-pass offset resolution also handles DST transition days.
 */
export function zonedWallTimeToUtc(
  year: number,
  month1: number,
  day: number,
  hour: number,
  minute: number,
  timezone: string,
): Date {
  const safeTimezone = normalizeTimezone(timezone);
  const utcGuessMs = Date.UTC(year, month1 - 1, day, hour, minute, 0, 0);
  const probe = getZonedParts(new Date(utcGuessMs), safeTimezone);
  const probeAsUtcMs = Date.UTC(
    probe.year,
    probe.month - 1,
    probe.day,
    probe.hour,
    probe.minute,
    0,
    0,
  );
  const offsetMs = probeAsUtcMs - utcGuessMs;
  return new Date(utcGuessMs - offsetMs);
}

function addDaysToWallDate(year: number, month1: number, day: number, days: number): { year: number; month: number; day: number } {
  const date = new Date(Date.UTC(year, month1 - 1, day + days));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

function daysInMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

function clampInterval(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(Math.max(Math.trunc(value), 1), 365);
}

/**
 * Compute the next strictly-future run instant for a schedule contract.
 * `from` is injectable for deterministic tests and scheduler ticks.
 */
export function computeNextRunAt(input: ScheduleContract & { from?: Date }): Date {
  const from = input.from ?? new Date();
  const interval = clampInterval(input.intervalValue);
  const timezone = normalizeTimezone(input.timezone);
  const unit = REPEAT_UNITS.includes(input.repeatUnit) ? input.repeatUnit : 'daily';

  if (unit === 'hourly') {
    const stepMs = interval * 60 * 60 * 1000;
    // Strictly after `from`, aligned to the interval grid.
    return new Date(Math.ceil((from.getTime() + 1) / stepMs) * stepMs);
  }

  const wallTime = parseTimeOfDay(input.timeOfDay) ?? { hour: 9, minute: 0 };
  const anchor = getZonedParts(from, timezone);

  if (unit === 'daily') {
    // Anchor the every-N-days grid to the zoned calendar date of `from`.
    for (let n = 0; n <= 400; n += 1) {
      const wallDate = addDaysToWallDate(anchor.year, anchor.month, anchor.day, n * interval);
      const candidate = zonedWallTimeToUtc(
        wallDate.year, wallDate.month, wallDate.day, wallTime.hour, wallTime.minute, timezone,
      );
      if (candidate.getTime() > from.getTime()) return candidate;
    }
  }

  if (unit === 'weekly') {
    for (let n = 0; n <= 60; n += 1) {
      const wallDate = addDaysToWallDate(anchor.year, anchor.month, anchor.day, n * 7 * interval);
      const candidate = zonedWallTimeToUtc(
        wallDate.year, wallDate.month, wallDate.day, wallTime.hour, wallTime.minute, timezone,
      );
      if (candidate.getTime() > from.getTime()) return candidate;
    }
  }

  // monthly: step whole months from the anchor month and preserve the day when possible.
  for (let n = 0; n <= 120; n += 1) {
    const totalMonths = anchor.year * 12 + (anchor.month - 1) + n * interval;
    const targetYear = Math.floor(totalMonths / 12);
    const targetMonth0 = totalMonths % 12;
    const targetMonth = targetMonth0 + 1;
    const targetDay = Math.min(anchor.day, daysInMonth(targetYear, targetMonth));
    const candidate = zonedWallTimeToUtc(
      targetYear, targetMonth, targetDay, wallTime.hour, wallTime.minute, timezone,
    );
    if (candidate.getTime() > from.getTime()) return candidate;
  }

  // Defensive fallback (loops above always find a slot).
  return new Date(from.getTime() + interval * 24 * 60 * 60 * 1000);
}

const WEEKDAY_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/**
 * Canonical Chinese schedule label used by server-side API consumers and
 * tests. The web client renders its own localized copy from the fields.
 */
export function describeScheduleZh(input: ScheduleContract): string {
  const interval = clampInterval(input.intervalValue);
  const time = parseTimeOfDay(input.timeOfDay);
  const timeLabel = time ? `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}` : null;
  const tz = normalizeTimezone(input.timezone);

  switch (input.repeatUnit) {
    case 'hourly':
      return interval === 1 ? `每小时（${tz}）` : `每 ${interval} 小时（${tz}）`;
    case 'weekly': {
      const weekday = WEEKDAY_ZH[getZonedParts(new Date(), tz).weekday];
      const base = interval === 1 ? `每${weekday}` : `每 ${interval} 周的${weekday}`;
      return timeLabel ? `${base} ${timeLabel}（${tz}）` : `${base}（${tz}）`;
    }
    case 'monthly': {
      const base = interval === 1 ? '每月' : `每 ${interval} 个月`;
      return timeLabel ? `${base} ${timeLabel}（${tz}）` : `${base}（${tz}）`;
    }
    case 'daily':
    default: {
      const base = interval === 1 ? '每天' : `每 ${interval} 天`;
      return timeLabel ? `${base} ${timeLabel}（${tz}）` : `${base}（${tz}）`;
    }
  }
}
