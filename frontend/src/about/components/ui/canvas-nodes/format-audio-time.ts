/**
 * 播放器时间文字：hh:mm:ss。
 *
 * 设计稿里音频卡的 14 秒时长显示成 00:00:14，所以是三位式而不是 mm:ss。
 * Feature03 的音频卡（canvas-nodes/AudioPlayback.tsx）和视频类节点卡
 * （AudioNode.tsx）共用这一份。
 */
export function formatAudioTime(sec: number) {
  const v = Math.max(0, Math.floor(sec));
  return [Math.floor(v / 3600), Math.floor(v / 60) % 60, v % 60]
    .map((p) => String(p).padStart(2, "0"))
    .join(":");
}
