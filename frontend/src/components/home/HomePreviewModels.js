/** 仅首页未登录/未配置时展示，不代表真实可调用能力。 */
const names = ['豆包·Seedance 2.0 Mini', '豆包·Seedance 2.0 Fast', '豆包·Seedance 2.0', '豆包·Seedance 2.5', null, 'Kling V3', 'Kling V3 视频 Omni', 'HappyHorse 1.0', 'HappyHorse 1.1', 'Vidu Q3 Pro 生视频', 'Vidu Q2 生视频', 'Vega 1.5 Pro', 'Vega 1.0 Pro', 'wan3.0-video', 'wan3.0-video-prime'];
const videoModels = names.map((name, index) => ({
  model_id: 'home-preview-video-' + index, name, category: 'video', is_enabled: true, is_default: index === 2,
  capabilities: {
    supported_aspect_ratios: ['16:9', '9:16', '1:1'], supported_resolutions: ['480P', '720P', '1080P'],
    supported_durations: ['4', '5', '8', '10'], supported_generation_modes: ['full', 'text_to_video', 'reference_subjects', 'video_ref', 'start_end', 'first_frame'],
    generation_reference_mode_map: { full: 'full', text_to_video: 'full', reference_subjects: 'full', video_ref: 'full', start_end: 'start_end', first_frame: 'first_frame' },
    max_reference_images: 9, max_reference_videos: 3, max_reference_audios: 3, supports_reference_audio: true,
    defaults: { ratio: '16:9', resolution: '480P', duration: '4s' },
  },
})).filter((model) => model.model_id !== 'home-preview-video-4');

const imageModels = [
  'Seedream-5.0-pro',
  'doubao-seedream-5-5',
  'Gemini 2.5 Flash Image',
  'Google: Nano Banana 2 Pro',
  'Google: Nano Banana 2',
  'GPT-Image 2',
  'GPT-Image 2.5 Flare',
].map(name => ({
  model_id: `home-preview-image:${name}`,
  name,
  category: 'image',
  is_enabled: true,
  is_default: name === 'GPT-Image 2',
  capabilities: {
    supported_aspect_ratios: ['1:1', '4:3', '3:4', '16:9', '9:16', '3:2', '2:3', '21:9'],
    supported_resolutions: ['1K', '2K', '3K', '4K'],
    max_output_images: 10,
    max_reference_images: 14,
    defaults: { ratio: '1:1', resolution: '2K', count: '1张' },
  },
}));

const dubbingModels = [{
  model_id: 'speech-2.8-turbo',
  name: 'speech-2.8-turbo',
  category: 'voice',
  is_enabled: true,
  is_default: true,
}];

export const HOME_PREVIEW_MODELS = { video: videoModels, image: imageModels, dubbing: dubbingModels, music: [] };

export function matchHomePreviewModel(modelId, options) {
  const preview = imageModels.find(item => item.model_id === modelId);
  if (!preview) return undefined;
  const name = preview.name.toLowerCase();
  return options.find(item => item.value.toLowerCase() === name)
    ?? options.find(item => item.label?.toLowerCase() === name);
}
