import { submitStoryboardGeneration, submitFirstStoryboardGeneration, readStoryboardGenerationTask } from './StoryboardGenerationV1.js';
import { listStoryboardV1, createStoryboardV1, updateStoryboardV1, deleteStoryboardV1, reorderStoryboardV1, copyStoryboardV1, candidatesStoryboardV1, registerStoryboardV1, finalStoryboardV1, deleteCandidateStoryboardV1, uploadStoryboardV1, downloadCandidateStoryboardV1 } from './StoryboardV1Adapter.js';
import { validateVideoRequestImages } from './VideoReferenceValidation.js';
const BASE = import.meta.env.VITE_API_BASE_URL;
import { assertImageReferenceUrls } from './ImageReferences.js';

// 更新记录：2026-08-11 分镜图片/视频生成错误保留后端原始响应，便于定位 5xx；
//           2026-08-06 创作表单保存同时覆盖主体字段，并与最新 mainRefs 快照串行提交，避免刷新后旧主体恢复。

import { authFetch, authFetchForm } from './request.js';
import { assertVideoRequestCapabilities } from '../utils/videoModelCapabilities';
import { invalidate } from '../utils/cache.js';
import { K } from '../utils/cacheKeys.js';
import { buildStoryboardSubjectFields, isStoryboardSubjectReference, serializeStoryboardReferenceItem } from '../utils/storyboardDataAdapter.js';
import { readResponseBlobWithProgress } from '../utils/responseBlobProgress';

// 分镜写操作后统一失效该项目的分镜缓存 + 概览（概览含分镜进度）
function invalidateStoryboards(projectId) {
  invalidate(K.storyboardsPrefix(projectId));
  invalidate(K.storyboardPagePrefix(projectId));
  invalidate(K.storyboardMediaCandidatesPrefix(projectId));
  invalidate(K.projectOverview(projectId));
}

function normalizeStoryboardImageSize(value) {
  if (typeof value !== 'string') return value;

  const trimmed = value.trim();
  if (!trimmed) return value;

  if (/^\d+x\d+$/i.test(trimmed)) return trimmed.toLowerCase();
  if (/^[234]k$/i.test(trimmed)) return trimmed.toLowerCase();

  const aliasMap = {
    '1024': '1024x1024',
    '1536': '1536x1536',
    '2048': '2k',
    '3072': '3k',
    '4096': '4k',
    '2K': '2k',
    '3K': '3k',
    '4K': '4k',
  };

  return aliasMap[trimmed] || trimmed;
}

// 分镜列表缓存只服务于首屏文字和结构化字段。媒体候选会单独从
// media-candidates 接口读取，避免把大体积媒体元数据或 data URL 写进 localStorage。
export function compactStoryboardForCache(item = {}) {
  if (!item || typeof item !== 'object') return item;
  const compact = { ...item };
  const dropLargeValue = (value) => {
    if (typeof value !== 'string') return value;
    if (value.startsWith('data:') || value.length > 200_000) return undefined;
    return value;
  };

  for (const key of ['image_url', 'video_url', 'imageUrl', 'videoUrl', 'thumbnail_url', 'poster_url', 'reference_image_urls', 'reference_images']) {
    if (!(key in compact)) continue;
    if (Array.isArray(compact[key])) {
      compact[key] = compact[key]
        .map((value) => {
          if (typeof value === 'string') return dropLargeValue(value);
          if (!value || typeof value !== 'object') return value;
          const next = { ...value };
          for (const urlKey of ['url', 'image_url', 'imageUrl', 'thumbnail_url', 'thumbnailUrl', 'poster_url', 'posterUrl']) {
            if (urlKey in next) next[urlKey] = dropLargeValue(next[urlKey]);
          }
          return next;
        })
        .filter(Boolean);
    } else {
      compact[key] = dropLargeValue(compact[key]);
    }
  }

  // 某些历史记录会把原始供应商响应或二进制内容放进 gen_params。
  // 保留生成参数和可恢复的轻量创作表单，但移除明显的大字段，保证文字缓存可持久化。
  const genParams = compact.gen_params ?? compact.genParams;
  if (genParams && typeof genParams === 'object') {
    const nextParams = { ...genParams };
    const compactValue = (value) => {
      if (typeof value === 'string') {
        return value.startsWith('data:') || value.length > 200_000 ? undefined : value;
      }
      if (Array.isArray(value)) {
        return value.map(compactValue).filter((item) => item !== undefined);
      }
      if (value && typeof value === 'object') {
        return Object.fromEntries(
          Object.entries(value)
            .map(([key, item]) => [key, compactValue(item)])
            .filter(([, item]) => item !== undefined),
        );
      }
      return value;
    };
    Object.keys(nextParams).forEach((key) => {
      nextParams[key] = compactValue(nextParams[key]);
      if (nextParams[key] === undefined) delete nextParams[key];
    });
    compact.gen_params = nextParams;
    delete compact.genParams;
  }
  return compact;
}

