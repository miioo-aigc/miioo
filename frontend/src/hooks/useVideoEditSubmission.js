import { useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { VideoEditSubmissionContext } from '../components/video-edit/VideoEditSubmissionContext';
import { EMPTY_VIDEO_EDIT, runVideoEdit, useVideoEditStore, videoEditKey } from '../stores/videoEditStore';
import { showGlobalToast } from '../stores/toastStore';

export default function useVideoEditSubmission(source, onComplete, mode = 'trim') {
  const host = useContext(VideoEditSubmissionContext);
  const key = videoEditKey(source, mode);
  const state = useVideoEditStore(store => store.tasks[key] || EMPTY_VIDEO_EDIT);
  const [local, setLocal] = useState(EMPTY_VIDEO_EDIT);
  const mounted = useRef(false);
  const inFlight = useRef(false);
  const hostState = useSyncExternalStore(
    host?.subscribe || (() => () => {}),
    () => host?.getSnapshot?.(mode) || EMPTY_VIDEO_EDIT,
  );
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const workbench = host?.workbench;
  async function submit(options, onStarted) {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      let result;
      if (workbench) {
        setLocal({ ...EMPTY_VIDEO_EDIT, busy: true, active: true });
        try {
          result = await host.submit(options);
        } catch (error) {
          if (mounted.current && error.name === 'AbortError') setLocal(EMPTY_VIDEO_EDIT);
          else if (mounted.current) {
            setLocal({ ...EMPTY_VIDEO_EDIT, active: true, error: error.message });
            if (mode === 'trim' || mode === 'frame_extract') showGlobalToast(error.message, 'error');
          }
          return;
        }
        if (mounted.current) {
          setLocal({ ...EMPTY_VIDEO_EDIT, active: true, result });
          onStarted?.();
        }
      } else {
        if (typeof host === 'function') setLocal({ busy: true });
        result = await (typeof host === 'function' ? host : host?.submit || runVideoEdit)(source, options, onStarted);
      }
      if (result && mounted.current) await onComplete?.(result);
      return result;
    } finally {
      inFlight.current = false;
      if (mounted.current && typeof host === 'function') setLocal(EMPTY_VIDEO_EDIT);
    }
  }
  const snapshot = workbench ? local : typeof host === 'function' ? { ...state, busy: local.busy } : host ? hostState : state;
  return { ...snapshot, workbench, submit };
}
