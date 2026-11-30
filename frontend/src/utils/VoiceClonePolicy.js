export const VOICE_PREVIEW_VERSION = 'voice_preview_zh_v1';
export const VOICE_SCRIPT_VERSION = 'recording_zh_v1';
export const VOICE_PREVIEW_TEXT = '你好，很高兴在这里与你相遇。清晨的阳光洒进窗边，新的一天慢慢开始。无论是讲述一个故事，还是分享一段日常，都希望这个声音，能为你带来一点温暖。';
export const MAX_RECORDING_SECONDS = 300;
export const MAX_RECORDING_BYTES = 20 * 1000 * 1000;

export function validateRecording(duration, bytes) {
  if (!Number.isFinite(duration) || duration < 10 || duration > MAX_RECORDING_SECONDS) throw new Error('录音实际时长须为10秒至5分钟，请重新录制');
  if (bytes > MAX_RECORDING_BYTES) throw new Error('录音文件超过20MB，请缩短录音后重试');
}

export function getClonePresentation(voice) {
  if (voice.submitting) return { label: '生成中', waiting: true };
  if (voice.generationError) return { label: voice.uncertain ? '结果待确认' : '生成失败', waiting: false };
  const status = voice.cloneStatus;
  if (['pending', 'queued', 'processing', 'cloning', 'running'].includes(status)) return { label: '生成中', waiting: true };
  if (status === 'failed') return { label: '生成失败', waiting: false };
  if (status === 'expired') return { label: '已过期', waiting: false };
  if (['canceled', 'cancelled'].includes(status)) return { label: '已取消', waiting: false };
  return { label: '暂不可用', waiting: false };
}
