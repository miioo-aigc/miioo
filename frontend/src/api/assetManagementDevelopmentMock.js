/**
 * 资产库开发期假数据。
 *
 * 使用方式：Vite 开发环境默认启用；设置 VITE_ASSET_MANAGEMENT_MOCK=false 可关闭。
 * 清理方式：删除本文件与 assetManagementDevelopmentApi.js，移除 AssetsPage 的开发 API 注入，
 * 并移除本地环境变量即可；页面和正式响应结构无需调整。
 */

const MOCK_CURSOR_PREFIX = 'asset-mock-offset:';
const DAY_MS = 24 * 60 * 60 * 1000;

export const assetManagementDevelopmentMockEnabled = Boolean(import.meta.env?.DEV)
  && import.meta.env?.VITE_ASSET_MANAGEMENT_MOCK !== 'false';

const IMAGE_URLS = [
  '/about/videos/hero/video-01.jpg',
  '/about/videos/hero/video-02.jpg',
  '/about/videos/hero/video-03.jpg',
  '/about/videos/hero/video-04.jpg',
  '/about/videos/hero/video-05.jpg',
  '/about/videos/hero/video-06.jpg',
  '/about/videos/hero/video-07.jpg',
];

const VIDEO_URLS = [
  '/video/bg-video-01.webm',
  '/video/bg-video-02.webm',
  '/video/bg-video-03.webm',
  '/about/videos/feature01/feature01-01.webm',
  '/about/videos/feature01/feature01-02.webm',
  '/about/videos/feature02/feature02-01.webm',
  '/about/videos/feature02/feature02-02.webm',
];

function createSilentWavDataUrl(durationSeconds = 0.4) {
  const sampleRate = 8000;
  const sampleCount = Math.max(1, Math.floor(sampleRate * durationSeconds));
  const bytes = new Uint8Array(44 + sampleCount * 2);
  const view = new DataView(bytes.buffer);
  const writeText = (offset, value) => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
  };
  writeText(0, 'RIFF');
  view.setUint32(4, 36 + sampleCount * 2, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, 'data');
  view.setUint32(40, sampleCount * 2, true);
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return `data:audio/wav;base64,${window.btoa(binary)}`;
}

const AUDIO_URL = createSilentWavDataUrl();

let sequence = 0;
let operationSequence = 0;

const nextId = (prefix) => `${prefix}-${++sequence}`;
const nextOperationId = () => `asset-operation-${++operationSequence}`;
const clone = (value) => structuredClone(value);
const isoFromNow = (hoursAgo) => new Date(Date.now() - hoursAgo * 60 * 60 * 1000).toISOString();
const expiresInDays = (days) => new Date(Date.now() + days * DAY_MS).toISOString();

function mockError(message, status = 400, code = 'MOCK_REQUEST_ERROR') {
  const error = new Error(message);
  error.status = status;
  error.detail = message;
  error.code = code;
  return error;
}

