import { createContext, useContext, useLayoutEffect } from 'react';

export const AssetTabActivity = createContext(true);

export function useActiveAssetSelection(count, onClear) {
  const active = useContext(AssetTabActivity);
  useLayoutEffect(() => {
    if (!active && count > 0) onClear();
  }, [active, count, onClear]);
  return active;
}
