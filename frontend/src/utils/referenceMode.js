const modeNames = new Map([
  ['start_end', '首尾帧'], ['first_frame', '首帧'], ['last_frame', '尾帧'],
  ['text_to_video', '文生视频'], ['reference_subjects', '参考主体'], ['full', '全能参考'],
  ['frame', '首尾帧'], ['frame_ref', '首尾帧'], ['all', '全能参考'], ['full_ref', '全能参考'],
]);

/** 优先保留服务端展示文案；两处都可能收到模式枚举。 */
export function formatReferenceMode(value, label) {
  const text = String(label ?? '').trim() || String(value ?? '').trim();
  return modeNames.get(text.toLowerCase()) || text;
}