// 候选媒体跨刷新只缓存卡片渲染所需的轻量索引，不保存完整候选对象。
// 分镜列和时间轴都依赖这些封面字段；生成参数、参考图数组和供应商响应仍只保留在当前会话内。
// 详情弹窗还需要提示词和参考素材字段（media-candidates 的 prompt_resolved 等），
// 因此额外保留小体积的提示词、参考图、首尾帧、参考模式、生成参数和裁剪后的 metadata。
export async function apiGetStoryboards(projectId, options = {}) { return listStoryboardV1(projectId, options); }

export async function apiCreateStoryboard(projectId, data) {
 const result = await createStoryboardV1(projectId, data); invalidateStoryboards(projectId); return result;
}
export async function apiCopyStoryboard(projectId, episodeId, shotId) {
 const result = await copyStoryboardV1(projectId, episodeId, shotId); invalidateStoryboards(projectId); return result;
}
export async function apiUpdateStoryboard(projectId, storyboardId, data) {
 const result = await updateStoryboardV1(projectId, storyboardId, data); invalidateStoryboards(projectId); return result;
}

/**
 * 持久化分镜创作面板的编辑状态。
 * 结构化表单放在 gen_params.creation_form，提示词同步写入分镜已有字段，
 * 这样既能完整恢复前端表单，也兼容后端已有的提示词读取逻辑。
 */
export async function apiUpdateStoryboardCreationForm(projectId, storyboardId, { image, video, genParams, mainRefs }) {
  const imageState = image && typeof image === 'object' ? image : {};
  const videoState = video && typeof video === 'object' ? video : {};
  const referenceItems = [
    ...(Array.isArray(mainRefs) ? mainRefs : []),
    ...(imageState.refImages || []),
    ...(videoState.refImages || []),
  ]
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      // Seedance 的 fileUrl 可能来自历史快照并指向 asset://；展示与持久化优先使用真实预览/源文件地址。
      const url = item.url || item.previewUrl || item.preview_url || item.sourceUrl || item.source_url || item.fileUrl || item.file_url;
      return url ? { ...item, url } : null;
    })
    .filter(Boolean)
    .filter((item) => !item.uploading)
    .filter((item) => !isStoryboardSubjectReference(item))
    .filter((item, index, list) => {
      const key = item.assetId || item.asset_id || item.id || item.url;
      return list.findIndex((candidate) => (candidate.assetId || candidate.asset_id || candidate.id || candidate.url) === key) === index;
    })
    .map(serializeStoryboardReferenceItem)
    .filter(Boolean);
  const referenceImageUrls = referenceItems.map((item) => item.url).filter(Boolean);
  const hasMainRefs = Array.isArray(mainRefs);
  const subjectFields = hasMainRefs
    ? buildStoryboardSubjectFields(mainRefs)
    : {};
  const persistedSubjectRefs = hasMainRefs
    ? mainRefs.map(serializeStoryboardReferenceItem).filter(Boolean)
    : null;
  const persistedVideoState = hasMainRefs
    ? { ...videoState, refSubjects: persistedSubjectRefs }
    : videoState;
  const creationForm = {
    image: imageState,
    video: persistedVideoState,
  };
  return apiUpdateStoryboard(projectId, storyboardId, {
    ...subjectFields,
    image_prompt: imageState.prompt ?? null,
    video_prompt: videoState.prompt ?? null,
    // 首尾帧模式提示词独立持久化：全能参考提示词保留在 video_prompt（含 @主体 标签），
    // 首尾帧纯文本写入 video_frame_prompt，互不覆盖。后端暂未支持该字段时会被忽略，不影响现有保存。
    video_frame_prompt: typeof videoState.frame_prompt === 'string' ? videoState.frame_prompt : null,
    video_prompt_mentions: Array.isArray(videoState.video_prompt_mentions)
      ? videoState.video_prompt_mentions
      : [],
    // 创作表单是主数据；顶层字段用于兼容后端裁剪 creation_form 或列表恢复不带嵌套表单的情况。
    reference_image_urls: referenceImageUrls,
    reference_images: referenceItems,
    gen_params: {
      ...(genParams && typeof genParams === 'object' ? genParams : {}),
      ...(hasMainRefs ? subjectFields : {}),
      // 同时保留标准顶层字段和 gen_params 内的兼容字段。
      // 部分后端响应会裁剪 creation_form，但会原样保留 gen_params 里的普通字段。
      reference_image_urls: referenceImageUrls,
      reference_images: referenceItems,
      creation_form: creationForm,
    },
  });
}