function waitForMock(signal, delay = 70) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('请求已取消', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, delay);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('请求已取消', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function mediaSummary({ id, type, index = 0, name }) {
  if (type === 'audio') {
    return {
      id,
      availability: 'available',
      content_type: name?.toLowerCase().endsWith('.wav') ? 'audio/wav' : 'audio/mpeg',
      size_bytes: 842_000 + index * 71_000,
      thumbnail_url: IMAGE_URLS[index % IMAGE_URLS.length],
      preview_url: AUDIO_URL,
      original_url: AUDIO_URL,
      url_expires_at: expiresInDays(1),
      width: null,
      height: null,
      duration_ms: 18_000 + index * 4_000,
    };
  }

  const imageUrl = IMAGE_URLS[index % IMAGE_URLS.length];
  if (type === 'video') {
    return {
      id,
      availability: 'available',
      content_type: 'video/webm',
      size_bytes: 3_900_000 + index * 530_000,
      thumbnail_url: imageUrl,
      preview_url: VIDEO_URLS[index % VIDEO_URLS.length],
      original_url: VIDEO_URLS[index % VIDEO_URLS.length],
      url_expires_at: expiresInDays(1),
      width: 1920,
      height: 1080,
      duration_ms: 6_000 + index * 1_200,
    };
  }

  return {
    id,
    availability: 'available',
    content_type: 'image/jpeg',
    size_bytes: 660_000 + index * 83_000,
    thumbnail_url: imageUrl,
    preview_url: imageUrl,
    original_url: imageUrl,
    url_expires_at: expiresInDays(1),
    width: 1920,
    height: 1080,
    duration_ms: null,
  };
}

const HISTORY_SEEDS = [
  ['image', '星河计划 · 角色定稿', '星河计划', '第 1 集 / 角色设定', 2, false],
  ['image', '夏日海报 · 主视觉', '夏日品牌 campaign', '海报 / 主视觉', 5, false],
  ['image', '国风角色 · 林夏', '山海异闻录', '第 2 集 / 分镜 07', 8, true],
  ['image', '产品静物 · 白光棚拍', '新品发布项目', '产品图 / 封面', 12, false],
  ['image', '场景探索 · 雨夜街道', '赛博侦探', null, null, false],
  ['video', '城市转场 · 夜景航拍', '城市脉搏', '片头 / 镜头 03', 3, false],
  ['video', '角色入场 · 慢动作', '星河计划', '第 1 集 / 分镜 12', 9, false],
  ['video', '产品旋转展示', '新品发布项目', '产品视频 / 主片', 18, true],
  ['video', '氛围镜头 · 海面日出', '旅途纪录片', '第 3 集 / 空镜', 26, false],
  ['video', '绿幕素材 · 人物转身', null, null, 34, false],
  ['audio', '旁白试听 · 青年女声', '旅途纪录片', '第 3 集 / 旁白', 1, false],
  ['audio', '环境音 · 雨夜街道', '赛博侦探', '声音设计 / 环境', 7, false],
  ['audio', '品牌短音效 · 品牌落版', '夏日品牌 campaign', '声音设计 / 标识音', 15, true],
  ['audio', '角色对白 · 林夏样音', '山海异闻录', '第 2 集 / 对白', 22, false],
  ['audio', '节奏铺底 · 轻快电子', null, null, 40, false],
];

const historyItems = HISTORY_SEEDS.map(([mediaType, name, projectName, contextName, hoursAgo, sourceDeleted], index) => {
  const id = `history-${mediaType}-${index + 1}`;
  const mediaId = `history-media-${mediaType}-${index + 1}`;
  return {
    id,
    asset_id: `preview-source-${mediaType}-${index + 1}`,
    generated_output_id: `generated-output-${index + 1}`,
    media_id: mediaId,
    name,
    media_type: mediaType,
    completed_at: isoFromNow(hoursAgo),
    source: {
      mode: projectName ? 'creative' : 'standalone',
      project_id: projectName ? `project-${index % 4 + 1}` : null,
      project_name_snapshot: projectName,
      context_type: contextName ? 'storyboard' : null,
      context_id: contextName ? `context-${index + 1}` : null,
      context_name_snapshot: contextName,
      source_deleted: sourceDeleted,
    },
    media: mediaSummary({ id: mediaId, type: mediaType, index, name }),
    created_at: isoFromNow(hoursAgo + 1),
  };
});

/** 演示编辑只追加独立历史，不调用收费生成服务，也不覆盖原记录。 */
export async function previewHistoryEdit(id, options, resourceType = 'generation_history') {
  await waitForMock();
  const source = (resourceType === 'library_item' ? libraryItems : historyItems).find((item) => item.id === id);
  if (!source) throw mockError('原历史已不存在', 404);
  const mode = options.edit_mode || options.mode;
  let url = source.media.original_url || source.media.preview_url;
  if (options.file instanceof Blob) url = URL.createObjectURL(options.file);
  const type = mode === 'frame_extract' ? 'image' : source.media_type || source.media.content_type?.split('/')[0];
  if (mode === 'frame_extract') url = source.media.thumbnail_url || IMAGE_URLS[0];
  const assetId = nextId('preview-edited');
  const result = { ...clone(source), id: nextId('history'), asset_id: assetId,
    name: source.name + ' · 编辑演示', media_type: type, completed_at: new Date().toISOString(),
    edit_type: type + '_edit', edit_mode: mode, source_asset_id: source.asset_id,
    media: { ...source.media, id: assetId, original_url: url, preview_url: url, content_type: type + (type === 'image' ? '/png' : type === 'audio' ? '/wav' : '/webm') },
  };
  historyItems.unshift(result);
  return { ...result, original_url: url, video_url: type === 'video' ? url : undefined,
    originalUrl: url, imageUrl: type === 'image' ? url : undefined, videoUrl: type === 'video' ? url : undefined,
    creationAssetId: assetId, backendId: assetId };
}

const libraryFolders = [
  { id: 'folder-brand', node_type: 'folder', parent_id: null, name: '品牌素材', display_depth: 1, version: 3, created_at: isoFromNow(72) },
  { id: 'folder-brand-social', node_type: 'folder', parent_id: 'folder-brand', name: '社媒发布', display_depth: 2, version: 2, created_at: isoFromNow(60) },
  { id: 'folder-delivery', node_type: 'folder', parent_id: null, name: '项目交付', display_depth: 1, version: 4, created_at: isoFromNow(48) },
  { id: 'folder-audio', node_type: 'folder', parent_id: null, name: '音频归档', display_depth: 1, version: 1, created_at: isoFromNow(36) },
];

const LIBRARY_FILE_SEEDS = [
  ['file-root-image', null, '品牌主视觉.jpg', 'image', 1],
  ['file-root-video', null, '品牌宣传片.webm', 'video', 2],
  ['file-root-audio', null, '品牌旁白.mp3', 'audio', 3],
  ['file-brand-logo', 'folder-brand', '品牌标识组合.jpg', 'image', 4],
  ['file-brand-photo', 'folder-brand', '产品棚拍主图.jpg', 'image', 5],
  ['file-brand-motion', 'folder-brand', '产品旋转展示.webm', 'video', 6],
  ['file-brand-sound', 'folder-brand', '品牌标识音.mp3', 'audio', 7],
  ['file-social-cover', 'folder-brand-social', '夏日海报封面.jpg', 'image', 8],
  ['file-social-reel', 'folder-brand-social', '社媒竖版视频.webm', 'video', 9],
  ['file-delivery-final', 'folder-delivery', '成片 v3.webm', 'video', 10],
  ['file-delivery-shot', 'folder-delivery', '交付封面.jpg', 'image', 11],
  ['file-audio-narration', 'folder-audio', '旁白终版.mp3', 'audio', 12],
];

let libraryItems = LIBRARY_FILE_SEEDS.map(([id, folderId, name, type, index]) => {
  const mediaId = `library-media-${id}`;
  return {
    id,
    node_type: 'file',
    media_id: mediaId,
    folder_id: folderId,
    folder_path: '',
    name,
    version: 1,
    created_at: isoFromNow(30 - index),
    source: { mode: 'mock', reference_id: `seed-${index}` },
    media: mediaSummary({ id: mediaId, type, index, name }),
  };
});

const recycleItems = [
  {
    id: 'recycle-history-image',
    root_type: 'generation_history',
    root_entity_id: 'history-history-preview',
    name: '旧版角色概念图.jpg',
    media_type: 'image',
    media: mediaSummary({
      id: 'recycle-media-history-image',
      type: 'image',
      index: 1,
      name: '旧版角色概念图.jpg',
    }),
    original_path: '生成历史 / 图片',
    source_snapshot: { name: '山海异闻录', source_deleted: false },
    deleted_at: isoFromNow(20),
    expires_at: expiresInDays(29),
    state: 'available',
    remaining_days: 29,
  },
  {
    id: 'recycle-history-video',
    root_type: 'generation_history',
    root_entity_id: 'history-history-preview-video',
    name: '旧版片头镜头.webm',
    media_type: 'video',
    media: mediaSummary({
      id: 'recycle-media-history-video',
      type: 'video',
      index: 2,
      name: '旧版片头镜头.webm',
    }),
    original_path: '生成历史 / 视频',
    source_snapshot: { name: '城市脉搏', source_deleted: false },
    deleted_at: isoFromNow(31),
    expires_at: expiresInDays(28),
    state: 'available',
    remaining_days: 28,
  },
  {
    id: 'recycle-history-audio',
    root_type: 'generation_history',
    root_entity_id: 'history-history-preview-audio',
    name: '旁白初版.mp3',
    media_type: 'audio',
    media: mediaSummary({
      id: 'recycle-media-history-audio',
      type: 'audio',
      index: 3,
      name: '旁白初版.mp3',
    }),
    original_path: '生成历史 / 音频',
    source_snapshot: { name: '旅途纪录片', source_deleted: true },
    deleted_at: isoFromNow(50),
    expires_at: expiresInDays(27),
    state: 'available',
    remaining_days: 27,
  },
  {
    id: 'recycle-file-image',
    root_type: 'file',
    root_entity_id: 'deleted-file-image',
    name: '废弃海报方案.jpg',
    media_type: 'image',
    media: mediaSummary({
      id: 'recycle-media-file-image',
      type: 'image',
      index: 4,
      name: '废弃海报方案.jpg',
    }),
    original_path: '我的资产 / 品牌素材',
    source_snapshot: null,
    deleted_at: isoFromNow(12),
    expires_at: expiresInDays(29),
    state: 'available',
    remaining_days: 29,
  },
  {
    id: 'recycle-file-video',
    root_type: 'file',
    root_entity_id: 'deleted-file-video',
    name: '测试视频片段.webm',
    media_type: 'video',
    media: mediaSummary({
      id: 'recycle-media-file-video',
      type: 'video',
      index: 5,
      name: '测试视频片段.webm',
    }),
    original_path: '我的资产 / 项目交付',
    source_snapshot: null,
    deleted_at: isoFromNow(40),
    expires_at: expiresInDays(28),
    state: 'available',
    remaining_days: 28,
  },
  {
    id: 'recycle-file-audio',
    root_type: 'file',
    root_entity_id: 'deleted-file-audio',
    name: '临时配乐.mp3',
    media_type: 'audio',
    media: mediaSummary({
      id: 'recycle-media-file-audio',
      type: 'audio',
      index: 6,
      name: '临时配乐.mp3',
    }),
    original_path: '我的资产 / 音频归档',
    source_snapshot: null,
    deleted_at: isoFromNow(65),
    expires_at: expiresInDays(26),
    state: 'available',
    remaining_days: 26,
  },
  {
    id: 'recycle-folder-brand',
    root_type: 'folder',
    root_entity_id: 'deleted-folder-brand',
    name: '旧品牌素材',
    count: 4,
    images: [
      { url: IMAGE_URLS[5], type: 'image' },
      { url: VIDEO_URLS[3], type: 'video', posterUrl: IMAGE_URLS[2] },
    ],
    original_path: '我的资产',
    source_snapshot: null,
    deleted_at: isoFromNow(80),
    expires_at: expiresInDays(25),
    state: 'available',
    remaining_days: 25,
  },
  {
    id: 'recycle-folder-campaign',
    root_type: 'folder',
    root_entity_id: 'deleted-folder-campaign',
    name: '双十一活动图',
    count: 6,
    images: [
      { url: IMAGE_URLS[3], type: 'image' },
      { url: IMAGE_URLS[0], type: 'image' },
    ],
    original_path: '我的资产 / 项目交付',
    source_snapshot: null,
    deleted_at: isoFromNow(95),
    expires_at: expiresInDays(24),
    state: 'available',
    remaining_days: 24,
  },
];

// 回收站临期提醒验收：分别展示剩余 3、2、1 天的独立日期分组。
for (const [index, days] of [3, 2, 1].entries()) {
  const source = recycleItems[index];
  recycleItems.push({
    ...source,
    id: `recycle-expiring-preview-${days}`,
    name: `临期验收${days}天-${source.name}`,
    deleted_at: isoFromNow((30 - days) * 24),
    expires_at: expiresInDays(days),
    remaining_days: days,
  });
}

const liveGroups = [
  {
    id: 'seedance-real-linxia',
    name: '真人模特 · 林夏',
    description: '开发假数据：真人认证素材组',
    group_type: 'REAL_PERSON',
    created_at: isoFromNow(120),
    updated_at: isoFromNow(4),
  },
  {
    id: 'seedance-real-chenmo',
    name: '真人模特 · 陈默',
    description: '开发假数据：真人认证素材组',
    group_type: 'REAL_PERSON',
    created_at: isoFromNow(96),
    updated_at: isoFromNow(10),
  },
  {
    id: 'seedance-aigc-xingye',
    name: '虚拟角色 · 星野',
    description: '开发假数据：AIGC 虚拟人像',
    group_type: 'AIGC',
    created_at: isoFromNow(80),
    updated_at: isoFromNow(3),
  },
  {
    id: 'seedance-aigc-alan',
    name: '虚拟角色 · 阿蓝',
    description: '开发假数据：AIGC 虚拟人像',
    group_type: 'AIGC',
    created_at: isoFromNow(60),
    updated_at: isoFromNow(8),
  },
];

function liveAsset({ id, groupId, name, type, index, status }) {
  const media = mediaSummary({ id: `seedance-media-${id}`, type, index, name });
  return {
    id,
    group_id: groupId,
    internal_id: `internal-${id}`,
    supplier_asset_id: `supplier-${id}`,
    name,
    asset_type: type,
    status,
    asset_ref_url: `asset://mock/${id}`,
    source_url: media.original_url,
    preview_url: media.preview_url,
    thumbnail_url: media.thumbnail_url,
    poster_url: type === 'video' ? media.thumbnail_url : null,
    content_type: media.content_type,
    duration_ms: media.duration_ms,
    created_at: isoFromNow(index + 2),
    updated_at: isoFromNow(index),
    error_message: status === 'failed' ? '上游审核未通过：素材清晰度不足' : null,
    allowed_actions: status === 'expired' ? ['reauthenticate', 'delete'] : ['delete'],
  };
}

const liveAssetsByGroup = new Map([
  ['seedance-real-linxia', [
    liveAsset({ id: 'seedance-real-linxia-image-1', groupId: 'seedance-real-linxia', name: '林夏 · 正面定妆照.jpg', type: 'image', index: 0, status: 'approved' }),
    liveAsset({ id: 'seedance-real-linxia-video-1', groupId: 'seedance-real-linxia', name: '林夏 · 转身动作.webm', type: 'video', index: 1, status: 'approved' }),
    liveAsset({ id: 'seedance-real-linxia-audio-1', groupId: 'seedance-real-linxia', name: '林夏 · 声线样本.mp3', type: 'audio', index: 2, status: 'approved' }),
    liveAsset({ id: 'seedance-real-linxia-image-2', groupId: 'seedance-real-linxia', name: '林夏 · 侧面照.jpg', type: 'image', index: 3, status: 'pending' }),
    liveAsset({ id: 'seedance-real-linxia-video-2', groupId: 'seedance-real-linxia', name: '林夏 · 旧版动作.webm', type: 'video', index: 4, status: 'expired' }),
  ]],
  ['seedance-real-chenmo', [
    liveAsset({ id: 'seedance-real-chenmo-image-1', groupId: 'seedance-real-chenmo', name: '陈默 · 正面照.jpg', type: 'image', index: 4, status: 'approved' }),
    liveAsset({ id: 'seedance-real-chenmo-video-1', groupId: 'seedance-real-chenmo', name: '陈默 · 表情测试.webm', type: 'video', index: 5, status: 'approved' }),
    liveAsset({ id: 'seedance-real-chenmo-audio-1', groupId: 'seedance-real-chenmo', name: '陈默 · 声线样本.mp3', type: 'audio', index: 6, status: 'approved' }),
    liveAsset({ id: 'seedance-real-chenmo-image-2', groupId: 'seedance-real-chenmo', name: '陈默 · 全身照.jpg', type: 'image', index: 1, status: 'failed' }),
  ]],
  ['seedance-aigc-xingye', [
    liveAsset({ id: 'seedance-aigc-xingye-image-1', groupId: 'seedance-aigc-xingye', name: '星野 · 角色三视图.jpg', type: 'image', index: 2, status: 'approved' }),
    liveAsset({ id: 'seedance-aigc-xingye-video-1', groupId: 'seedance-aigc-xingye', name: '星野 · 动态展示.webm', type: 'video', index: 2, status: 'approved' }),
    liveAsset({ id: 'seedance-aigc-xingye-audio-1', groupId: 'seedance-aigc-xingye', name: '星野 · 角色音色.mp3', type: 'audio', index: 3, status: 'approved' }),
    liveAsset({ id: 'seedance-aigc-xingye-image-2', groupId: 'seedance-aigc-xingye', name: '星野 · 表情设定.jpg', type: 'image', index: 5, status: 'pending' }),
  ]],
  ['seedance-aigc-alan', [
    liveAsset({ id: 'seedance-aigc-alan-image-1', groupId: 'seedance-aigc-alan', name: '阿蓝 · 主视觉.jpg', type: 'image', index: 3, status: 'approved' }),
    liveAsset({ id: 'seedance-aigc-alan-video-1', groupId: 'seedance-aigc-alan', name: '阿蓝 · 转身预览.webm', type: 'video', index: 4, status: 'approved' }),
    liveAsset({ id: 'seedance-aigc-alan-audio-1', groupId: 'seedance-aigc-alan', name: '阿蓝 · 音色样本.mp3', type: 'audio', index: 5, status: 'approved' }),
    liveAsset({ id: 'seedance-aigc-alan-image-2', groupId: 'seedance-aigc-alan', name: '阿蓝 · 旧版认证图.jpg', type: 'image', index: 6, status: 'revoked' }),
  ]],
]);

const operations = new Map();
const uploadSessions = new Map();
const downloadJobs = new Map();
const certificationAttempts = new Map();
const liveAuthSessions = new Map();

function folderById(id) {
  return libraryFolders.find((folder) => folder.id === id) || null;
}

function folderAncestors(folderId) {
  if (!folderId) return [];
  const result = [];
  const visited = new Set();
  let current = folderById(folderId);
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    result.unshift({ id: current.id, name: current.name });
    current = current.parent_id ? folderById(current.parent_id) : null;
  }
  return result;
}

