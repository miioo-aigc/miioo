/** 转换真实视频目录模式，逐模式保留参数；旧参考模式值仅用于2.5门面。 */
const fields = {
  ratios: 'supported_aspect_ratios', resolutions: 'supported_resolutions',
  durations: 'supported_durations', maxImages: 'max_reference_images',
  maxVideos: 'max_reference_videos', maxAudios: 'max_reference_audios',
  maxInputs: 'max_total_attachments', maxSubjects: 'max_subjects',
  maxSubjectImages: 'max_subject_images_per_subject', generateAudio: 'supports_audio',
  maxPromptCodepoints: 'max_prompt_codepoints', certifiedImages: 'supports_live_material',
  referenceAudioRequiresVisual: 'reference_audio_requires_visual',
};
export function adaptVideoDirectoryCapabilities(video) {
  if (!Array.isArray(video?.modes)) return null;
  const modes = video.modes.filter(item => item?.supported === true && typeof item.mode === 'string');
  const byMode = Object.fromEntries(modes.map(item => [item.mode, Object.fromEntries(
    Object.entries(fields).filter(([key]) => Object.hasOwn(item.parameters || {}, key))
      .map(([key, target]) => [target, item.parameters[key]]),
  )]));
  const initial = ['full', 'text_to_video', 'reference_subjects', 'first_frame', 'start_end', 'last_frame']
    .find(mode => byMode[mode]) || modes[0]?.mode;
  return {
    ...(byMode[initial] || {}),
    supported_generation_modes: modes.map(item => item.mode),
    generation_reference_mode_map: Object.fromEntries(modes.map(item => [item.mode, item.mode === 'text_to_video' ? null : item.mode])),
    video_mode_capabilities: byMode,
    video_mode_parameters: Object.fromEntries(modes.map(item => [item.mode, item.parameters || {}])),
    video_capabilities_source: 'mio-video-modes',
  };
}
export function resolveVideoModeCapabilities(capabilities = {}, options = {}) {
  const modes = capabilities.video_mode_capabilities;
  if (!modes) return capabilities;
  const { referenceMode, hasFirstFrame, hasLastFrame, hasVideo, hasImage, generationMode } = options;
  let choices;
  if (generationMode) choices = [generationMode];
  else if (referenceMode === 'frame') choices = hasFirstFrame && hasLastFrame ? ['start_end']
    : hasLastFrame ? ['last_frame'] : ['first_frame', 'start_end', 'last_frame'];
  else if (modes.full) choices = ['full'];
  else if (hasVideo) choices = ['video_edit', 'video_ref'];
  else choices = hasImage ? ['reference_subjects'] : ['text_to_video', 'reference_subjects'];
  const selected = choices.find(mode => modes[mode]);
  return selected ? { ...capabilities, ...modes[selected] } : capabilities;
}
