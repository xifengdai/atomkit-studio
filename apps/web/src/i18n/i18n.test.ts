import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { interpolate, translate } from './translate';
import { enDictionary } from './en';
import { enCore } from './en-core';
import { enShell } from './en-shell';
import { enStudio } from './en-studio';
import { enRuntime } from './en-runtime';
import { enFeatures } from './en-features';
import { DEFAULT_LANGUAGE } from './types';
import { getLanguage, setLanguage, subscribeLanguage } from './store';
import { readStoredLanguage } from './storage';

const here = path.dirname(fileURLToPath(import.meta.url));
const srcRoot = path.resolve(here, '..');

function collectSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];
  for (const entry of entries) {
    if (entry === 'node_modules') continue;
    const fullPath = path.join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (
      (entry.endsWith('.ts') || entry.endsWith('.tsx'))
      && !entry.endsWith('.test.ts')
      && !entry.endsWith('.test.tsx')
      && !entry.endsWith('.d.ts')
    ) {
      files.push(fullPath);
    }
  }
  return files;
}

const CALL_PATTERN = /\b(?:t|translateExternal)\(\s*(['"])([\s\S]*?)\1/g;
const TEMPLATE_CALL_PATTERN = /\bt(?:External)?\(\s*`/;
const TOKEN_PATTERN = /\{([a-zA-Z0-9_]+)\}/g;
const HAN_PATTERN = /\p{Script=Han}/u;

/** Remove // and /* *\/ comments while preserving string/template contents. */
function stripComments(source: string): string {
  let output = '';
  let index = 0;
  let quote: string | null = null;
  while (index < source.length) {
    const char = source[index];
    const next = source[index + 1];
    if (quote) {
      output += char;
      if (char === '\\' && next !== undefined) {
        output += next;
        index += 2;
        continue;
      }
      if (char === quote) quote = null;
      index += 1;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      output += char;
      index += 1;
      continue;
    }
    if (char === '/' && next === '/') {
      while (index < source.length && source[index] !== '\n') index += 1;
      continue;
    }
    if (char === '/' && next === '*') {
      index += 2;
      while (index < source.length && !(source[index] === '*' && source[index + 1] === '/')) index += 1;
      index += 2;
      continue;
    }
    output += char;
    index += 1;
  }
  return output;
}

function extractTranslationKeys(): string[] {
  const keys: string[] = [];
  for (const file of collectSourceFiles(srcRoot)) {
    const source = stripComments(readFileSync(file, 'utf8'));
    for (const match of source.matchAll(CALL_PATTERN)) {
      keys.push(match[2]);
    }
  }
  return keys;
}

function tokensOf(value: string): string[] {
  return Array.from(value.matchAll(TOKEN_PATTERN), (match) => match[1]).sort();
}

describe('i18n pure translation', () => {
  it('returns the source key untouched for zh-CN (identity dictionary)', () => {
    expect(translate('zh-CN', '生成应用')).toBe('生成应用');
  });

  it('uses the English dictionary for en and falls back to source when missing', () => {
    expect(translate('en', '语言', undefined, enDictionary)).toBe('Language');
    expect(translate('en', '未收录的中文')).toBe('未收录的中文');
    expect(translate('en', 'Working Process')).toBe('Working Process');
  });

  it('interpolates {name} params and keeps missing tokens verbatim', () => {
    expect(interpolate('已创建 v{version}（{name}）', { version: 3, name: 'CRM' })).toBe('已创建 v3（CRM）');
    expect(interpolate('Hi {name}', {})).toBe('Hi {name}');
    expect(translate('en', '已创建恢复版本 v{version}', { version: 7 }, { '已创建恢复版本 v{version}': 'Restored version v{version} created' })).toBe('Restored version v7 created');
  });

  it('defaults to zh-CN when no browser storage is available', () => {
    expect(readStoredLanguage()).toBe(DEFAULT_LANGUAGE);
  });

  it('notifies subscribers and persists language switches through the store', () => {
    const seen: string[] = [];
    const unsubscribe = subscribeLanguage(() => seen.push(getLanguage()));
    const initial = getLanguage();
    setLanguage('en');
    expect(getLanguage()).toBe('en');
    setLanguage('en'); // identical value must not notify
    setLanguage('zh-CN');
    expect(seen).toEqual(['en', 'zh-CN']);
    unsubscribe();
    setLanguage(initial);
  });
});

describe('i18n dictionary integrity', () => {
  const usedKeys = extractTranslationKeys();
  const hanKeys = usedKeys.filter((key) => HAN_PATTERN.test(key));

  it('finds wrapped translation keys in the source tree (sanity scan)', () => {
    expect(usedKeys.length).toBeGreaterThan(10);
    expect(hanKeys.length).toBeGreaterThan(10);
  });

  it('provides an English translation for every wrapped Chinese source string', () => {
    const missing = Array.from(new Set(hanKeys)).filter((key) => typeof enDictionary[key] !== 'string');
    expect(missing).toEqual([]);
  });

  it('never leaves Han characters in English dictionary values', () => {
    const untranslated = Object.entries(enDictionary)
      .filter(([, value]) => HAN_PATTERN.test(value))
      .map(([key]) => key);
    expect(untranslated).toEqual([]);
  });

  it('keeps interpolation token parity between Chinese keys and English values', () => {
    const mismatches = Object.entries(enDictionary)
      .map(([key, value]) => ({ key, keyTokens: tokensOf(key), valueTokens: tokensOf(value) }))
      .filter(({ keyTokens, valueTokens }) => JSON.stringify(keyTokens) !== JSON.stringify(valueTokens))
      .map(({ key, keyTokens, valueTokens }) => `${key} [${keyTokens.join(',')}] -> [${valueTokens.join(',')}]`);
    expect(mismatches).toEqual([]);
  });

  it('does not use template literals as t() keys (use {name} interpolation instead)', () => {
    const offenders: string[] = [];
    for (const file of collectSourceFiles(srcRoot)) {
      const source = stripComments(readFileSync(file, 'utf8'));
      if (TEMPLATE_CALL_PATTERN.test(source)) offenders.push(path.relative(srcRoot, file));
    }
    expect(offenders).toEqual([]);
  });

  it('has no conflicting translations across dictionary chunks', () => {
    const chunks: Record<string, Record<string, string>> = {
      core: enCore,
      shell: enShell,
      studio: enStudio,
      runtime: enRuntime,
      features: enFeatures,
    };
    const firstValue = new Map<string, string>();
    const conflicts: string[] = [];
    for (const dictionary of Object.values(chunks)) {
      for (const [key, value] of Object.entries(dictionary)) {
        const previous = firstValue.get(key);
        if (previous !== undefined && previous !== value) conflicts.push(`${key}: "${previous}" vs "${value}"`);
        firstValue.set(key, value);
      }
    }
    expect(conflicts).toEqual([]);
  });
});