// ── 分镜候选媒体 ─────────────────────────────────────────────────────────────

export async function apiListStoryboardMediaCandidates(projectId, storyboardId) {
 return (await candidatesStoryboardV1(projectId, storyboardId)).map(normalizeStoryboardMediaCandidate);
}

export function normalizeStoryboardMediaCandidate(item = {}) {
  const rawMetadata = item.metadata ?? item.metadata_json ?? item.metadataJson ?? {};
  const metadata = typeof rawMetadata === 'string'
    ? (() => { try { return JSON.parse(rawMetadata) || {}; } catch { return {}; } })()
    : (rawMetadata && typeof rawMetadata === 'object' ? rawMetadata : {});
  const parseObject = (value) => {
    if (!value) return {};
    if (typeof value === 'object' && !Array.isArray(value)) return value;
    if (typeof value !== 'string') return {};
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  };
  const parameterContainers = [
    item.params, item.parameters, item.generation, item.options,
    item.gen_params, item.genParams, item.generation_params, item.generationParams,
    item.provider_params, item.providerParams,
    metadata.params, metadata.parameters, metadata.generation, metadata.options,
    metadata.gen_params, metadata.genParams, metadata.generation_params, metadata.generationParams,
    metadata.provider_params, metadata.providerParams,
  ].map(parseObject).filter((value) => Object.keys(value).length > 0);
  const mergedParams = Object.assign({}, ...parameterContainers, {
    expand_options: item.expand_options ?? item.expandOptions ?? metadata.expand_options ?? metadata.expandOptions,
    subject_completion_options: item.subject_completion_options ?? item.subjectCompletionOptions ?? metadata.subject_completion_options ?? metadata.subjectCompletionOptions,
    optimize_prompt: item.optimize_prompt ?? item.optimizePrompt ?? metadata.optimize_prompt ?? metadata.optimizePrompt,
    sequential_image_generation: item.sequential_image_generation ?? item.sequentialImageGeneration ?? metadata.sequential_image_generation ?? metadata.sequentialImageGeneration,
  });
  const prompt = item.input_prompt ?? item.inputPrompt ?? item.prompt ?? item.prompt_raw ?? item.promptRaw
    ?? item.prompt_resolved ?? item.promptResolved
    ?? metadata.input_prompt ?? metadata.inputPrompt ?? metadata.prompt ?? metadata.prompt_raw ?? metadata.promptRaw
    ?? metadata.prompt_resolved ?? metadata.promptResolved
    ?? mergedParams.input_prompt ?? mergedParams.inputPrompt ?? mergedParams.prompt
    ?? mergedParams.prompt_raw ?? mergedParams.promptRaw ?? mergedParams.prompt_resolved ?? mergedParams.promptResolved;
  const generationParams = mergedParams;
  const mediaType = item.mediaType
    ?? item.media_type
    ?? (item.type?.startsWith('video') || item.preview_video_url || item.previewVideoUrl || item.video_url || item.videoUrl ? 'video' : 'image');
  const generatedImage = Array.isArray(item.generated_images) ? item.generated_images[0] : null;
  const metadataGeneratedImage = Array.isArray(metadata.generated_images) ? metadata.generated_images[0] : null;
  const imageDerivative = generatedImage || metadataGeneratedImage || {};
  const previewUrl = item.preview_url
    ?? item.previewUrl
    ?? metadata.preview_url
    ?? metadata.previewUrl
    ?? imageDerivative.preview_url
    ?? imageDerivative.previewUrl;
  const thumbnailUrl = item.thumbnail_url
    ?? item.thumbnailUrl
    ?? metadata.thumbnail_url
    ?? metadata.thumbnailUrl
    ?? imageDerivative.thumbnail_url
    ?? imageDerivative.thumbnailUrl;
  const videoThumbnailUrl = item.video_thumbnail_url
    ?? item.videoThumbnailUrl
    ?? metadata.video_thumbnail_url
    ?? metadata.videoThumbnailUrl;
  const previewVideoUrl = item.preview_video_url
    ?? item.previewVideoUrl
    ?? metadata.preview_video_url
    ?? metadata.previewVideoUrl;
  const posterUrl = item.poster_url
    ?? item.posterUrl
    ?? metadata.poster_url
    ?? metadata.posterUrl;
  const normalizedUrl = mediaType === 'video'
    ? (item.url
      ?? item.file_url
      ?? item.fileUrl
      ?? item.preview_video_url
      ?? item.previewVideoUrl
      ?? item.video_url
      ?? item.videoUrl
      ?? item.preview_url
      ?? item.large_url
      ?? item.thumbnail_url
      ?? item.thumbnailUrl)
    : (item.url
      ?? item.file_url
      ?? item.fileUrl
      ?? item.preview_url
      ?? item.previewUrl
      ?? item.large_url
      ?? item.thumbnail_url
      ?? item.thumbnailUrl);
  const videoSourceUrls = mediaType === 'video'
    ? new Set([normalizedUrl, previewVideoUrl].filter(Boolean))
    : new Set();
  const safeImageUrl = (value) => (value && !videoSourceUrls.has(value) ? value : null);
  const resolvedThumbnailUrl = mediaType === 'video' ? safeImageUrl(thumbnailUrl) : thumbnailUrl;
  const resolvedPosterUrl = mediaType === 'video' ? safeImageUrl(posterUrl) : posterUrl;
  const resolvedVideoThumbnailUrl = mediaType === 'video' ? safeImageUrl(videoThumbnailUrl) : videoThumbnailUrl;
  const normalized = {
    ...item,
    id: item.id,
    historyId: item.history_id ?? item.historyId,
    storyboardId: item.storyboardId ?? item.storyboard_id,
    mediaType,
    url: normalizedUrl,
    thumbnailUrl: resolvedThumbnailUrl,
    posterUrl: resolvedPosterUrl,
    previewUrl,
    previewVideoUrl,
    videoThumbnailUrl: resolvedVideoThumbnailUrl,
    mediaPreviewUrl: mediaType === 'video' ? (resolvedVideoThumbnailUrl || resolvedPosterUrl) : (previewUrl || resolvedThumbnailUrl),
    downloadUrl: item.downloadUrl ?? item.download_url,
    isFinalized: Boolean(item.isFinalized ?? item.is_finalized ?? false),
    source: item.source ?? item.source_type ?? item.sourceType ?? metadata.source ?? metadata.source_type ?? metadata.sourceType,
    detailSource: item.detailSource ?? item.detail_source ?? item.source_type ?? item.sourceType ?? metadata.detailSource ?? metadata.detail_source,
    createdAt: item.createdAt ?? item.created_at,
    metadata,
    inputPrompt: prompt,
    prompt,
    model: item.model ?? metadata.model ?? mergedParams.model,
    resolution: item.resolution ?? metadata.resolution ?? metadata.size ?? mergedParams.resolution ?? mergedParams.size,
    duration: item.duration ?? metadata.duration ?? mergedParams.duration,
    ratio: item.ratio ?? item.aspect_ratio ?? item.aspectRatio ?? metadata.ratio ?? metadata.aspect_ratio ?? metadata.aspectRatio ?? mergedParams.ratio ?? mergedParams.aspect_ratio ?? mergedParams.aspectRatio,
    referenceImages: item.reference_images ?? item.referenceImages
      ?? item.reference_image_urls ?? item.referenceImageUrls
      ?? item.ref_images ?? item.refImages
      ?? metadata.reference_images ?? metadata.referenceImages
      ?? metadata.reference_image_urls ?? metadata.referenceImageUrls
      ?? metadata.ref_images ?? metadata.refImages
      ?? mergedParams.reference_images ?? mergedParams.referenceImages
      ?? mergedParams.reference_image_urls ?? mergedParams.referenceImageUrls
      ?? mergedParams.ref_images ?? mergedParams.refImages,
    genParams: generationParams && typeof generationParams === 'object' ? generationParams : {},
    prompt_raw: item.prompt_raw ?? item.promptRaw ?? metadata.prompt_raw ?? metadata.promptRaw ?? mergedParams.prompt_raw ?? mergedParams.promptRaw,
    prompt_resolved: item.prompt_resolved ?? item.promptResolved ?? metadata.prompt_resolved ?? metadata.promptResolved ?? mergedParams.prompt_resolved ?? mergedParams.promptResolved,
    assetId: item.assetId ?? item.asset_id ?? metadata?.asset_id ?? metadata?.assetId,
  };
  // 保留 snake_case 别名，兼容当前尚未迁移的展示组件和历史缓存。
  return {
    ...normalized,
    storyboard_id: normalized.storyboardId,
    media_type: normalized.mediaType,
    thumbnail_url: normalized.thumbnailUrl,
    poster_url: normalized.posterUrl,
    preview_url: normalized.previewUrl,
    preview_video_url: normalized.previewVideoUrl,
    video_thumbnail_url: normalized.videoThumbnailUrl,
    media_preview_url: normalized.mediaPreviewUrl,
    download_url: normalized.downloadUrl,
    is_finalized: Boolean(normalized.isFinalized),
    created_at: normalized.createdAt,
    input_prompt: normalized.inputPrompt,
    gen_params: normalized.genParams,
    generation_params: normalized.genParams,
    detail_source: normalized.detailSource,
  };
}

