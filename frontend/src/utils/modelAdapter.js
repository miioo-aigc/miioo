/**
 * 模型适配器
 *
 * 将模型目录转换为输入卡片需要的格式：
 *   - modelOptions: [{ value, label }] 供下拉框使用
 *   - capabilitiesMap: { [model_id]: capabilities } 供参数推导使用
 *
 * 创作提交从所选路由取稳定的 modelRef，能力由目录声明。
 */

import {
  getAvailableVideoReferenceModes,
  normalizeSupportedGenerationModes,
} from './videoModelCapabilities';
import { normalizeVideoModelList, sortVideoModelOptions } from './videoModelAdapter';


/**
 * 将后端模型列表转换为 CreationPage 需要的格式。
 */
export function adaptModels(backendModels, genType) {
  if (!Array.isArray(backendModels) || backendModels.length === 0) {
    return { modelOptions: [], capabilitiesMap: {} };
  }

  if (genType === 'video') {
    const videoOptions = sortVideoModelOptions(normalizeVideoModelList(backendModels)).map(option => ({
      ...option, supportsLiveMaterial: option.capabilities.supports_live_material === true,
    }));
    const videoCaps = Object.fromEntries(videoOptions.flatMap((option) => [
      [option.value, option.capabilities],
      // 聚合模型的子模型 ID 也映射到聚合能力，避免默认模型或旧草稿绕过上传校验。
      ...(option.sourceModelIds || []).map((sourceModelId) => [sourceModelId, option.capabilities]),
    ]));
    return { modelOptions: videoOptions, capabilitiesMap: videoCaps };
  }

  const options = [];
  const caps = {};

  for (const m of backendModels) {
    if (!m.is_enabled) continue;
    const cat = (m.category || '').toLowerCase();
    if (genType === 'image' && !cat.includes('image')) continue;

    if (genType === 'dubbing') {
      if (!cat.includes('dubbing') && !cat.includes('audio') && !cat.includes('tts') && !cat.includes('speech') && !cat.includes('voice')) continue;
      options.push({ value: m.model_id, label: m.name });
      if (m.capabilities && typeof m.capabilities === 'object' && Object.keys(m.capabilities).length > 0) {
        caps[m.model_id] = m.capabilities;
      }
      continue;
    }

    if (genType === 'music') {
      if (!cat.includes('music') && !cat.includes('song')) continue;
      options.push({ value: m.model_id, label: m.name });
      if (m.capabilities && typeof m.capabilities === 'object' && Object.keys(m.capabilities).length > 0) {
        caps[m.model_id] = m.capabilities;
      }
      continue;
    }

    const supportedGenerationModes = normalizeSupportedGenerationModes(m.capabilities);
    const availableReferenceModes = getAvailableVideoReferenceModes(m.capabilities);
    options.push({
      value: m.model_id, label: m.name,
      supportedGenerationModes,
      availableReferenceModes,
      supportsLiveMaterial: m.capabilities?.supports_live_material === true,
    });

    if (m.capabilities && typeof m.capabilities === 'object' && Object.keys(m.capabilities).length > 0) {
      caps[m.model_id] = m.capabilities;
    }
  }

  return { modelOptions: options, capabilitiesMap: caps };
}

/**
 * 根据 genType + modelId 推导模型参数。
 */
export function getModelParams(genType, modelId, capabilitiesMap) {
  const backendCap = capabilitiesMap?.[modelId];
  if (genType === 'dubbing') return getDubbingModelParamsFromCap(backendCap || {});
  if (backendCap) {
    if (genType === 'image') return getImageModelParamsFromCap(backendCap);
    if (genType === 'music') return {
      ratios: [], resolutionRatios: {}, resolutions: [], counts: [],
      defaults: { ratio: '', resolution: '', count: '' },
    };
    return getVideoModelParamsFromCap(backendCap);
  }
  // 无后端 capabilities 时返回空默认值
  return {
    ratios: [], resolutionRatios: {}, resolutions: [], counts: [],
    defaults: { ratio: '', resolution: '', count: '' },
  };
}

// ── Dubbing model params ──────────────────────────────────────────────────────
function getDubbingModelParamsFromCap(capabilities) {
  const emotions = capabilities.supported_emotions ?? [];
  const speeds = capabilities.supported_speeds ?? [];
  return { emotions, speeds, defaults: { speed: capabilities.defaults?.speed, emotion: capabilities.defaults?.emotion } };
}

