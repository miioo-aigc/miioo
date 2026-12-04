import { EMPTY_CONVERSATION_VIDEO_EDIT } from '../components/creation/CreationVideoEditAction';
import { useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { VideoEditSubmissionContext } from '../components/video-edit/VideoEditSubmissionContext';
import { EMPTY_VIDEO_EDIT, runVideoEdit, useVideoEditStore, videoEditKey } from '../stores/videoEditStore';

export default function useVideoEditSubmission(source, onComplete, mode = 'trim') {
  const submitFromHost = useContext(VideoEditSubmissionContext);
  const key = videoEditKey(source, mode);
  const state = useVideoEditStore((store) => store.tasks[key] || EMPTY_VIDEO_EDIT);
  const [hostBusy, setHostBusy] = useState(false);
  const legacyHost = typeof submitFromHost === 'function';
  const mounted = useRef(false);
  const inFlight = useRef(false);
  const hostState = useSyncExternalStore(
    submitFromHost?.subscribe || (() => () => {}),
    () => submitFromHost?.getSnapshot?.(mode) || EMPTY_CONVERSATION_VIDEO_EDIT,
  );
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  async function submit(options, onStarted) {
    if (inFlight.current) return;
    inFlight.current = true;
    if (legacyHost) setHostBusy(true);

    try {
      const result = await (legacyHost ? submitFromHost : submitFromHost?.submit || runVideoEdit)(source, options, onStarted);
      if (result && mounted.current) await onComplete?.(result);
      return result;
    } finally { inFlight.current = false; if (mounted.current && legacyHost) setHostBusy(false); }
  }
  return { ...(legacyHost ? { ...state, busy: hostBusy } : submitFromHost ? hostState : state), submit };
}