export async function apiCreateStoryboardMediaCandidate(projectId, storyboardId, data) {
 const result = await registerStoryboardV1(projectId, storyboardId, data); invalidateStoryboards(projectId); return normalizeStoryboardMediaCandidate(result);
}
export async function apiUpdateStoryboardMediaCandidate(projectId, storyboardId, mediaId, data) {
 const result = await finalStoryboardV1(projectId, storyboardId, mediaId, data.is_finalized); invalidateStoryboards(projectId); return normalizeStoryboardMediaCandidate(result);
}
export async function apiDeleteStoryboardMediaCandidate(projectId, storyboardId, mediaId) {
 const result = await deleteCandidateStoryboardV1(projectId, storyboardId, mediaId); invalidateStoryboards(projectId); return result;
}

export async function apiDownloadStoryboardMediaCandidate(projectId, storyboardId, mediaId, { onProgress } = {}) {
 return downloadCandidateStoryboardV1(projectId, storyboardId, mediaId, onProgress);
}

export async function apiDeleteStoryboard(projectId, storyboardId) {
 const result = await deleteStoryboardV1(projectId, storyboardId); invalidateStoryboards(projectId); return result;
}
export async function apiReorderStoryboards(projectId, ordered_ids, episodeId) {
 const result = await reorderStoryboardV1(projectId, episodeId, ordered_ids); invalidateStoryboards(projectId); return result;
}

