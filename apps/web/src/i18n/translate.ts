import type { Dictionary, Language, TranslateParams } from './types';

const TOKEN_PATTERN = /\{([a-zA-Z0-9_]+)\}/g;

/** Replace `{name}` tokens with params. Missing params keep the token verbatim. */
export function interpolate(template: string, params?: TranslateParams): string {
  if (!params) return template;
  return template.replace(TOKEN_PATTERN, (token, name: string) => {
    const value = params[name];
    return value === undefined || value === null ? token : String(value);
  });
}

/**
 * Translate a canonical source string.
 *
 * zh-CN returns the source key itself (identity dictionary). en looks the key up
 * in the English dictionary and falls back to the source when untranslated, so a
 * missing dictionary entry degrades to readable text instead of a raw key/error.
 */
export function translate(
  language: Language,
  source: string,
  params?: TranslateParams,
  dictionary?: Dictionary,
): string {
  const template = language === 'en' ? (dictionary?.[source] ?? source) : source;
  return interpolate(template, params);
}
