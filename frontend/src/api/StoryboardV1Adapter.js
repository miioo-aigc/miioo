/** 2.5分镜门面：只转换契约，不改页面布局或交互。 */
import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { runProjectWrite } from './projectWriteJournal.js';
import { apiResolveMediaAssets, apiUploadMediaAsset, apiResolveMediaDownload } from './MediaAssets.js';
import { readStoryboardVersion, readShotCandidates, copyDramaShotWithCandidates } from './DramaStoryboards.js';

const root = id => '/api/v1/drama-shots/' + encodeURIComponent(id);
const episodeRoot = id => '/api/v1/drama-episodes/' + encodeURIComponent(id);
const records = new Map();
const mainImageRole = '分镜主体参考图';
const isMainImage = item => item.mediaType === 'image' && item.role === mainImageRole;
const lanes = new Map();
const key = id => getAuthSessionGeneration() + ':' + id;
const own = (object, name) => Object.hasOwn(object, name);
function remember(shot, projectId) {
  if (!shot?.id || shot.projectId !== projectId || !Number.isSafeInteger(shot.revision)) throw new Error('分镜身份或修订异常');
  const previous = records.get(key(shot.id));
  if (!previous || previous.revision <= shot.revision) records.set(key(shot.id), shot);
  return shot;
}
function serial(id, execute) {
  const generation = getAuthSessionGeneration();
  const scope = key(id);
  const task = (lanes.get(scope) || Promise.resolve()).catch(() => {}).then(() => { assertAuthSessionGeneration(generation); return execute(); });
  lanes.set(scope, task);
  task.finally(() => { if (lanes.get(scope) === task) lanes.delete(scope); }).catch(() => {});
  return task;
}
async function resolve(projectId, ids, materials = []) {
  const generation = getAuthSessionGeneration(); const map = new Map();
  const unique = [...new Set(ids.filter(Boolean))];
  for (let offset = 0; offset < unique.length; offset += 100) {
    const response = await apiResolveMediaAssets({ dramaProjectId: projectId, assetIds: unique.slice(offset, offset + 100) });
    assertAuthSessionGeneration(generation);
    if (!Array.isArray(response?.assets)) throw new Error('分镜媒体授权响应异常');
    for (const asset of response.assets) if (asset.available) map.set(asset.assetId, asset);
  }
  const uniqueMaterials = [...new Set(materials.filter(Boolean))];
  for (let offset = 0; offset < uniqueMaterials.length; offset += 100) {
    const response = await apiResolveMediaAssets({ dramaProjectId: projectId, assetIds: [], materialIds: uniqueMaterials.slice(offset, offset + 100) });
    assertAuthSessionGeneration(generation);
    for (const item of response.materials || []) if (item.available) map.set('material:' + item.materialId, item);
  }
  return map;
}
function refId(item) {
  if (!item) return null;
  const id = item.assetId || item.asset_id;
  if (!id) throw new Error('参考素材缺少资产编号，请重新上传或从资产库选择');
  return id;
}
function reference(item) {
  const type = item.mediaType || item.media_type || item.type || 'image';
  const materialId = item.materialId || item.liveMaterialAssetId || item.material_id
    || ((item.isSeedanceMaterial || item.isLiveMaterial || item.isAigcMaterial || item.isSeedanceCertifiedMaterial) && refId(item));
  return { ...(materialId ? { materialId } : { assetId: refId(item) }), mediaType: type.startsWith('video') ? 'video' : type.startsWith('audio') ? 'audio' : 'image', ...(item.role ? { role: item.role } : {}) };
}
function frameId(form, side) {
  const item = form?.[side === 'firstFrame' ? 'refFirstFrame' : 'refLastFrame'];
  return item ? refId(item) : null;
}
export function storyboardFields(data, previous = {}) {
  const result = {};
  const pairs = { shot_number: 'shotNumber', content: 'description', shot_type: 'framing', camera: 'cameraMotion', camera_angle: 'angle', composition: 'composition', lighting: 'lighting', ambient_sound: 'ambientSound', image_prompt: 'imagePrompt', video_prompt: 'videoPrompt' };
  for (const [old, field] of Object.entries(pairs)) if (own(data, old) && data[old] !== undefined) result[field] = data[old] ?? '';
  for (const field of ['shotGoal','emotionalTone','soundEffects','bgmMood']) if (own(data, field)) result[field] = data[field];
  if (own(data, 'duration') && data.duration !== undefined) {
    const duration = Number.parseFloat(data.duration);
    if (duration !== previous.durationSeconds && (!Number.isInteger(duration) || duration < 4 || duration > 15)) throw new Error('当前后端仅支持4到15秒的整数时长，未自动修改原时长');
    if (duration !== previous.durationSeconds) result.durationSeconds = duration;
  }
  if (own(data, 'dialogues_json')) result.dialogues = (data.dialogues_json || []).map(line => ({
    speaker: line.role || '旁白', text: line.lines ?? line.text ?? '',
    ...(line.subject_id ? { subjectId: line.subject_id } : {}), ...(line.voice_id ? { voiceRef: line.voice_id } : {}),
    ...(line.emotion != null ? { emotion: line.emotion } : {}), ...(line.speed != null ? { speed: line.speed } : {}),
  }));
  const hasSubjects = ['character_ids','prop_ids','scene_id'].some(field => own(data, field));
  if (hasSubjects) result.subjectIds = [...new Set([...(data.character_ids || []), ...(data.prop_ids || []), ...(data.scene_id ? [data.scene_id] : [])])];
  const form = data.gen_params?.creation_form;
  if (form || own(data, 'video_frame_prompt') || own(data, 'reference_images')) {
    const previousForm = previous.creationForm || {};
    const refs = form ? [...(form.image?.refImages || []), ...(form.video?.refImages || []), ...(form.video?.refVideos || []), ...(form.video?.refAudios || [])] : data.reference_images;
    const ordinaryAsset = item => item && !item.uploading && !item.subjectId && !item.subject_id
      && !['char','character','scene','prop','object'].includes(item.type);
    // 正式主体只写 subjectIds。普通主体图按资产保存，空数组表示主动清空。
    const mainImages = Array.isArray(form?.video?.refSubjects)
      ? form.video.refSubjects.filter(ordinaryAsset).map(item => ({ ...reference(item), role: mainImageRole }))
      : form ? (previousForm.references || []).filter(isMainImage) : [];
    const references = refs ? [...mainImages, ...refs.filter(ordinaryAsset).map(reference)] : previousForm.references || [];
    result.creationForm = { ...previousForm,
      videoFramePrompt: data.video_frame_prompt ?? previousForm.videoFramePrompt ?? null,
      firstFrameAssetId: form?.video ? frameId(form.video, 'firstFrame') : previousForm.firstFrameAssetId || null,
      lastFrameAssetId: form?.video ? frameId(form.video, 'lastFrame') : previousForm.lastFrameAssetId || null,
      references: references.filter((item, index, list) => list.findIndex(other => other.assetId === item.assetId && other.materialId === item.materialId && other.mediaType === item.mediaType) === index),
      ...(form?.image && own(form.image, 'prompt') ? { imagePromptOverride: form.image.prompt } : {}),
      ...(form?.video && own(form.video, 'prompt') ? { videoPromptOverride: form.video.prompt } : {}),
    };
    if (own(data, 'video_frame_prompt')) result.creationForm.videoFramePrompt = data.video_frame_prompt;
  }
  return result;
}
async function shotView(projectId, shot, media) {
  remember(shot, projectId);
  const form = shot.creationForm || {};
  if (shot.finalImageCandidateId && shot.finalVideoCandidateId) throw new Error('分镜存在图片视频双定稿，需后端处理冲突');
  const refView = item => {
    const source = media.get(item.materialId ? 'material:' + item.materialId : item.assetId);
    return { ...item, asset_id: item.assetId, url: source?.originalUrl, type: item.mediaType, name: '参考素材',
      ...(item.materialId && { id: item.materialId, assetId: item.materialId, isSeedanceMaterial: true, posterUrl: source?.posterUrl || source?.thumbnailUrl }) };
  };
  const mainImages = (form.references || []).filter(isMainImage).map(refView);
  const refs = (form.references || []).filter(item => !isMainImage(item)).map(refView);
  const frame = id => id ? { assetId: id, asset_id: id, url: media.get(id)?.originalUrl, type: 'image' } : null;
  return { ...shot, _v1: true, episode_id: shot.episodeId, project_id: projectId, shot_number: shot.shotNumber, content: shot.description,
    shot_type: shot.framing, camera: shot.cameraMotion, camera_angle: shot.angle, duration: shot.durationSeconds, ambient_sound: shot.ambientSound,
    image_prompt: shot.imagePrompt, video_prompt: shot.videoPrompt,
    image_url: media.get(shot.finalImageAssetId)?.originalUrl || null, video_url: media.get(shot.finalVideoAssetId)?.originalUrl || null,
    dialogues_json: (shot.dialogues || []).map(line => ({ role: line.speaker, lines: line.text, subject_id: line.subjectId, voice_id: line.voiceRef, emotion: line.emotion, speed: line.speed })),
    subject_references: (shot.subjectIds || []).map(id => ({ subject_id: id })),
    gen_params: { creation_form: {
      image: { prompt: form.imagePromptOverride ?? shot.imagePrompt, refImages: refs.filter(item => !item.materialId && item.mediaType === 'image') },
      video: { prompt: form.videoPromptOverride ?? shot.videoPrompt, frame_prompt: form.videoFramePrompt, refFirstFrame: frame(form.firstFrameAssetId), refLastFrame: frame(form.lastFrameAssetId), refSubjects: mainImages, refImages: refs.filter(item => item.mediaType === 'image'), refVideos: refs.filter(item => item.mediaType === 'video'), refAudios: refs.filter(item => item.mediaType === 'audio'), duration: `${shot.durationSeconds}s` },
    } },
  };
}
async function views(projectId, shots) {
  const refs = shots.flatMap(shot => shot.creationForm?.references || []);
  const media = await resolve(projectId, [
    ...shots.flatMap(shot => [shot.finalImageAssetId, shot.finalVideoAssetId, shot.creationForm?.firstFrameAssetId, shot.creationForm?.lastFrameAssetId]),
    ...refs.filter(item => !item.materialId).map(item => item.assetId),
  ], refs.map(item => item.materialId));
  return Promise.all(shots.map(shot => shotView(projectId, shot, media)));
}
export async function listStoryboardV1(projectId, { episode_id, limit, offset = 0 } = {}) {
  if (!episode_id) {
    const episodes = await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/episodes');
    if (!Array.isArray(episodes?.items)) throw new Error('分集列表响应异常');
    const all = [];
    for (const episode of episodes.items) {
      const current = await readStoryboardVersion(projectId, episode.id);
      current.shots.forEach(shot => remember(shot, projectId)); all.push(...current.shots);
    }
    return views(projectId, all.slice(offset, limit == null ? undefined : offset + limit));
  }
  const current = await readStoryboardVersion(projectId, episode_id);
  current.shots.forEach(shot => remember(shot, projectId));
  return views(projectId, current.shots.slice(offset, limit == null ? undefined : offset + limit));
}
async function currentShot(projectId, shotId) {
  const shot = records.get(key(shotId));
  if (!shot || shot.projectId !== projectId) throw new Error('请先读取当前分集再操作分镜');
  return shot;
}
export async function updateStoryboardV1(projectId, shotId, data) {
  return serial(shotId, async () => {
    const previous = await currentShot(projectId, shotId); const fields = storyboardFields(data, previous);
    delete fields.shotNumber;
    if (!Object.keys(fields).length) throw new Error('当前操作缺少可保存的镜头字段；定稿必须通过候选编号操作');
    const updated = await runProjectWrite('shot-edit:' + shotId, fields, async (record, save) => {
      if (!record.body) { record.body = { ...fields, requestId: record.requestId, baseRevision: previous.revision }; save(); }
      return requestJson(root(shotId), { method: 'PATCH', body: record.body });
    });
    remember(updated, projectId); return (await views(projectId, [updated]))[0];
  });
}
export async function createStoryboardV1(projectId, data) {
  const episodeId = data.episode_id; if (!episodeId) throw new Error('新增分镜必须指定分集');
  return serial('episode:' + episodeId, async () => {
    const created = await runProjectWrite('shot-create:' + episodeId, data, async (record, save) => {
      if (!record.body) {
        const current = await readStoryboardVersion(projectId, episodeId);
        const used = new Set(current.shots.map(item => item.shotNumber));
        let number = 1; while (used.has(number)) number++;
        record.body = { ...storyboardFields(data), shotNumber: number, requestId: record.requestId, ...(current.set ? { baseRevision: current.set.revision } : {}) }; save();
      }
      return requestJson(episodeRoot(episodeId) + '/shots', { method: 'POST', body: record.body });
    });
    remember(created, projectId); return (await views(projectId, [created]))[0];
  });
}
export async function deleteStoryboardV1(projectId, shotId) {
  return serial(shotId, async () => {
    const shot = await currentShot(projectId, shotId);
    const result = await requestJson(root(shotId), { method: 'DELETE', body: { baseRevision: shot.revision } });
    if (result?.id !== shotId || !result.deleted) throw new Error('分镜删除结果尚未确认');
    records.delete(key(shotId)); return result;
  });
}
export async function reorderStoryboardV1(projectId, episodeId, visibleIds) {
  return serial('episode:' + episodeId, () => runProjectWrite('shot-order:' + episodeId, { visibleIds }, async (record, save) => {
    if (!record.body) {
      const current = await readStoryboardVersion(projectId, episodeId);
      if (!current.set || new Set(visibleIds).size !== visibleIds.length || visibleIds.some(id => !current.shots.some(shot => shot.id === id))) throw new Error('排序包含不属于当前分集的镜头');
      let index = 0; const selected = new Set(visibleIds);
      const shotIds = current.shots.map(shot => selected.has(shot.id) ? visibleIds[index++] : shot.id);
      record.body = { requestId: record.requestId, baseRevision: current.set.revision, shotIds }; save();
    }
    const result = await requestJson(episodeRoot(episodeId) + '/storyboard/order', { method: 'PUT', body: record.body });
    if (!result?.set || !Array.isArray(result.shots)) throw new Error('分镜排序结果尚未确认');
    result.shots.forEach(shot => remember(shot, projectId)); return result;
  }));
}
export async function copyStoryboardV1(projectId, episodeId, shotId) {
  const copy = await serial(shotId, () => copyDramaShotWithCandidates(projectId, episodeId, shotId));
  remember(copy, projectId); return (await views(projectId, [copy]))[0];
}
export async function candidatesStoryboardV1(projectId, shotId) {
  const candidates = await readShotCandidates(shotId);
  if (candidates.finalImageCandidateId && candidates.finalVideoCandidateId) throw new Error('分镜存在图片视频双定稿，需后端处理冲突');
  const old = records.get(key(shotId));
  if (old?.projectId === projectId) remember({ ...old, revision: candidates.revision, finalImageCandidateId: candidates.finalImageCandidateId, finalVideoCandidateId: candidates.finalVideoCandidateId }, projectId);
  const media = await resolve(projectId, candidates.items.map(item => item.assetId));
  return candidates.items.map(item => ({ ...item, asset_id: item.assetId, storyboard_id: shotId, media_type: item.mediaType,
    url: media.get(item.assetId)?.originalUrl || null, thumbnail_url: media.get(item.assetId)?.thumbnailUrl, poster_url: media.get(item.assetId)?.posterUrl,
    is_finalized: item.id === candidates.finalImageCandidateId || item.id === candidates.finalVideoCandidateId, prompt: item.displayPrompt }));
}
export async function registerStoryboardV1(projectId, shotId, data) {
  return serial(shotId, async () => {
    const assetId = data.assetId || data.asset_id;
    if (!assetId) throw new Error('候选素材缺少资产编号，不能以图片地址代替');
    const mediaType = data.mediaType || data.media_type;
    const existing = await readShotCandidates(shotId);
    const match = existing.items.find(item => item.assetId === assetId && item.mediaType === mediaType);
    if (!match) await runProjectWrite('shot-candidate:' + shotId, { assetId, mediaType }, async (record, save) => {
      if (!record.body) { record.body = { requestId: record.requestId, baseRevision: existing.revision, assetId, mediaType, source: data.source === 'local-upload' ? 'project_upload' : 'library_selected' }; save(); }
      return requestJson(root(shotId) + '/candidates', { method: 'POST', body: record.body });
    });
    return (await candidatesStoryboardV1(projectId, shotId)).find(item => item.assetId === assetId && item.mediaType === mediaType);
  });
}
export async function finalStoryboardV1(projectId, shotId, candidateId, enabled) {
  return serial(shotId, async () => {
    const current = await readShotCandidates(shotId);
    const candidate = current.items.find(item => item.id === candidateId);
    if (!candidate) throw new Error('定稿候选已不存在，请刷新重试');
    await runProjectWrite('shot-final:' + shotId, { candidateId, enabled }, async (record, save) => {
      if (!record.body) { record.body = { requestId: record.requestId, baseRevision: current.revision, mediaType: candidate.mediaType, ...(enabled ? { candidateId } : {}) }; save(); }
      const result = await requestJson(root(shotId) + '/final', { method: enabled ? 'PUT' : 'DELETE', body: record.body });
      if (result?.shotId !== shotId || result.mediaType !== candidate.mediaType || !Number.isSafeInteger(result.revision) || result.candidateId !== (enabled ? candidateId : null)) throw new Error('定稿结果尚未确认');
    });
    return (await candidatesStoryboardV1(projectId, shotId)).find(item => item.id === candidateId);
  });
}
export async function deleteCandidateStoryboardV1(projectId, shotId, candidateId) {
  return serial(shotId, async () => {
    const current = await readShotCandidates(shotId);
    if (!current.items.some(item => item.id === candidateId)) throw new Error('待删除候选不存在');
    const result = await requestJson(root(shotId) + '/candidates/' + encodeURIComponent(candidateId), { method: 'DELETE', body: { baseRevision: current.revision } });
    if (result?.id !== candidateId || !result.deleted) throw new Error('候选删除结果尚未确认');
    const old = records.get(key(shotId)); if (old) remember({ ...old, revision: result.revision }, projectId); return result;
  });
}
export async function uploadStoryboardV1(projectId, shotId, file, mediaType) {
  return runProjectWrite('shot-upload:' + shotId, { name: file.name, size: file.size, modified: file.lastModified, mediaType }, async (record, save) => {
    if (!record.assetId) { record.assetId = (await apiUploadMediaAsset(file)).assetId; save(); }
    return registerStoryboardV1(projectId, shotId, { asset_id: record.assetId, media_type: mediaType, source: 'local-upload' });
  });
}

export async function downloadCandidateStoryboardV1(projectId, shotId, candidateId, onProgress) {
  const generation = getAuthSessionGeneration();
  const shot = await currentShot(projectId, shotId);
  const current = await readShotCandidates(shotId);
  const candidate = current.items.find(item => item.id === candidateId);
  if (!candidate) throw new Error('下载候选已不存在');
  const ticket = await apiResolveMediaDownload({ kind: 'business_reference', assetId: candidate.assetId,
    context: { type: 'drama_project', id: projectId }, positionId: 'episode/' + shot.episodeId + '/shot-candidate/' + candidateId });
  if (!ticket?.downloadUrl) throw new Error('未获取到原件下载地址');
  assertAuthSessionGeneration(generation);
  const response = await fetch(ticket.downloadUrl, { credentials: 'omit' });
  if (!response.ok) throw new Error('候选原件下载失败');
  const blob = await response.blob(); onProgress?.({ loaded: blob.size, total: blob.size, percent: 100 }); return blob;
}