function isFolderWithin(folderId, ancestorId) {
  if (!folderId || !ancestorId) return false;
  const visited = new Set();
  let current = folderById(folderId);
  while (current && !visited.has(current.id)) {
    if (current.id === ancestorId) return true;
    visited.add(current.id);
    current = current.parent_id ? folderById(current.parent_id) : null;
  }
  return false;
}

function folderPath(folderId) {
  const names = folderAncestors(folderId).map((folder) => folder.name);
  return ['我的资产', ...names].join(' / ');
}

function withFolderPaths() {
  libraryItems = libraryItems.map((item) => ({ ...item, folder_path: folderPath(item.folder_id) }));
}

withFolderPaths();

function refreshLiveAssetCounts() {
  return liveGroups.map((group) => ({
    ...group,
    asset_count: liveAssetsByGroup.get(group.id)?.length || 0,
  }));
}

function paginate(items, cursor, limit) {
  const offset = cursor ? Number(String(cursor).replace(MOCK_CURSOR_PREFIX, '')) : 0;
  const safeOffset = Number.isFinite(offset) && offset >= 0 ? offset : 0;
  const safeLimit = Math.max(1, Math.min(Number(limit) || 50, 100));
  const page = items.slice(safeOffset, safeOffset + safeLimit);
  const nextOffset = safeOffset + page.length;
  return {
    items: clone(page),
    next_cursor: nextOffset < items.length ? `${MOCK_CURSOR_PREFIX}${nextOffset}` : null,
  };
}

