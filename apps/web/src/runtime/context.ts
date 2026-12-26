import { createContext, useContext } from 'react';
import type { DataScope } from '../lib/queries';

export const DataScopeContext = createContext<DataScope | null>(null);
export const RuntimeNavigationContext = createContext<(pageId: string) => void>(() => undefined);

export function useDataScope(): DataScope {
  const scope = useContext(DataScopeContext);
  if (!scope) throw new Error('Data components must be rendered inside DataScopeContext');
  return scope;
}

export function useRuntimeNavigation(): (pageId: string) => void {
  return useContext(RuntimeNavigationContext);
}
