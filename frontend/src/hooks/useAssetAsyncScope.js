import { useCallback, useEffect, useRef } from 'react';
import { getAuthSessionGeneration } from '../api/request.js';
import { createAssetAsyncScope } from '../utils/assetAsyncScope.js';

/** One mounted account/view owns local callbacks and polling, not backend work. */
export function useAssetAsyncScope(scopeKey) {
  const scope = useRef(null);
  useEffect(() => {
    const generation = getAuthSessionGeneration();
    const current = createAssetAsyncScope(() => generation === getAuthSessionGeneration());
    scope.current = current;
    return () => { current.dispose(); if (scope.current === current) scope.current = null; };
  }, [scopeKey]);
  return useCallback(() => scope.current?.capture() || {
    signal: AbortSignal.abort(), isCurrent: () => false, release() {},
  }, []);
}