function unwrapStoryboardTaskResponse(data) {
  let payload = data?.data ?? data?.payload ?? data;
  if (payload?.task && typeof payload.task === 'object') return payload.task;
  if (payload && typeof payload === 'object' && (
    payload.id || payload.task_id || payload.taskId || payload.status || payload.raw_status
  )) return payload;
  if (payload?.result && typeof payload.result === 'object') {
    payload = payload.result;
    if (payload.task && typeof payload.task === 'object') return payload.task;
  }
  return payload;
}

export async function apiGenerateStoryboardsFromEpisode(projectId, options = {}) {
 const result = await submitStoryboardGeneration(projectId, options); invalidateStoryboards(projectId); return result;
}
export async function apiGenerateStoryboardsFromFinalScript(projectId, options = {}) {
 const result = await submitFirstStoryboardGeneration(projectId, options); invalidateStoryboards(projectId); return result;
}

// ── 分镜图片/视频生成 ─────────────────────────────────────────────────────────

export async function apiGenerateStoryboardImage(projectId, storyboardId, params) {
  assertImageReferenceUrls(params.reference_images);
  const normalizedSize = normalizeStoryboardImageSize(params?.size || params?.resolution);
  const payload = {
    ...params,
    size: normalizedSize,
    resolution: normalizedSize,
  };

  const res = await authFetch(
    `${BASE}/api/projects/${projectId}/storyboards/${storyboardId}/generate-image`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    let detail = '';
    let rawBody = '';
    try {
      rawBody = await res.text();
      try {
        const body = JSON.parse(rawBody);
        detail = body?.detail || body?.message || '';
        if (typeof detail === 'object') detail = JSON.stringify(detail);
      } catch {
        detail = rawBody || '';
      }
    } catch { /* 忽略非 JSON 错误响应 */ }
    const message = (detail || rawBody || `生成失败（${res.status}）`).slice(0, 500);
    const err = new Error(message);
    err.status = res.status;
    err.rawBody = rawBody || undefined;
    if (rawBody) console.error('[apiGenerateStoryboardImage] 后端原始响应:', rawBody.slice(0, 2000));
    throw err;
  }
  return unwrapStoryboardTaskResponse(await res.json());
}

