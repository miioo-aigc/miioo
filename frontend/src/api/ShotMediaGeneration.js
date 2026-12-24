/** 第12批镜头媒体任务：稳定请求、项目任务读取、后端候选只读回。 */
import { certificationMessage, needsVideoCertification } from '../utils/videoCertification.js';
import { usesFirstFrameRatio } from '../utils/videoModelCapabilities.js';
import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { runProjectWrite, readProjectWrite } from './projectWriteJournal.js';
import { apiListModels } from './config.js';
import { readStoryboardVersion, readShotCandidates } from './DramaStoryboards.js';
import { apiResolveMediaAssets } from './MediaAssets.js';
const scope = (projectId, shotId, type) => 'shot-media:' + projectId + ':' + shotId + ':' + type;
const enc = encodeURIComponent;
const invalid = message => Object.assign(new Error(message), { status: 422 });
function validateTask(task, projectId, taskId, type) {
  if (!task?.id || task.projectId !== projectId || (taskId && task.id !== taskId)
    || task.action !== 'shot_' + type || !['pending','running','succeeded','failed','conflicted','unknown'].includes(task.state)) {
    throw new Error('分镜媒体任务身份或状态异常，已保留原请求');
  }
  return task;
}
export async function submitShotMediaGeneration(projectId, episodeId, shotId, type, input = {}, onAccepted) {
  if (!['image','video','audio'].includes(type) || !projectId || !episodeId || !shotId) throw invalid('分镜生成身份不完整');
  const generation = getAuthSessionGeneration();
  return runProjectWrite(scope(projectId, shotId, type) + (input.submissionKey ? ":" + input.submissionKey : ""), input, async (record, save) => {
    if (!record.body) {
      const models = await apiListModels({ category: type === 'audio' ? 'voice' : type, availableOnly: true, fresh: true });
      assertAuthSessionGeneration(generation);
      const matches = models.filter(item => input.model ? [item.modelRef,item.id,item.model_id].includes(input.model) : item.is_default);
      if (matches.length !== 1 || !(matches[0].modelRef || matches[0].id)) throw invalid('所选模型不可用或身份不明确');
      const modelRef = matches[0].modelRef || matches[0].id;
      const snapshot = await readStoryboardVersion(projectId, episodeId);
      const shot = snapshot.shots.find(item => item.id === shotId);
      if (!shot || shot.projectId !== projectId || shot.setId !== snapshot.set?.id) throw invalid('镜头不属于当前分集版本');
      const parameters = {};
      if (type === 'image') {
        if (input.resolution) parameters.size = input.resolution;
        if (input.ratio || input.aspect_ratio) parameters.aspect_ratio = input.ratio || input.aspect_ratio;
      } else if (type === 'audio') {
        for (const key of ['speed','volume','pitch','format']) if (input[key] != null) parameters[key] = input[key];
      } else {
        const capability = await requestJson('/api/v1/generations/videos/capabilities?modelRef=' + enc(modelRef));
        if (!capability.available || capability.modelRef !== modelRef || !capability.capabilitiesVersion) throw invalid('视频能力暂不可用');
        const allowed = new Set((capability.modes || []).filter(item => item.supported).map(item => item.mode));
        const form = shot.creationForm || {};
        const hasVideo = form.references?.some(item => item.mediaType === 'video');
        const hasImage = Boolean(shot.subjectIds?.length || form.references?.some(item => item.mediaType === 'image'));
        const mode = input.generate_mode || input.mode || (allowed.has('full') ? 'full'
          : hasVideo ? 'video_ref' : hasImage ? 'reference_subjects' : 'text_to_video');
        if (!['text_to_video','first_frame','last_frame','start_end','reference_subjects','full'].includes(mode)
          || !capability.modes?.some(item => item.mode === mode && item.supported)) throw invalid('当前模型不支持所选视频模式');
        parameters.mode = mode;
        if (input.ratio && !usesFirstFrameRatio(mode, matches[0].model_id, matches[0].name)) parameters.ratio = input.ratio;
        if (input.resolution) parameters.resolution = input.resolution;
        if (input.duration != null) {
          const duration = Number.parseFloat(input.duration);
          if (!Number.isInteger(duration) || duration < 4 || duration > 15) throw invalid('视频时长须为4至15秒整数');
          parameters.durationSeconds = duration;
        }
        if (input.sound_effect != null) parameters.generateAudio = Boolean(input.sound_effect);
        record.expectedCapabilitiesVersion = capability.capabilitiesVersion;
      }
      record.body = { requestId: record.requestId, baseRevision: shot.revision, modelRef, parameters,
        ...(record.expectedCapabilitiesVersion ? { expectedCapabilitiesVersion: record.expectedCapabilitiesVersion } : {}),
        ...(type !== 'audio' && input.prompt != null ? { promptOverride: input.prompt } : {}) };
      save();
    }
    const raw = record.taskId
      ? await requestJson('/api/v1/drama-projects/' + enc(projectId) + '/tasks/' + enc(record.taskId))
      : await requestJson('/api/v1/drama-shots/' + enc(shotId) + '/' + type + '-generations', { method: 'POST', body: record.body });
    assertAuthSessionGeneration(generation);
    validateTask(raw, projectId, record.taskId, type);
    record.taskId = raw.id; save();
    onAccepted?.(raw);
    return { ...raw, task_id: raw.id, status: raw.state === 'succeeded' ? 'completed' : raw.state };
  });
}
export async function readShotMediaGeneration(projectId, taskId, shotId, type) {
  const generation = getAuthSessionGeneration();
  const task = validateTask(await requestJson('/api/v1/drama-projects/' + enc(projectId) + '/tasks/' + enc(taskId)), projectId, taskId, type);
  assertAuthSessionGeneration(generation);
  const target = (Array.isArray(task.output) ? task.output : []).find(item => item.shotId === shotId);
  if (task.state === 'succeeded' && (!target || (!target.candidateIds?.length && type !== 'audio'))) throw new Error('任务结果缺少当前镜头，保留原任务');
  const results = [];
  if (target?.candidateIds?.length) {
    const current = await readShotCandidates(shotId);
    assertAuthSessionGeneration(generation);
    for (const id of target.candidateIds) {
      const item = current.items.find(candidate => candidate.id === id && candidate.taskId === taskId && candidate.mediaType === type);
      if (!item) throw new Error('生成候选尚未完整读回，保留原任务');
      results.push({ ...item });
    }
  }
  if (results.length) {
    const resolved = await apiResolveMediaAssets({ dramaProjectId: projectId, assetIds: results.map(item => item.assetId) });
    assertAuthSessionGeneration(generation);
    for (const item of results) {
      const asset = resolved.assets?.find(asset => asset.assetId === item.assetId && asset.available);
      if (!asset?.originalUrl) throw new Error('生成原件暂不可读，保留原任务');
      Object.assign(item, { url: asset.originalUrl, media_type: item.mediaType, asset_id: item.assetId });
    }
  }
  return { ...task, _v1: true, task_id: task.id, results,
    status: task.state === 'succeeded' ? 'completed' : ['failed','conflicted'].includes(task.state) ? 'failed' : task.state,
    error: type === 'video' && (needsVideoCertification(target) || needsVideoCertification(task))
      ? certificationMessage : task.errorCode || target?.errorCode || null };
}
export async function recoverShotMediaSubmission(projectId, episodeId, shotId, type, onAccepted, submissionKey) {
  const record = readProjectWrite(scope(projectId, shotId, type) + (submissionKey ? ":" + submissionKey : ""));
  if (!record?.body || !record.fingerprint) return null;
  return submitShotMediaGeneration(projectId, episodeId, shotId, type, JSON.parse(record.fingerprint), onAccepted);
}
