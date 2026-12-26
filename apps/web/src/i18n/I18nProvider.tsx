import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { enDictionary } from './en';
import { getLanguage, setLanguage, subscribeLanguage } from './store';
import { translate } from './translate';
import type { Language, TranslateParams } from './types';

export type TFunction = (source: string, params?: TranslateParams) => string;

interface I18nContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  t: TFunction;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const language = useSyncExternalStore(subscribeLanguage, getLanguage, getLanguage);

  const t = useCallback<TFunction>(
    (source, params) => translate(language, source, params, enDictionary),
    [language],
  );

  const value = useMemo<I18nContextValue>(
    () => ({ language, setLanguage, t }),
    [language, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) throw new Error('useI18n must be used within <I18nProvider>');
  return context;
}

export function useT(): TFunction {
  return useI18n().t;
}