export async function apiGenerateStoryboardVideo(projectId, storyboardId, params) {
  await validateVideoRequestImages(params);
  const hasAudioReference = Boolean(params.reference_audio_url)
    || (Array.isArray(params.attachments)
      && params.attachments.some((item) => item?.asset_type === 'audio'));
  if (params.videoCapabilities || params.supportedGenerationModes) {
    assertVideoRequestCapabilities({
      generationMode: params.generate_mode,
      referenceMode: params.reference_mode,
      capabilities: params.videoCapabilities || {},
      supportedGenerationModes: params.supportedGenerationModes || [],
      isSeedance: Boolean(params.isSeedance),
      hasAudio: hasAudioReference,
    });
  }
  const {
    modelName,
    videoCapabilities,
    supportedGenerationModes,
    isSeedance,
    reference_audios: referenceAudios,
    ...requestParams
  } = params;
  void modelName;
  void videoCapabilities;
  void supportedGenerationModes;
  void isSeedance;
  void referenceAudios;
  const res = await authFetch(
    `${BASE}/api/projects/${projectId}/storyboards/${storyboardId}/generate-video`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestParams),
    }
  );
  if (!res.ok) {
    let detail = '';
    let rawBody = '';
    try {
      rawBody = await res.text();
      try {
        const body = JSON.parse(rawBody);
        detail = body?.detail || body?.message || '';
        if (typeof detail === 'object') detail = JSON.stringify(detail);
      } catch {
        detail = rawBody || '';
      }
    } catch { /* 忽略非 JSON 错误响应 */ }
    const message = (detail || rawBody || `生成失败（${res.status}）`).slice(0, 500);
    const err = new Error(message);
    err.status = res.status;
    err.rawBody = rawBody || undefined;
    if (rawBody) console.error('[apiGenerateStoryboardVideo] 后端原始响应:', rawBody.slice(0, 2000));
    throw err;
  }
  return res.json();
}