function getImageModelParamsFromCap(capabilities) {
  // Support both backend format and local config format
  const hasBackendFormat = capabilities.resolution_size_map !== undefined
    || capabilities.supported_resolutions !== undefined
    || capabilities.supported_sizes !== undefined
    || capabilities.supported_aspect_ratios !== undefined;

  let resolutions, ratios, resolutionRatios, maxCount;

  if (hasBackendFormat) {
    // Backend format: resolution_size_map + supported_resolutions + supported_aspect_ratios
    const sizeMap = capabilities.resolution_size_map || {};
    const supportedResolutions = (capabilities.supported_resolutions?.length ? capabilities.supported_resolutions : capabilities.supported_sizes) || [];
    resolutions = supportedResolutions
      .filter(r => sizeMap[r] && Object.keys(sizeMap[r]).length > 0);

    // Fallback: if resolution_size_map filtering yields empty results,
    // use supported_resolutions directly (each model has its own resolution set)
    if (resolutions.length === 0 && supportedResolutions.length > 0) {
      resolutions = supportedResolutions;
      const aspectRatiosAll = (capabilities.supported_aspect_ratios || [])
        .filter(r => /^\d+:\d+$/.test(r));
      resolutionRatios = Object.fromEntries(
        supportedResolutions.map(r => [r, aspectRatiosAll])
      );
    }

    // Filter out non-standard ratios like 'adaptive'
    const aspectRatios = (capabilities.supported_aspect_ratios || [])
      .filter(r => /^\d+:\d+$/.test(r));
    ratios = aspectRatios.map(ratio => ({
      value: ratio,
      label: ratio,
      w: parseInt(ratio.split(':')[0]),
      h: parseInt(ratio.split(':')[1]),
    }));

    // Build resolutionRatios from sizeMap: which ratios are available per resolution
    if (!resolutionRatios) {
      resolutionRatios = {};
    }
    for (const res of resolutions) {
      // 已通过兜底（空 sizeMap 模型）为无映射的分辨率填充了全部比例，保留之；
      // 仅用 resolution_size_map 精确覆盖存在映射的分辨率
      if (resolutionRatios[res] !== undefined) continue;
      const map = sizeMap[res] || {};
      resolutionRatios[res] = Object.keys(map).filter(r => /^\d+:\d+$/.test(r));
    }

    maxCount = capabilities.max_output_images;
  } else {
    // Local config format: resolutions = { "2K": [{ratio, width, height}, ...] }

    if (!capabilities.resolutions || typeof capabilities.resolutions !== 'object') {
      return {
        ratios: [], resolutionRatios: {}, resolutions: [], counts: [],
        defaults: { ratio: '', resolution: '', count: '' },
      };
    }

    resolutions = Object.keys(capabilities.resolutions || {})
      .filter(k => capabilities.resolutions[k] !== null);

    const firstResolution = resolutions[0];
    ratios = capabilities.resolutions?.[firstResolution]?.map(item => ({
      value: item.ratio,
      label: item.ratio,
      w: parseInt(item.ratio.split(':')[0]),
      h: parseInt(item.ratio.split(':')[1]),
    })) || [];

    resolutionRatios = {};
    for (const res of resolutions) {
      const items = capabilities.resolutions?.[res];
      if (Array.isArray(items)) {
        resolutionRatios[res] = items.map(item => item.ratio);
      }
    }

    maxCount = capabilities.features?.maxImagesTotal;
  }

  const counts = Array.from({ length: maxCount }, (_, i) => `${i + 1}张`);

  return {
    ratios,
    resolutionRatios,
    resolutions,
    counts,
    defaults: capabilities.defaults || {
      ratio: ratios[0]?.value,
      resolution: resolutions[0],
      count: counts[0],
    },
  };
}

