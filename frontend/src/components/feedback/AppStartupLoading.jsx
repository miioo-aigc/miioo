import { Suspense, useLayoutEffect, useState } from 'react';
import LoadingAnimation from '../LoadingAnimation';

import { StartupContext, useStartupLoading } from './UseStartupLoading';

// 首次启动只挂载一层动画；连续两帧没有等待项后结束，后续局部加载不再清空页面。
export function AppStartupLoading({ children }) {
  const [pending] = useState(() => new Set());
  const [starting, setStarting] = useState(true);
  useLayoutEffect(() => {
    if (!starting) return;
    let frame;
    let idleFrames = 0;
    const check = () => {
      idleFrames = pending.size ? 0 : idleFrames + 1;
      if (idleFrames >= 2) setStarting(false);
      else frame = requestAnimationFrame(check);
    };
    frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [starting, pending]);
  return <StartupContext.Provider value={starting ? pending : null}>
    <div style={starting ? { visibility: 'hidden' } : undefined} inert={starting || undefined}>{children}</div>
    {starting && <div role="status" aria-label="页面加载中" style={{ position: 'fixed', inset: 0, zIndex: 10000, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-surface-content-area, #161616)' }}>
      <LoadingAnimation width={140} />
    </div>}
  </StartupContext.Provider>;
}

function PendingModule({ children }) {
  useStartupLoading(true);
  return children;
}

export function StartupSuspense({ fallback = null, children }) {
  return <Suspense fallback={<PendingModule>{fallback}</PendingModule>}>{children}</Suspense>;
}