function createMockOperation(result, state = 'succeeded') {
  const id = nextOperationId();
  operations.set(id, {
    operation_id: id,
    id,
    state,
    status: state,
    result: clone(result),
    error: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
  return { operation_id: id, state, status: state };
}

function removeLibraryNodes(resourceIds) {
  const foldersToDelete = new Set();
  const collectFolder = (folderId) => {
    if (foldersToDelete.has(folderId)) return;
    foldersToDelete.add(folderId);
    libraryFolders.filter((folder) => folder.parent_id === folderId).forEach((folder) => collectFolder(folder.id));
  };
  resourceIds.forEach((id) => {
    if (folderById(id)) collectFolder(id);
  });
  libraryItems = libraryItems.filter((item) => !resourceIds.includes(item.id) && !foldersToDelete.has(item.folder_id));
  for (let index = libraryFolders.length - 1; index >= 0; index -= 1) {
    if (foldersToDelete.has(libraryFolders[index].id)) libraryFolders.splice(index, 1);
  }
}

function queueRecycleEntry({ rootType, entityId, name, originalPath, sourceSnapshot = null, snapshot = null }) {
  recycleItems.unshift({
    id: nextId('recycle'),
    root_type: rootType,
    root_entity_id: entityId,
    name,
    original_path: originalPath,
    source_snapshot: sourceSnapshot,
    entity_snapshot: snapshot,
    deleted_at: new Date().toISOString(),
    expires_at: expiresInDays(30),
    state: 'available',
    remaining_days: 30,
  });
}

function resolveResourceMedia(resource) {
  if (resource.resource_type === 'generation_history') {
    return historyItems.find((item) => item.id === resource.resource_id)?.media || null;
  }
  if (resource.resource_type === 'library_item') {
    return libraryItems.find((item) => item.id === resource.resource_id)?.media || null;
  }
  return null;
}

function createLibraryItemFromMedia({ name, media, folderId, source }) {
  const id = nextId('library-file');
  const item = {
    id,
    node_type: 'file',
    media_id: media?.id || `mock-media-${id}`,
    folder_id: folderId,
    name,
    version: 1,
    created_at: new Date().toISOString(),
    source: source || { mode: 'mock_copy' },
    media: media ? clone(media) : mediaSummary({ id: `mock-media-${id}`, type: 'image', name }),
  };
  libraryItems.unshift(item);
  withFolderPaths();
  return libraryItems.find((candidate) => candidate.id === id);
}

function handleAssetHistory(url, method, body) {
  if (method === 'GET') {
    const type = url.searchParams.get('type');
    const filtered = type ? historyItems.filter((item) => item.media_type === type) : historyItems;
    return paginate(filtered, url.searchParams.get('cursor'), url.searchParams.get('limit'));
  }
  if (method === 'POST' && url.pathname.endsWith('/deletions')) {
    const ids = (body?.items || []).map((item) => item.resource_id);
    const removed = historyItems.filter((item) => ids.includes(item.id));
    removed.forEach((item) => {
      queueRecycleEntry({
        rootType: 'generation_history',
        entityId: item.id,
        name: item.name,
        originalPath: `生成历史 / ${{ image: '图片', video: '视频', audio: '音频' }[item.media_type] || '其他'}`,
        sourceSnapshot: { name: item.source?.project_name_snapshot || item.source?.context_name_snapshot, source_deleted: Boolean(item.source?.source_deleted) },
        snapshot: clone(item),
      });
    });
    for (let index = historyItems.length - 1; index >= 0; index -= 1) {
      if (ids.includes(historyItems[index].id)) historyItems.splice(index, 1);
    }
    return { status: 'success', items: ids.map((id) => ({ resource_id: id, status: 'success' })) };
  }
  return null;
}

function handlePersonalLibrary(url, method, body) {
  const path = url.pathname.replace(/^\/api\/personal-library/, '');
  if (path === '/nodes' && method === 'GET') {
    const folderId = url.searchParams.get('folder_id') || null;
    const items = [...libraryFolders, ...libraryItems]
      .filter((item) => (item.node_type === 'folder' ? item.parent_id : item.folder_id) === folderId)
      .map((item) => {
        if (item.node_type !== 'folder') return item;
        const children = libraryItems.filter((child) => child.folder_id === item.id);
        return {
          ...item,
          child_count: children.length + libraryFolders.filter((child) => child.parent_id === item.id).length,
          images: children.slice(0, 2).map((child) => ({
            type: child.media?.content_type?.split('/')[0] || 'image',
            url: child.media?.preview_url || child.media?.original_url,
            posterUrl: child.media?.thumbnail_url,
            label: child.name,
          })),
        };
      })
      .sort((left, right) => {
        if (left.node_type !== right.node_type) return left.node_type === 'folder' ? -1 : 1;
        return left.name.localeCompare(right.name, 'zh-CN');
      });
    return {
      ...paginate(items, url.searchParams.get('cursor'), url.searchParams.get('limit')),
      breadcrumb: folderAncestors(folderId),
    };
  }

  if (path === '/search' && method === 'GET') {
    const query = String(url.searchParams.get('q') || '').trim().toLocaleLowerCase('zh-CN');
    const items = [...libraryFolders, ...libraryItems]
      .filter((item) => item.name.toLocaleLowerCase('zh-CN').includes(query))
      .map((item) => {
        if (item.node_type !== 'folder') return item;
        const children = libraryItems.filter((child) => child.folder_id === item.id);
        return {
          ...item,
          child_count: children.length + libraryFolders.filter((child) => child.parent_id === item.id).length,
          images: children.slice(0, 2).map((child) => ({
            type: child.media?.content_type?.split('/')[0] || 'image',
            url: child.media?.preview_url || child.media?.original_url,
            posterUrl: child.media?.thumbnail_url,
            label: child.name,
          })),
        };
      });
    return paginate(items, url.searchParams.get('cursor'), url.searchParams.get('limit'));
  }

  const folderMatch = path.match(/^\/folders\/([^/]+)$/);
  if (folderMatch && method === 'GET') {
    const folder = folderById(decodeURIComponent(folderMatch[1]));
    if (!folder) throw mockError('文件夹不存在或已删除', 404, 'RESOURCE_NOT_FOUND');
    return { ...clone(folder), breadcrumb: folderAncestors(folder.id) };
  }

  if (path === '/folders' && method === 'POST') {
    const name = String(body?.name || '').trim();
    if (!name) throw mockError('文件夹名称不能为空', 422);
    const parentId = body?.parent_id || null;
    if (parentId && !folderById(parentId)) throw mockError('目标文件夹不存在', 404);
    if (libraryFolders.some((folder) => folder.parent_id === parentId && folder.name === name)) {
      throw mockError('同一目录下已存在同名文件夹', 409, 'FOLDER_NAME_CONFLICT');
    }
    const folder = {
      id: nextId('folder'),
      node_type: 'folder',
      parent_id: parentId,
      name,
      display_depth: folderAncestors(parentId).length + 1,
      version: 1,
      created_at: new Date().toISOString(),
    };
    libraryFolders.unshift(folder);
    return clone(folder);
  }

  if (folderMatch && method === 'PATCH') {
    const folder = folderById(decodeURIComponent(folderMatch[1]));
    if (!folder) throw mockError('文件夹不存在', 404);
    if (body?.version && Number(body.version) !== folder.version) throw mockError('文件夹已被其他操作更新，请刷新后重试', 412, 'VERSION_CONFLICT');
    folder.name = String(body?.name || folder.name).trim();
    folder.version += 1;
    return clone(folder);
  }

  const itemMatch = path.match(/^\/items\/([^/]+)$/);
  if (itemMatch && method === 'PATCH') {
    const item = libraryItems.find((candidate) => candidate.id === decodeURIComponent(itemMatch[1]));
    if (!item) throw mockError('文件不存在', 404);
    if (body?.version && Number(body.version) !== item.version) throw mockError('文件已被其他操作更新，请刷新后重试', 412, 'VERSION_CONFLICT');
    item.name = String(body?.name || item.name).trim();
    item.version += 1;
    return clone(item);
  }

  if (path === '/saves' && method === 'POST') {
    const targetFolderId = body?.target_folder_id || null;
    const saved = (body?.items || []).map((resource, index) => {
      const sourceItem = resource.resource_type === 'generation_history'
        ? historyItems.find((item) => item.id === resource.resource_id)
        : libraryItems.find((item) => item.id === resource.resource_id);
      const media = sourceItem?.media || mediaSummary({ id: `saved-media-${index}`, type: 'image', index });
      const item = createLibraryItemFromMedia({
        name: sourceItem?.name || `保存素材 ${index + 1}`,
        media,
        folderId: targetFolderId,
        source: { mode: 'mock_save', resource_type: resource.resource_type, resource_id: resource.resource_id },
      });
      return { library_id: item.id, status: 'success', input: resource };
    });
    return { status: 'success', items: saved };
  }

  if ((path === '/moves' || path === '/copies') && method === 'POST') {
    const targetFolderId = body?.target_folder_id || null;
    const resources = body?.items || [];
    if (targetFolderId && !folderById(targetFolderId)) {
      throw mockError('目标文件夹不存在', 404, 'RESOURCE_NOT_FOUND');
    }
    if (path === '/moves') {
      resources.forEach((resource) => {
        if (resource.resource_type !== 'library_folder') return;
        const folder = folderById(resource.resource_id);
        if (!folder) throw mockError('文件夹不存在', 404, 'RESOURCE_NOT_FOUND');
        if (isFolderWithin(targetFolderId, folder.id)) {
          throw mockError('不能将文件夹移动到自身或其子文件夹中', 409, 'INVALID_FOLDER_MOVE');
        }
      });
      resources.forEach((resource) => {
        if (resource.resource_type === 'library_item') {
          const item = libraryItems.find((candidate) => candidate.id === resource.resource_id);
          if (item) {
            item.folder_id = targetFolderId;
            item.version += 1;
          }
        } else if (resource.resource_type === 'library_folder') {
          const folder = folderById(resource.resource_id);
          if (folder) {
            folder.parent_id = targetFolderId;
            folder.version += 1;
            folder.display_depth = folderAncestors(targetFolderId).length + 1;
          }
        }
      });
      withFolderPaths();
    } else {
      resources.forEach((resource) => {
        if (resource.resource_type === 'library_item') {
          const original = libraryItems.find((candidate) => candidate.id === resource.resource_id);
          if (original) {
            createLibraryItemFromMedia({
              name: original.name.replace(/(\.[^.]+)?$/, '（副本）$1'),
              media: original.media,
              folderId: targetFolderId,
              source: { mode: 'mock_copy', resource_id: original.id },
            });
          }
        } else if (resource.resource_type === 'library_folder') {
          const original = folderById(resource.resource_id);
          if (original) {
            const folder = {
              ...original,
              id: nextId('folder'),
              parent_id: targetFolderId,
              name: `${original.name}（副本）`,
              display_depth: folderAncestors(targetFolderId).length + 1,
              version: 1,
              created_at: new Date().toISOString(),
            };
            libraryFolders.unshift(folder);
          }
        }
      });
    }
    return createMockOperation({ status: 'success', items: resources.map((resource) => ({ input: resource, status: 'success' })) });
  }

  if (path === '/deletions' && method === 'POST') {
    const resources = body?.items || [];
    const ids = resources.map((resource) => resource.resource_id);
    resources.forEach((resource) => {
      const folder = resource.resource_type === 'library_folder' ? folderById(resource.resource_id) : null;
      const item = resource.resource_type === 'library_item' ? libraryItems.find((candidate) => candidate.id === resource.resource_id) : null;
      const source = folder || item;
      if (!source) return;
      queueRecycleEntry({
        rootType: folder ? 'folder' : 'file',
        entityId: source.id,
        name: source.name,
        originalPath: folder ? folderPath(folder.parent_id) : source.folder_path,
        snapshot: clone(source),
      });
    });
    removeLibraryNodes(ids);
    withFolderPaths();
    return { status: 'success', items: ids.map((id) => ({ resource_id: id, status: 'success' })) };
  }

  if (path === '/uploads' && method === 'POST') {
    const items = (body?.items || []).map((item) => {
      const uploadId = nextId('upload');
      uploadSessions.set(uploadId, { ...item, uploadId });
      return {
        client_file_id: item.client_file_id,
        upload_id: uploadId,
        upload_url: `/mock/personal-library/uploads/${uploadId}/content`,
        method: 'PUT',
        headers: {},
        expires_at: expiresInDays(1),
      };
    });
    return { items };
  }

  const uploadMatch = path.match(/^\/uploads\/([^/]+)$/);
  if (uploadMatch && method === 'DELETE') {
    uploadSessions.delete(decodeURIComponent(uploadMatch[1]));
    return { upload_id: decodeURIComponent(uploadMatch[1]), state: 'cancelled' };
  }

  return null;
}

function handleRecycleBin(url, method, body) {
  const path = url.pathname.replace(/^\/api\/recycle-bin/, '');
  if (path === '' && method === 'GET') {
    const type = url.searchParams.get('type');
    const filtered = type ? recycleItems.filter((item) => item.root_type === type) : recycleItems;
    return paginate(filtered, url.searchParams.get('cursor'), url.searchParams.get('limit'));
  }
  if (path === '/restores' && method === 'POST') {
    const ids = (body?.items || []).map((item) => item.recycle_id);
    const restored = [];
    for (let index = recycleItems.length - 1; index >= 0; index -= 1) {
      const entry = recycleItems[index];
      if (!ids.includes(entry.id)) continue;
      if (entry.entity_snapshot && entry.root_type === 'generation_history') historyItems.unshift(entry.entity_snapshot);
      if (entry.entity_snapshot && entry.root_type === 'file') {
        libraryItems.unshift({ ...entry.entity_snapshot, folder_id: null, version: entry.entity_snapshot.version + 1 });
      }
      if (entry.entity_snapshot && entry.root_type === 'folder') {
        libraryFolders.unshift({ ...entry.entity_snapshot, parent_id: null, version: entry.entity_snapshot.version + 1 });
      }
      restored.push({
        recycle_id: entry.id,
        status: 'success',
        actual_parent_id: null,
        actual_path: '我的资产',
        actual_name: entry.name,
        renamed: false,
        fallback_to_root: false,
      });
      recycleItems.splice(index, 1);
    }
    withFolderPaths();
    return { status: 'success', items: restored };
  }
  if (path === '/purges' && method === 'POST') {
    const ids = (body?.items || []).map((item) => item.recycle_id);
    for (let index = recycleItems.length - 1; index >= 0; index -= 1) {
      if (ids.includes(recycleItems[index].id)) recycleItems.splice(index, 1);
    }
    return { status: 'success', items: ids.map((id) => ({ recycle_id: id, status: 'success' })) };
  }
  if (path === '/empty' && method === 'POST') {
    const removedCount = recycleItems.length;
    recycleItems.splice(0, recycleItems.length);
    return createMockOperation({ status: 'success', removed_count: removedCount });
  }
  return null;
}

export async function handleAssetManagementDevelopmentMockRequest(path, options = {}) {
  await waitForMock(options.signal);
  const url = new URL(path, 'https://mock.miioo.local');
  const method = String(options.method || 'GET').toUpperCase();
  const body = options.body;
  // 创建 API 实例时传入的是以 / 开头的接口相对路径，例如 /asset-history；
  // 真实请求器会在发网前补 /api。开发 Mock 不经过网络，需要在这里补同样的前缀，
  // 这样页面和 API 调用层无需为假数据增加专用路径逻辑。
  const route = url.pathname === '/api' || url.pathname.startsWith('/api/')
    ? url.pathname
    : '/api' + (url.pathname.startsWith('/') ? url.pathname : '/' + url.pathname);
  url.pathname = route;

  if (route === '/api/asset-history' || route === '/api/asset-history/deletions') {
    const result = handleAssetHistory(url, method, body);
    if (result) return result;
  }
  if (route.startsWith('/api/personal-library')) {
    const result = handlePersonalLibrary(url, method, body);
    if (result) return result;
  }
  if (route.startsWith('/api/recycle-bin')) {
    const result = handleRecycleBin(url, method, body);
    if (result) return result;
  }

  if (route === '/api/canvas-project-imports' && method === 'POST') {
    throw mockError('假数据模式不创建真实画布，请切换真实接口后使用', 400);
  }

  if (route === '/api/media/resolve' && method === 'POST') {
    return {
      items: (body?.items || []).map((item, index) => ({
        input: item,
        media: resolveResourceMedia(item) || mediaSummary({ id: `resolved-media-${index}`, type: 'image', index }),
      })),
    };
  }

  if (route === '/api/downloads/resolve' && method === 'POST') {
    const media = resolveResourceMedia(body?.item);
    return {
      download_url: media?.original_url || media?.preview_url || AUDIO_URL,
      file_name: 'mock-asset-download',
      url_expires_at: expiresInDays(1),
    };
  }

  if (route === '/api/download-jobs' && method === 'POST') {
    const id = nextId('download-job');
    const job = {
      id,
      download_job_id: id,
      type: 'zip',
      state: 'succeeded',
      status: 'succeeded',
      progress: { completed: (body?.items || []).length, total: (body?.items || []).length },
      result: {
        manifest_id: nextId('manifest'),
        file_count: (body?.items || []).length,
        byte_size: 5_640_000,
        archive_name: '资产库开发假数据.zip',
        download_url: "/preview/asset-demo.zip",
        url_expires_at: expiresInDays(1),
        archive_expires_at: expiresInDays(7),
      },
      error: null,
      retryable: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    downloadJobs.set(id, job);
    return clone(job);
  }

  const downloadJobMatch = route.match(/^\/api\/download-jobs\/([^/]+)(?:\/(retry|download-link))?$/);
  if (downloadJobMatch) {
    const job = downloadJobs.get(decodeURIComponent(downloadJobMatch[1]));
    if (!job) throw mockError('下载任务不存在', 404);
    if (!downloadJobMatch[2] && method === 'GET') return clone(job);
    if (downloadJobMatch[2] === 'retry' && method === 'POST') {
      job.state = 'succeeded';
      job.status = 'succeeded';
      job.updated_at = new Date().toISOString();
      return clone(job);
    }
    if (downloadJobMatch[2] === 'download-link' && method === 'POST') {
      return {
        download_url: job.result?.download_url || AUDIO_URL,
        archive_name: job.result?.archive_name || '资产库开发假数据.zip',
        url_expires_at: expiresInDays(1),
      };
    }
  }

  const operationMatch = route.match(/^\/api\/operations\/([^/]+)$/);
  if (operationMatch && method === 'GET') {
    const operation = operations.get(decodeURIComponent(operationMatch[1]));
    if (!operation) throw mockError('操作不存在', 404);
    return clone(operation);
  }

  const certStartMatch = route.match(/^\/api\/certification-assets\/([^/]+)\/reauthentications$/);
  if (certStartMatch && method === 'POST') {
    const assetId = decodeURIComponent(certStartMatch[1]);
    const targetExists = [...liveAssetsByGroup.values()].some((assets) => assets.some((asset) => asset.id === assetId));
    if (!targetExists) throw mockError('认证素材不存在', 404, 'RESOURCE_NOT_FOUND');
    const attemptId = nextId('certification-attempt');
    certificationAttempts.set(attemptId, { assetId, state: 'succeeded' });
    return {
      attempt_id: attemptId,
      flow_type: 'mock',
      next_action: null,
      state: 'succeeded',
      status: 'succeeded',
    };
  }

  const certAttemptMatch = route.match(/^\/api\/reauthentications\/([^/]+)$/);
  if (certAttemptMatch && method === 'GET') {
    const attempt = certificationAttempts.get(decodeURIComponent(certAttemptMatch[1]));
    if (!attempt) throw mockError('认证尝试不存在', 404);
    liveAssetsByGroup.forEach((assets) => {
      const target = assets.find((asset) => asset.id === attempt.assetId);
      if (target) {
        target.status = 'approved';
        target.error_message = null;
        target.updated_at = new Date().toISOString();
      }
    });
    return {
      attempt_id: decodeURIComponent(certAttemptMatch[1]),
      state: 'succeeded',
      status: 'succeeded',
      result: { asset_id: attempt.assetId, status: 'approved' },
    };
  }

  if (route.startsWith('/api/projects/') && route.endsWith('/asset-overview') && method === 'GET') {
    return {
      categories: [
        { category: 'storyboard', name: '分镜素材', items: historyItems.slice(0, 4).map((item) => ({ id: item.id, media_type: item.media_type, name: item.name, media: item.media })) },
        { category: 'audio', name: '音频素材', items: historyItems.filter((item) => item.media_type === 'audio').slice(0, 3).map((item) => ({ id: item.id, media_type: item.media_type, name: item.name, media: item.media })) },
        { category: 'export', name: '成片', items: historyItems.filter((item) => item.media_type === 'video').slice(0, 3).map((item) => ({ id: item.id, media_type: item.media_type, name: item.name, media: item.media })) },
      ],
      next_cursor: null,
    };
  }

  throw mockError(`未模拟的资产接口：${method} ${route}`, 404, 'MOCK_ROUTE_NOT_FOUND');
}

export async function completeAssetManagementDevelopmentMockUpload({ uploadId, file, signal, onProgress }) {
  const session = uploadSessions.get(uploadId);
  if (!session) throw mockError('上传会话不存在或已取消', 404);
  for (const percent of [12, 38, 67, 91, 100]) {
    await waitForMock(signal, 80);
    onProgress?.({ loaded: Math.round(file.size * (percent / 100)), total: file.size, percent });
  }
  uploadSessions.delete(uploadId);
  const contentType = String(file.type || session.declared_content_type || '').toLowerCase();
  const type = contentType.startsWith('video/') ? 'video' : contentType.startsWith('audio/') ? 'audio' : 'image';
  const objectUrl = URL.createObjectURL(file);
  const id = nextId('library-file');
  const media = {
    ...mediaSummary({ id: `mock-media-${id}`, type, index: sequence, name: file.name }),
    content_type: file.type || (type === 'video' ? 'video/webm' : type === 'audio' ? 'audio/mpeg' : 'image/jpeg'),
    size_bytes: file.size,
    thumbnail_url: type === 'image' ? objectUrl : IMAGE_URLS[sequence % IMAGE_URLS.length],
    preview_url: objectUrl,
    original_url: objectUrl,
  };
  const item = {
    id,
    node_type: 'file',
    media_id: media.id,
    folder_id: session.target_folder_id || null,
    name: session.name || file.name,
    version: 1,
    created_at: new Date().toISOString(),
    source: { mode: 'mock_upload' },
    media,
  };
  libraryItems.unshift(item);
  withFolderPaths();
  return clone(libraryItems.find((candidate) => candidate.id === id));
}

export const liveMaterialsDevelopmentMock = {
  async createAuthSession({ source } = {}) {
    await waitForMock();
    const id = nextId('live-auth-session');
    const group = {
      id: nextId('seedance-real'),
      name: '新的真人素材组',
      description: `开发假数据：${source || 'assets'} 扫码录入`,
      group_type: 'REAL_PERSON',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    liveGroups.unshift(group);
    liveAssetsByGroup.set(group.id, []);
    liveAuthSessions.set(id, { state: 'completed', group });
    return {
      session_id: id,
      h5_link: 'about:blank',
      launch_url: 'about:blank',
      callback_url: 'mock://live-materials/callback',
      expires_at: expiresInDays(1),
    };
  },

  async getAuthSessionStatus(sessionId) {
    await waitForMock();
    const session = liveAuthSessions.get(sessionId);
    if (!session) return { status: 'failed', group: null };
    return { status: session.state, group: clone(session.group) };
  },

  async createAigcGroup({ name, description } = {}) {
    await waitForMock();
    const group = {
      id: nextId('seedance-aigc'),
      name: String(name || '新建虚拟人像素材组'),
      description: description || '开发假数据：AIGC 虚拟人像',
      group_type: 'AIGC',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    liveGroups.unshift(group);
    liveAssetsByGroup.set(group.id, []);
    return clone({ ...group, asset_count: 0 });
  },

  async updateGroup(groupId, { name, description } = {}) {
    await waitForMock();
    const group = liveGroups.find((candidate) => candidate.id === groupId);
    if (!group) throw mockError('素材组不存在', 404);
    if (name !== undefined) group.name = String(name).trim() || group.name;
    if (description !== undefined) group.description = description;
    group.updated_at = new Date().toISOString();
    return clone({ ...group, asset_count: liveAssetsByGroup.get(group.id)?.length || 0 });
  },

  async getAsset(assetId) {
    await waitForMock();
    for (const assets of liveAssetsByGroup.values()) {
      const asset = assets.find((candidate) => candidate.id === assetId);
      if (asset) return clone(asset);
    }
    throw mockError('认证素材不存在', 404);
  },

  async deleteAsset(assetId) {
    await waitForMock();
    for (const assets of liveAssetsByGroup.values()) {
      const index = assets.findIndex((candidate) => candidate.id === assetId);
      if (index >= 0) {
        assets.splice(index, 1);
        return null;
      }
    }
    throw mockError('认证素材不存在', 404);
  },

  async deleteGroup(groupId) {
    await waitForMock();
    const index = liveGroups.findIndex((group) => group.id === groupId);
    if (index < 0) throw mockError('素材组不存在', 404);
    liveGroups.splice(index, 1);
    liveAssetsByGroup.delete(groupId);
    return null;
  },

  async listGroups() {
    await waitForMock();
    return clone(refreshLiveAssetCounts());
  },

  async listSubjectBindings() {
    await waitForMock();
    return [];
  },

  async bindSubjectFinalAsset(groupId) {
    await waitForMock();
    const group = liveGroups.find((candidate) => candidate.id === groupId);
    if (!group) throw mockError('素材组不存在', 404);
    const asset = liveAsset({
      id: nextId('seedance-subject'),
      groupId,
      name: `${group.name} · 主体定稿图.jpg`,
      type: 'image',
      index: sequence,
      status: 'pending',
    });
    liveAssetsByGroup.get(groupId)?.unshift(asset);
    return clone(asset);
  },

  async listAssets(groupId) {
    await waitForMock();
    if (!liveAssetsByGroup.has(groupId)) throw mockError('素材组不存在', 404);
    return clone(liveAssetsByGroup.get(groupId));
  },

  async uploadAsset(groupId, file, assetType = 'image', name) {
    await waitForMock();
    if (!liveAssetsByGroup.has(groupId)) throw mockError('素材组不存在', 404);
    const normalizedType = String(assetType || file.type || 'image').toLowerCase().includes('video')
      ? 'video'
      : String(assetType || file.type || '').toLowerCase().includes('audio')
        ? 'audio'
        : 'image';
    const objectUrl = URL.createObjectURL(file);
    const id = nextId('seedance-upload');
    const asset = {
      ...liveAsset({
        id,
        groupId,
        name: name || file.name,
        type: normalizedType,
        index: sequence,
        status: 'approved',
      }),
      source_url: objectUrl,
      preview_url: normalizedType === 'image' ? objectUrl : IMAGE_URLS[sequence % IMAGE_URLS.length],
      thumbnail_url: normalizedType === 'image' ? objectUrl : IMAGE_URLS[sequence % IMAGE_URLS.length],
      poster_url: normalizedType === 'video' ? IMAGE_URLS[sequence % IMAGE_URLS.length] : null,
      content_type: file.type || `${normalizedType}/mock`,
    };
    liveAssetsByGroup.get(groupId).unshift(asset);
    return clone(asset);
  },
};

