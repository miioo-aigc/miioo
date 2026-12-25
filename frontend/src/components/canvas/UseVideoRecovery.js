import { useCallback, useMemo, useRef, useEffect } from 'react';
import { createVideoRecovery } from './CanvasVideoRecovery';

export function useVideoRecovery(media, videoRef, refreshSource, expiresIn) {
  const { play, pause, retry: reload, status } = media;
  const latest = useRef(refreshSource);
  useEffect(() => { latest.current = refreshSource; }, [refreshSource]);
  const session = useMemo(() => createVideoRecovery({
    element: () => videoRef.current, refresh: () => latest.current?.(), expiresIn, play, pause, reload,
  }), [videoRef, expiresIn, play, pause, reload]);
  useEffect(() => () => session.cancel(), [session]);
  useEffect(() => { if (status === 'error') session.failed(); }, [session, status]);
  const retry = useCallback(() => session.start({}, true), [session]);
  return { play: session.start, pause: session.cancel, retry };
}
