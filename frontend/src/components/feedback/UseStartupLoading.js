import { createContext, useContext, useLayoutEffect } from 'react';

export const StartupContext = createContext(null);

export function useStartupLoading(loading) {
  const pending = useContext(StartupContext);
  useLayoutEffect(() => {
    if (!pending || !loading) return;
    const token = {};
    pending.add(token);
    return () => { pending.delete(token); };
  }, [pending, loading]);
}

