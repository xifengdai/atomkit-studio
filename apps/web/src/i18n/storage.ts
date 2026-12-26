import { DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY, LANGUAGES, type Language } from './types';

function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

/** Read the persisted language. Never throws, even when storage is unavailable. */
export function readStoredLanguage(): Language {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return DEFAULT_LANGUAGE;
    }
    const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return isLanguage(stored) ? stored : DEFAULT_LANGUAGE;
  } catch {
    // Privacy mode / blocked storage: fall back to the default language.
    return DEFAULT_LANGUAGE;
  }
}

/** Persist the language preference. Storage failures must not break the app. */
export function saveStoredLanguage(language: Language): void {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Best-effort persistence; the current session still switches language.
  }
}

/** Keep the document language and assistive technology metadata in sync. */
export function applyDocumentLanguage(language: Language): void {
  try {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  } catch {
    // Non-DOM test environments can ignore this side effect.
  }
}
