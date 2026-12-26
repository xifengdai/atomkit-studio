import { getLanguage, translateExternal } from '../i18n/store';

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}

export function truncate(value: string, length = 120): string {
  if (value.length <= length) return value;
  return `${value.slice(0, Math.max(0, length - 1)).trimEnd()}…`;
}

export function formatDateTime(value?: string | Date | null): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(getLanguage() === 'en' ? 'en-US' : 'zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatRelativeTime(value?: string | Date | null): string {
  if (!value) return translateExternal('刚刚');
  const date = value instanceof Date ? value : new Date(value);
  const time = date.getTime();
  if (Number.isNaN(time)) return translateExternal('刚刚');
  const diff = Date.now() - time;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return translateExternal('刚刚');
  if (diff < hour) return translateExternal('{count} 分钟前', { count: Math.floor(diff / minute) });
  if (diff < day) return translateExternal('{count} 小时前', { count: Math.floor(diff / hour) });
  if (diff < 7 * day) return translateExternal('{count} 天前', { count: Math.floor(diff / day) });
  return formatDateTime(date);
}

export function formatDuration(start?: string, end?: string): string {
  if (!start) return '—';
  const startMs = new Date(start).getTime();
  const endMs = end ? new Date(end).getTime() : Date.now();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return '—';
  const seconds = Math.max(1, Math.round((endMs - startMs) / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${seconds % 60}s`;
}

export function initials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return 'AK';
  const chars = Array.from(cleaned);
  if (/[一-鿿]/.test(cleaned)) return chars.slice(0, 2).join('');
  const parts = cleaned.split(/\s+/);
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || chars[0].toUpperCase();
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
}

export function gradientFor(seed: string): string {
  const palettes = [
    ['#4f46e5', '#06b6d4'],
    ['#0f766e', '#84cc16'],
    ['#be123c', '#f97316'],
    ['#1d4ed8', '#8b5cf6'],
    ['#0f172a', '#334155'],
    ['#7c2d12', '#eab308'],
  ];
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  const pair = palettes[hash % palettes.length];
  return `linear-gradient(135deg, ${pair[0]}, ${pair[1]})`;
}
