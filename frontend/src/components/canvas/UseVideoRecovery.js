import { useCallback, useRef, useEffect } from 'react';
import { createVideoRecovery } from './CanvasVideoRecovery';

export function useVideoRecovery(media, videoRef, refreshSource, asset) {
  const { play, pause, retry: reload, status } = media;
  const latest = useRef(refreshSource);
  useEffect(() => { latest.current = refreshSource; }, [refreshSource]);
  const session = useRef(null);
  useEffect(() => {
    const current = createVideoRecovery({
      element: () => videoRef.current, refresh: () => latest.current?.(), asset, play, pause, reload,
    });
    session.current = current;
    return () => { session.current = null; current.cancel(); };
  }, [videoRef, asset, play, pause, reload]);
  useEffect(() => { if (status === 'error') session.current?.failed(); }, [status]);
  const start = useCallback(options => session.current?.start(options), []);
  const cancel = useCallback(() => session.current?.cancel(), []);
  const retry = useCallback(() => session.current?.start({}, true), []);
  return { play: start, pause: cancel, retry };
}
