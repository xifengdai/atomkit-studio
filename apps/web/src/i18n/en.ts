import type { Dictionary } from './types';
import { enCore } from './en-core';
import { enShell } from './en-shell';
import { enStudio } from './en-studio';
import { enRuntime } from './en-runtime';
import { enFeatures } from './en-features';

/**
 * Single merged English lookup. Later chunks win on duplicate keys, while the
 * i18n Vitest suite fails when the same key maps to conflicting translations.
 */
export const enDictionary: Dictionary = {
  ...enCore,
  ...enShell,
  ...enStudio,
  ...enRuntime,
  ...enFeatures,
};
