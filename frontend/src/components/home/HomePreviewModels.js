/** 仅首页未登录/未配置时展示，不代表真实可调用能力。 */
const names = ['豆包·Seedance 2.0 Mini', '豆包·Seedance 2.0 Fast', '豆包·Seedance 2.0', '豆包·Seedance 2.5', null, 'Kling V3', 'Kling V3 视频 Omni', 'HappyHorse 1.0', 'HappyHorse 1.1', 'Vidu Q3 Pro 生视频', 'Vidu Q2 生视频', 'Vega 1.5 Pro', 'Vega 1.0 Pro', 'wan3.0-video', 'wan3.0-video-prime'];
export const HOME_PREVIEW_MODELS = names.map((name, index) => ({
  model_id: 'home-preview-video-' + index, name, category: 'video', is_enabled: true, is_default: index === 2,
  capabilities: {
    supported_aspect_ratios: ['16:9', '9:16', '1:1'], supported_resolutions: ['480P', '720P', '1080P'],
    supported_durations: ['4', '5', '8', '10'], supported_generation_modes: ['full', 'text_to_video', 'reference_subjects', 'video_ref', 'start_end', 'first_frame'],
    generation_reference_mode_map: { full: 'full', text_to_video: 'full', reference_subjects: 'full', video_ref: 'full', start_end: 'start_end', first_frame: 'first_frame' },
    max_reference_images: 9, max_reference_videos: 3, max_reference_audios: 3, supports_reference_audio: true,
    defaults: { ratio: '16:9', resolution: '480P', duration: '4s' },
  },
})).filter((model) => model.model_id !== 'home-preview-video-4');
