import { enDictionary } from './en';
import { applyDocumentLanguage, readStoredLanguage, saveStoredLanguage } from './storage';
import { translate } from './translate';
import type { Language, TranslateParams } from './types';

/**
 * Framework-agnostic language store. React subscribes via useSyncExternalStore;
 * non-React modules (lib/*, formatters) call translateExternal with the current
 * language so user-facing fallback strings localize outside components too.
 */
let currentLanguage: Language = readStoredLanguage();
const listeners = new Set<() => void>();

applyDocumentLanguage(currentLanguage);

export function getLanguage(): Language {
  return currentLanguage;
}

export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setLanguage(nextLanguage: Language): void {
  if (nextLanguage === currentLanguage) return;
  currentLanguage = nextLanguage;
  saveStoredLanguage(nextLanguage);
  applyDocumentLanguage(nextLanguage);
  listeners.forEach((listener) => listener());
}

/** Translate a canonical source string using the currently active language. */
export function translateExternal(source: string, params?: TranslateParams): string {
  return translate(currentLanguage, source, params, enDictionary);
}
