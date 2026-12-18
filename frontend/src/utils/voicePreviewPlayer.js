import { createMediaPlaybackSession } from './MediaPlaybackSession';

let activeAudio = null;
let activePreviewKey = '';
let session = null;
let activeUrl = '';
let playback = { key: '', status: 'idle' };
const listeners = new Set();
const stateListeners = new Set();
function emit() {
  listeners.forEach(listener => { try { listener(getActiveVoicePreviewKey()); } catch { /* 单个订阅失败不阻断播放 */ } });
  stateListeners.forEach(listener => { try { listener(playback); } catch { /* 保留其他订阅 */ } });
}
export function getActiveVoicePreviewKey() {
  return playback.status === 'playing' ? activePreviewKey : '';
}
/** Read-only playback clock; consumers cannot mutate the shared media element. */
export function getVoicePreviewClock(key) {
  if (key !== activePreviewKey || !activeAudio) return null;
  return { time: activeAudio.currentTime, volume: activeAudio.muted ? 0 : activeAudio.volume, playing: !activeAudio.paused && !activeAudio.ended && activeAudio.readyState >= 3 };
}
export function getVoicePreviewState() { return playback; }
export function subscribeVoicePreview(listener) { listeners.add(listener); return () => listeners.delete(listener); }
export function subscribeVoicePreviewState(listener) { stateListeners.add(listener); return () => stateListeners.delete(listener); }
export function stopVoicePreview(targetKey) {
  if ((targetKey && activePreviewKey !== targetKey) || !activeAudio) return false;
  session?.dispose(); session = null;
  activeAudio.removeAttribute('src'); activeAudio.load(); activeAudio = null;
  activePreviewKey = ''; activeUrl = ''; playback = { key: '', status: 'idle' }; emit();
  return true;
}
export function pauseVoicePreview(key) {
  if (key !== activePreviewKey || (playback.status !== 'playing' && playback.status !== 'loading')) return false;
  session.pause();
  return true;
}
export function retryVoicePreview(key) {
  if (key === activePreviewKey) session?.reload();
}
async function playSession(current) {
  const result = await current.play();
  if (current === session && current.getState().status === 'error') throw new Error(current.getState().message);
  return result;
}
export async function toggleVoicePreview({ key, url, preloadOnly = false }) {
  if (!key || !url) return false;
  if (activePreviewKey === key && activeUrl === url) {
    if (preloadOnly) { session?.reload(); return true; }
    if (pauseVoicePreview(key)) return false;
    return playSession(session);
  }
  stopVoicePreview();
  const audio = new Audio(url);
  activeAudio = audio; activePreviewKey = key; activeUrl = url;
  session = createMediaPlaybackSession(audio, { onChange: state => {
    if (activeAudio !== audio) return;
    playback = { key, ...state }; emit();
  } });
  if (preloadOnly) { session.reload(); return true; }
  return playSession(session);
}
