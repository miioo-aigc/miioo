import { editParameters } from './CreationMediaEdit.js';
import { mediaReferenceIds } from '../utils/mediaReferenceIds.js';
import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { apiUploadMediaAsset, apiResolveMediaDownload } from './MediaAssets.js';
import { assetManagementApi } from './assetManagement.js';
import { downloadResolvedAsset } from './assetDownload.js';
import { createConversationAdapter } from './CreationConversationAdapter.js';
import { isAudioFile, isImageFile, isVideoFile } from '../components/creation/CreationFileUtils.js';

const root = '/api/v1/creation';
const sessionPath = id => root + '/sessions/' + encodeURIComponent(id);
const turnPath = id => root + '/turns/' + encodeURIComponent(id);
const kinds = { image: 'image.generate', video: 'video.generate', dubbing: 'audio.generate' };
const jobs = { image: '/api/v1/compute/images/', video: '/api/v1/compute/videos/', audio: '/api/v1/audio/jobs/' };

// 只接受本次配音已发布的原件。不可用或不匹配时，详情仍可展示轮次本身的参数。
export async function readDubbingRecord({ taskId, assetId, voiceId, signal }) {
  const generation = getAuthSessionGeneration();
  const job = await requestJson(jobs.audio + encodeURIComponent(taskId), { signal });
  if (job.jobId !== taskId || job.kind !== 'tts' || job.status !== 'ready' || !job.recordId ||
      !Array.isArray(job.assetIds) || !job.assetIds.includes(assetId) || (voiceId && voiceId !== job.voiceRef)) {
    throw new Error('配音任务与当前作品不符');
  }
  assertAuthSessionGeneration(generation);
  const record = await requestJson('/api/v1/audio/records/' + encodeURIComponent(job.recordId), { signal });
  if (record.recordId !== job.recordId || record.kind !== 'tts' || record.jobId !== taskId ||
      record.assetId !== assetId || record.voiceRef !== job.voiceRef) {
    throw new Error('配音记录与当前作品不符');
  }
  const { voiceRef, voiceSnapshot, text, parameters } = record;
  return { voiceRef, voiceSnapshot, text, parameters };
}

function list(path, { cursor, limit, watchTurnIds, signal }) {
  const query = new URLSearchParams();
  if (cursor) query.set('cursor', cursor);
  if (limit) query.set('limit', limit);
  if (watchTurnIds?.length) query.set('watchTurnIds', watchTurnIds.join(','));
  return requestJson(path + (query.size ? '?' + query : ''), { signal });
}

async function asset(file) {
  if (file instanceof Blob) {
    const upload = file.name ? file : new File([file], 'reference.' + file.type.split('/')[1], { type: file.type });
    return (await apiUploadMediaAsset(upload)).assetId;
  }
  if (file?.isLiveMaterial || file?.materialId) throw new Error('当前模式不能将认证素材作为普通资产提交');
  if (!file?.assetId) throw new Error('参考素材缺少资产编号，请重新选择');
  return file.assetId;
}

const frameSlots = {
  first_frame: ['firstFrame'], last_frame: ['lastFrame'], start_end: ['firstFrame', 'lastFrame'],
};

function referenceMediaType(file) {
  const type = file.mediaType || (file.type || file.contentType)?.split('/')[0];
  if (['image', 'video', 'audio'].includes(type)) return type;
  if (isVideoFile(file)) return 'video';
  if (isAudioFile(file)) return 'audio';
  if (isImageFile(file)) return 'image';
  throw new Error('无法识别参考素材类型，请重新选择');
}

function videoSubjects(files, assetIds) {
  const names = new Set();
  return files.map((file, index) => {
    const base = file.name?.trim() || `主体${index + 1}`;
    let name = base;
    for (let n = 2; names.has(name); n++) name = `${base}-${n}`;
    names.add(name);
    return { name, images: [{ assetId: assetIds[index] }] };
  });
}

// 模式切换会保留其他槽位的草稿。只读取当前模式的输入，避免直传无关文件。
async function videoMedia(mode, input) {
  if (mode === 'text_to_video') return {};
  if (frameSlots[mode]) {
    const frames = await Promise.all(frameSlots[mode].map(async key =>
      [key, { assetId: await asset(input[key + 'File']) }]));
    return Object.fromEntries(frames);
  }
  const files = input.files || [];
  if (mode === 'reference_subjects') {
    const assetIds = await Promise.all(files.map(asset));
    return { subjects: videoSubjects(files, assetIds) };
  }
  // 先确认全部槽位的引用类型，再直传本地文件。认证素材仅发送 materialId。
  const slots = files.map(file => {
    if (mode === 'full' && (file.isLiveMaterial || file.materialId)) return { materialId: file.materialId || file.assetId };
    const mediaType = referenceMediaType(file);
    return { mediaType, ...(mode === 'full' && file.turnId && file.role && { role: file.role }) };
  });
  const references = await Promise.all(slots.map(async (slot, i) =>
    slot.materialId ? slot : { assetId: await asset(files[i]), ...slot }));
  if (mode === 'full') {
    for (const file of input.liveMaterialFiles || []) references.push({ materialId: file.materialId || file.assetId });
  }
  return { references };
}