// ── 分镜文件上传/下载 ─────────────────────────────────────────────────────────

/**
 * 将文件名中的非 ASCII 字符替换为下划线，保留扩展名。
 * 避免部分服务端（python-multipart）解析 Content-Disposition 中中文文件名时报 500。
 */
function safeFileName(file) {
  const ext = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.')) : '';
  const base = file.name.slice(0, file.name.length - ext.length);
  const safeBase = Array.from(base, (char) => char.codePointAt(0) < 128 ? char : '_').join('') || 'upload';
  return safeBase + ext;
}

export async function apiUploadStoryboardImage(projectId, storyboardId, file) {
 const result = await uploadStoryboardV1(projectId, storyboardId, file, 'image'); invalidateStoryboards(projectId); return result;
}
export async function apiUploadStoryboardVideo(projectId, storyboardId, file) {
 const result = await uploadStoryboardV1(projectId, storyboardId, file, 'video'); invalidateStoryboards(projectId); return result;
}

export async function apiDownloadStoryboardVideo(projectId, storyboardId) {
  const res = await authFetch(
    `${BASE}/api/projects/${projectId}/storyboards/${storyboardId}/download-video`,
    { headers: { 'Content-Type': 'application/json' } }
  );
  return res.blob();
}

export async function apiBatchDownloadStoryboardImages(projectId, storyboard_ids, { onProgress } = {}) {
  const res = await authFetch(`${BASE}/api/projects/${projectId}/storyboards/download/images`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ storyboard_ids }),
  });
  return readResponseBlobWithProgress(res, onProgress);
}

export async function apiBatchDownloadStoryboardVideos(projectId, storyboard_ids, { onProgress } = {}) {
  const res = await authFetch(`${BASE}/api/projects/${projectId}/storyboards/download/videos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ storyboard_ids }),
  });
  return readResponseBlobWithProgress(res, onProgress);
}

// ── 通用文件上传（图片）──────────────────────────────────────────────────────

export async function apiUploadImage(file) {
  const form = new FormData();
  form.append('file', file, safeFileName(file));
  const res = await authFetchForm(`${BASE}/api/images/upload`, {
    method: 'POST',
    body: form,
  });
  return res.json();
}

// ── Legacy aliases（兼容旧页面调用）────────────────────────────────────────────

export const apiUploadFile = apiUploadImage;
export const apiGetShots = apiGetStoryboards;
export const apiCreateShot = apiCreateStoryboard;
export const apiDeleteShot = apiDeleteStoryboard;

export async function apiUpdateShot(storyboardId, data) {
  console.warn('[api] apiUpdateShot 缺少 projectId，调用方应改用 apiUpdateStoryboard(projectId, storyboardId, data)');
  return { id: storyboardId, ...data };
}

export async function apiUpdateShotFinalized(shotId, finalized) {
  console.warn('[api] apiUpdateShotFinalized: 后端 StoryboardUpdate 无 finalized 字段，此调用为 no-op');
  return { id: shotId, finalized };
}

export async function apiReorderShots(_episodeId, _orderedIds) {
  void _episodeId;
  void _orderedIds;
  console.warn('[api] apiReorderShots 缺少 projectId，调用方应改用 apiReorderStoryboards(projectId, ordered_ids)');
}

export const apiGenerateImage = apiGenerateStoryboardImage;
export const apiGenerateVideo = apiGenerateStoryboardVideo;

// ── 任务轮询 ──────────────────────────────────────────────────────────────────

export async function apiGetTask(taskId, projectId) {
  if (projectId) return readStoryboardGenerationTask(projectId, taskId);
  const res = await authFetch(`${BASE}/api/tasks/${taskId}`, {
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    let detail = '';
    try {
      const body = await res.json();
      detail = body?.detail || body?.message || '';
      if (typeof detail === 'object') detail = JSON.stringify(detail);
    } catch { /* 忽略非 JSON 错误响应 */ }
    const err = new Error(detail || `获取任务状态失败（${res.status}）`);
    err.status = res.status;
    throw err;
  }
  return unwrapStoryboardTaskResponse(await res.json());
}
