/**
 * Global i18n contract for AtomKit Studio.
 *
 * The default language is Simplified Chinese. Source strings used as translation
 * keys are therefore the canonical zh-CN text: in zh-CN mode `t('中文')` returns
 * the key untouched, which keeps the default UI and the existing Playwright
 * selectors stable. English translations live in the `en*` dictionaries.
 */

export const LANGUAGES = ['zh-CN', 'en'] as const;

export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = 'zh-CN';

export const LANGUAGE_STORAGE_KEY = 'atomkit.language';

export type TranslateParams = Record<string, string | number>;

export type Dictionary = Record<string, string>;