async function videoInput(input) {
  const { modelRef, generationMode } = input;
  const generation = getAuthSessionGeneration();
  const capabilities = await requestJson('/api/v1/generations/videos/capabilities?modelRef=' + encodeURIComponent(modelRef));
  assertAuthSessionGeneration(generation);
  // 全能参考未选素材时，输入卡仍可能给出 full。
  const mode = generationMode === 'full' && !input.files?.length && !input.liveMaterialFiles?.length
    ? 'text_to_video' : generationMode;
  const selected = capabilities.modes?.find(item => item.mode === mode && item.supported);
  if (!capabilities.available || capabilities.modelRef !== modelRef || !capabilities.capabilitiesVersion || !selected) {
    throw new Error('当前视频模型或模式不可用，请重新选择');
  }
  const parameters = { mode, prompt: input.prompt };
  if (input.videoRatio) parameters.ratio = input.videoRatio;
  if (input.videoResolution) parameters.resolution = input.videoResolution;
  if (input.videoDuration) parameters.durationSeconds = Number.parseFloat(input.videoDuration);
  if (selected.parameters?.generateAudio && input.soundEnabled != null) parameters.generateAudio = input.soundEnabled;
  Object.assign(parameters, await videoMedia(mode, input));
  return { modelRef, expectedCapabilitiesVersion: capabilities.capabilitiesVersion, parameters };
}

async function prepareSubmission({ mediaType, input }) {
  const { modelRef, sceneKey, prompt } = input;
  if (!modelRef && !sceneKey) throw new Error('请选择可用的模型');
  if (mediaType === 'video') return videoInput(input);
  if (mediaType === 'dubbing') {
    const { speed, pitch, volume, voiceModify, voiceId } = input;
    const speech = input.segments ? { segments: input.segments } : { text: prompt };
    return { modelRef, voiceRef: voiceId, ...speech, mode: 'standard', parameters: { speed, pitch, volume, voiceModify,
      ...(input.segments ? { format: 'mp3' } : { emotion: input.emotion }) } };
  }
  const parameters = { prompt };
  if (input.ratio) parameters.aspectRatio = input.ratio;
  if (input.resolution) parameters.size = input.resolution;
  if (input.count) parameters.n = Number.parseInt(input.count, 10);
  if (input.files?.length) parameters.imageAssetIds = await Promise.all(input.files.map(asset));
  if (input.geometry) parameters.geometry = input.geometry;
  return sceneKey ? { sceneKey, parameters } : { modelRef, parameters };
}

function resolveReferences({ references, turnId, signal }) {
  return requestJson('/api/v1/assets/resolve', {
    method: 'POST', signal, body: { ...mediaReferenceIds(references), turnId },
  });
}

const getTurn = ({ turnId, signal }) => requestJson(turnPath(turnId), { signal });
async function updateTurn(args, operation) {
  const generation = getAuthSessionGeneration();
  await operation;
  assertAuthSessionGeneration(generation);
  return getTurn(args);
}
function taskAction(args, action) {
  return updateTurn(args, requestJson(jobs[args.mediaType] + encodeURIComponent(args.taskId) + '/' + action,
    { method: 'POST', body: {} }));
}


export const creationConversationTransport = createConversationAdapter({
  listSessions: args => list(root + '/sessions', args),
  listTurns: args => list(sessionPath(args.sessionId) + '/turns', args),
  listActiveTurns: args => list(root + '/turns/active', args),
  getTurn,
  rename: ({ sessionId, title }) => requestJson(sessionPath(sessionId), { method: 'PATCH', body: { title } }),
  delete: ({ sessionId }) => requestJson(sessionPath(sessionId), { method: 'DELETE', body: {} }),
  deleteTurn: ({ turnId }) => requestJson(turnPath(turnId), { method: 'DELETE', body: {} }),
  prepareSubmission,
  prepareEdit: ({ operation, options }) => editParameters(operation, options, apiUploadMediaAsset),
  submit: ({ requestId, sessionId, mediaType, kind, input }) => requestJson(root + '/turns', {
    method: 'POST', body: { requestId, ...(sessionId && { sessionId }), kind: kind === 'media.edit' ? kind : kinds[mediaType], input },
  }),
  findSubmission: ({ requestId }) => requestJson(root + '/turns/by-request/' + encodeURIComponent(requestId)),
  resolveReferences,
  saveToAsset: ({ historyId }) => assetManagementApi.library.save([{ resource_type: 'generation_history', resource_id: historyId }]),
  deleteOutput: args => updateTurn(args, assetManagementApi.history.remove([args.historyId])),
  download: async ({ historyId }) => {
    let file;
    await downloadResolvedAsset(() => apiResolveMediaDownload({ kind: 'generation_history', historyId }),
      { save: blob => { file = blob; } });
    return file;
  },
  recover: args => taskAction(args, 'recover'),
  stopDubbing: args => taskAction(args, 'cancel'),
});