function getVideoModelParamsFromCap(capabilities) {
  // Support both backend format and local config format
  const hasBackendFormat = capabilities.supported_durations !== undefined
    || capabilities.supported_resolutions !== undefined
    || capabilities.supported_sizes !== undefined
    || capabilities.supported_aspect_ratios !== undefined;

  let ratios, resolutions, durations, refModes, supportsAudio, resolutionRatios;

  if (hasBackendFormat) {
    // Backend format: flat arrays
    // Filter out non-standard ratios like 'adaptive'
    const aspectRatios = (capabilities.supported_aspect_ratios || [])
      .filter(r => /^\d+:\d+$/.test(r));
    ratios = aspectRatios.map(ratio => ({
      value: ratio,
      label: ratio,
      w: parseInt(ratio.split(':')[0]),
      h: parseInt(ratio.split(':')[1]),
    }));

    resolutions = (capabilities.supported_resolutions?.length ? capabilities.supported_resolutions : capabilities.supported_sizes) || [];

    // Durations come as string array ["4", "5", ..., "12"]
    const durationNums = (capabilities.supported_durations || [])
      .map(d => parseInt(d))
      .filter(n => !isNaN(n));
    durations = durationNums.map(d => `${d}s`);

    refModes = getAvailableVideoReferenceModes(capabilities);

    // Audio support
    supportsAudio = capabilities.supports_reference_audio === true;

    // Build resolutionRatios from resolution_size_map for bi-directional filtering.
    // 空 resolution_size_map 的模型（如 Vidu Q2 / Gemini）按兜底逻辑把全部比例挂到每个分辨率，
    // 避免 sizeMap 为空导致 resolutionRatios[res] 缺失、UI 把比例过滤成空白。
    const sizeMap = capabilities.resolution_size_map || {};
    resolutionRatios = {};
    const aspectRatiosAll = (capabilities.supported_aspect_ratios || [])
      .filter(r => /^\d+:\d+$/.test(r));
    for (const res of resolutions) {
      const map = sizeMap[res] || {};
      const validRatios = Object.keys(map).filter(r => /^\d+:\d+$/.test(r));
      resolutionRatios[res] = validRatios.length > 0 ? validRatios : aspectRatiosAll;
    }
  } else {
    // Local config format: resolutions = { "1080p": [{ratio, width, height}] }
    const resKeys = Object.keys(capabilities.resolutions || {})
      .filter(k => capabilities.resolutions[k] !== null);

    const firstResolution = resKeys[0];
    ratios = capabilities.resolutions?.[firstResolution]?.map(item => ({
      value: item.ratio,
      label: item.ratio,
      w: parseInt(item.ratio.split(':')[0]),
      h: parseInt(item.ratio.split(':')[1]),
    })) || [];

    resolutions = resKeys;

    // Build resolutionRatios from local capabilities.resolutions
    resolutionRatios = {};
    for (const res of resKeys) {
      const items = capabilities.resolutions?.[res];
      if (Array.isArray(items)) {
        resolutionRatios[res] = items.map(item => item.ratio);
      }
    }

    const [minDuration, maxDuration] = capabilities.outputVideo?.durationRange || [];
    durations = Array.from(
      { length: maxDuration - minDuration + 1 },
      (_, i) => `${minDuration + i}s`,
    );

    refModes = getAvailableVideoReferenceModes(capabilities);
    supportsAudio = false;
  }

  return {
    ratios,
    resolutions,
    durations,
    resolutionRatios,
    refModes,
    supportsAudio,
    defaults: capabilities.defaults || {
      ratio: ratios[0]?.value,
      resolution: resolutions[0],
      duration: durations[0],
      refMode: refModes[0]?.value,
    },
  };
}

/** 输入卡片会把聚合选项展开为实际子路由。只携带用户选择，不转发旧接口参数包。 */
export function creationComposerInput(payload, models) {
  const matches = models.filter(item => item.model_id === payload.model && item.is_enabled);
  if (matches.length !== 1 || !matches[0].modelRef) throw new Error('所选模型不可用或身份不明确，请重新选择');
  const { genType, submittedRevision, prompt, files } = payload;
  const base = { genType, submittedRevision, prompt, modelRef: matches[0].modelRef };
  if (genType === 'dubbing') {
    const { voiceId, pitch, speed, volume, voice_modify: effects } = payload;
    const voiceModify = effects && { pitch: effects.pitch, intensity: effects.intensity,
      timbre: effects.timbre, soundEffects: effects.sound_effects };
    return { ...base, voiceId, pitch, speed, volume, voiceModify, emotion: payload.emotion,
      ...(payload.segments && { segments: payload.segments }),
      ...(payload.displayPrompt && { displayPrompt: payload.displayPrompt }) };
  }
  if (genType === 'video') {
    const { videoRatio, videoResolution, videoDuration, soundEnabled, firstFrameFile, lastFrameFile, liveMaterialFiles } = payload;
    return { ...base, files, videoRatio, videoResolution, videoDuration, soundEnabled, firstFrameFile, lastFrameFile,
      generationMode: payload.generation_mode, liveMaterialFiles };
  }
  return { ...base, files, ratio: payload.ratio, resolution: payload.resolution, count: payload.count };
}
