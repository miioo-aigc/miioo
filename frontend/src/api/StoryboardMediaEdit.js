/** 第13批：候选编辑与选帧只走镜头领域接口；原候选及定稿保持不变。 */
import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { runProjectWrite, readProjectWrite } from './projectWriteJournal.js';
import { readShotCandidates } from './DramaStoryboards.js';
import { readSubjectCandidateRecords } from './DramaSubjects.js';
import { apiUploadMediaAsset, apiResolveMediaAssets } from './MediaAssets.js';
import { apiListModels } from './config.js';
const enc = encodeURIComponent;
const root = id => '/api/v1/drama-shots/' + enc(id);
const pause = signal => new Promise((resolve, reject) => {
  const abort = () => { clearTimeout(timer); reject(new DOMException('已停止等待', 'AbortError')); };
  const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, 2000);
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
});

export async function storyboardEditBody(options, upload) {
  const mode = options.mode;
  if (mode === 'crop' || mode === 'flip') {
    if (!options.file) throw new Error('缺少编辑结果文件');
    return { mode: 'uploaded', assetId: await upload(options.file) };
  }
  if (mode === 'frame_extract') {
    if (!Number.isFinite(options.timestamp) || options.timestamp < 0) throw new Error('选帧时间无效');
    return { target: { timestampSeconds: options.timestamp } };
  }
  if (mode === 'trim') {
    if (![options.start_time, options.end_time].every(Number.isFinite) || options.start_time < 0 || options.end_time <= options.start_time) throw new Error('剪辑范围无效');
    return { mode: 'trim', startSeconds: options.start_time, endSeconds: options.end_time };
  }
  if (mode === 'inpaint' || mode === 'erase') {
    if (mode === 'inpaint' && !options.prompt?.trim()) throw new Error('请输入重绘提示词');
    let mask = options.mask;
    if (typeof mask === 'string' && mask.startsWith('data:image/png;base64,')) {
      mask = new Blob([Uint8Array.from(atob(mask.split(',')[1]), char => char.charCodeAt(0))], { type: 'image/png' });
    }
    if (!(mask instanceof Blob) || mask.type !== 'image/png' || !mask.size) throw new Error('缺少PNG蒙版');
    const maskAssetId = await upload(new File([mask], 'mask.png', { type: 'image/png' }));
    if (!maskAssetId) throw new Error('蒙版上传失败，请重试');
    const parameters = { maskAssetId };
    if (mode === 'erase') return { mode: 'model', operation: 'erase', parameters };
    return { mode: 'model', instruction: options.prompt.trim(), parameters };
  }
  if (mode === 'upscale' && options.target_resolution) {
    if (!['2K','3K','4K'].includes(options.target_resolution)) throw new Error('图片超清画质无效');
    return { mode: 'model', operation: 'smart_upscale', instruction: '提升图片清晰度，保留原有内容', parameters: { size: options.target_resolution } };
  }
  if (mode === 'outpaint') {
    const geometry = options.geometry;
    if (!geometry || !['left','top','right','bottom'].every(key => Number.isSafeInteger(geometry[key]) && geometry[key] >= 0) || !Object.values(geometry).some(value => value > 0)) throw new Error('扩图缺少有效原图像素边界');
    return { mode: 'model', operation: 'outpaint', instruction: options.prompt?.trim() ?? '', parameters: { geometry } };
  }
  if (mode === 'subtitle_remove' || mode === 'upscale') {
    return { mode, ...(mode === 'upscale' ? { resolution: String(options.resolution || '').toLowerCase() } : options.region ? { region: options.region } : {}) };
  }
  throw new Error('当前分镜编辑模式未对接');
}

async function videoRoute(options) {
  const models = await apiListModels({ category: 'video', availableOnly: true, fresh: true });
  const wanted = options.resolution === '4K' ? /seedance/i : /happyhorse/i;
  const mode = options.resolution === '4K' ? 'video_ref' : 'video_edit';
  const resolution = options.resolution === '4K' ? '4k' : '1080p';
  const matches = models.filter(item => wanted.test(item.modelId || item.model_id || item.name || '')
    && item.video?.modes?.some(entry => entry.mode === mode && entry.supported
      && entry.parameters?.resolutions?.some(value => value.toLowerCase() === resolution)));
  const preferred = matches.find(item => item.is_default) || (matches.length === 1 ? matches[0] : null);
  if (!preferred?.modelRef) throw new Error('所需视频编辑模型未配置或存在多个路由，请先在API配置中确认默认模型');
  const caps = await requestJson('/api/v1/generations/videos/capabilities?modelRef=' + enc(preferred.modelRef));
  if (!caps.available || caps.modelRef !== preferred.modelRef || !caps.capabilitiesVersion
    || !caps.modes?.some(entry => entry.mode === mode && entry.supported)) throw new Error('视频编辑模型能力不可用');
  return { modelRef: preferred.modelRef, expectedCapabilitiesVersion: caps.capabilitiesVersion };
}

export async function runStoryboardMediaEdit({ projectId, shotId, candidate }, options, { signal, onAccepted } = {}) {
  return runCandidateEdit({ projectId, itemId: shotId, candidate }, options, { signal, onAccepted });
}

export async function runSubjectInpaint({ projectId, subjectId, candidate }, { mask, prompt }) {
  if (!projectId || !subjectId || !candidate?.id) throw new Error('缺少主体候选图身份，请重新打开详情');
  return runCandidateEdit({ projectId, itemId: subjectId, candidate, subject: true }, { mode: 'inpaint', mask, prompt }, {});
}

export async function runSubjectErase({ projectId, subjectId, candidate }, mask, onAccepted) {
  if (!projectId || !subjectId || !candidate?.id) throw new Error('缺少主体候选图身份，请重新打开详情');
  return runCandidateEdit({ projectId, itemId: subjectId, candidate, subject: true }, { mode: 'erase', mask }, { onAccepted });
}

async function runCandidateEdit({ projectId, itemId, candidate, subject = false }, options, { signal, onAccepted }) {
  const readCandidates = subject ? readSubjectCandidateRecords : readShotCandidates;
  const endpoint = subject ? '/api/v1/drama-subjects/' + enc(itemId) : root(itemId);
  const generation = getAuthSessionGeneration();
  const check = () => { signal?.throwIfAborted(); assertAuthSessionGeneration(generation); };
  const prefix = subject ? (options.mode === 'inpaint' ? 'subject-inpaint:' : 'subject-erase:') : 'shot-edit:';
  const scope = prefix + projectId + ':' + itemId + ':' + candidate.id + ':' + options.mode;
  const previous = options.resume ? readProjectWrite(scope) : null;
  if (options.resume && !previous?.accepted) return null;
  const fingerprint = previous ? JSON.parse(previous.fingerprint) : { candidateId: candidate.id, mode: options.mode, timestamp: options.timestamp,
    start: options.start_time, end: options.end_time, prompt: options.prompt, mask: options.mask,
    resolution: options.target_resolution || options.resolution, geometry: options.geometry, region: options.region,
    file: options.file ? { name: options.file.name, size: options.file.size, lastModified: options.file.lastModified } : null };
  return runProjectWrite(scope, fingerprint, async (record, save) => {
    check();
    if (!record.body) {
      const current = await readCandidates(itemId);
      const source = current.items.find(item => item.id === candidate.id && (subject && !candidate.assetId || item.assetId === (candidate.assetId || candidate.asset_id)));
      if (!source) throw Object.assign(new Error('源候选已不存在，请重新打开详情'), { status: 404 });
      const upload = async file => {
        if (!record.uploadedAssetId) { const asset = await apiUploadMediaAsset(file, { signal }); check(); record.uploadedAssetId = asset.assetId; save(); }
        return record.uploadedAssetId;
      };
      const fields = await storyboardEditBody(options, upload);
      const route = source.mediaType === 'video' && ['upscale','subtitle_remove'].includes(options.mode) ? await videoRoute(options) : {};
      check();
      // 上传/能力读取期间修订可能变化，再读一次当前候选修订。
      const latest = await readCandidates(itemId);
      check();
      if (subject && !latest.items.some(item => item.id === source.id && item.assetId === source.assetId)) throw new Error('主体候选图已变化，请重新打开详情');
      record.body = { requestId: record.requestId, baseRevision: latest.revision, candidateId: candidate.id, ...fields, ...route };
      save();
    }
    const frame = options.mode === 'frame_extract';
    const recovering = Boolean(record.accepted);
    if (!record.accepted) {
      if (options.mode === 'erase') {
        const { requestId, baseRevision, candidateId, parameters } = record.body;
        if (!parameters?.maskAssetId) throw new Error('缺少蒙版编号，请重新涂抹');
        record.body = { requestId, baseRevision, candidateId, mode: 'model', operation: 'erase', parameters: { maskAssetId: parameters.maskAssetId } };
      }
      record.accepted = await requestJson(endpoint + (frame ? '/frames' : '/candidate-edits'), { method: 'POST', body: record.body, signal });
      check(); record.operation = record.accepted.jobId || record.accepted.id; save();
    }
    if (!recovering && !['failed', 'conflicted'].includes(record.accepted.state)) onAccepted?.(record.accepted);
    let view = record.accepted;
    if (frame && !view.jobId) throw new Error('选帧受理缺少任务编号，保留原请求');
    if (!frame && view.state && (!view.id || view.projectId !== projectId || view.itemId !== itemId)) throw new Error('编辑受理归属异常，保留原请求');
    if (recovering && view.state) view = await requestJson(frame ? endpoint + '/frames/' + enc(record.accepted.jobId)
      : '/api/v1/drama-projects/' + enc(projectId) + '/tasks/' + enc(record.accepted.id), { signal });
    if (view.state && !['pending','running','succeeded','failed','conflicted','unknown'].includes(view.state)) throw new Error('编辑任务状态异常，保留原请求');
    const started = Date.now();
    while (view.state && !['succeeded','failed','conflicted','unknown'].includes(view.state)) {
      check();
      if (Date.now() - started > 1800000) throw new Error('等待编辑结果超时，原任务已保留，请继续读取');
      await pause(signal); check();
      view = await requestJson(frame ? endpoint + '/frames/' + enc(record.accepted.jobId)
        : '/api/v1/drama-projects/' + enc(projectId) + '/tasks/' + enc(record.accepted.id), { signal });
      if (!frame && (view.id !== record.accepted.id || view.projectId !== projectId || view.itemId !== itemId)) throw new Error('编辑任务归属异常，保留原请求');
    }
    check();
    if (view.state === 'unknown') throw new Error('编辑结果尚未确认，已保留原任务，请继续查询');
    if (['failed','conflicted'].includes(view.state)) throw Object.assign(new Error(view.errorMessage?.trim() || '编辑未完成，请刷新后重试'), { status: 409, operationTerminal: true });
    const current = await readCandidates(itemId);
    if (frame && view.jobId !== record.accepted.jobId) throw new Error('选帧任务身份异常，保留原请求');
    if (!frame && view.state && (view.id !== record.accepted.id || view.projectId !== projectId || view.itemId !== itemId)) throw new Error('编辑任务归属异常，保留原请求');
    const ids = frame ? [view.candidateId] : view.output?.candidateId ? [view.output.candidateId]
      : subject && Array.isArray(view.output?.candidateIds) ? view.output.candidateIds
      : Array.isArray(view.output) ? view.output.filter(item => (subject ? item.subjectId : item.shotId) === itemId).flatMap(item => item.candidateIds || []) : [view.id];
    const result = current.items.find(item => ids.includes(item.id));
    if (!result) throw new Error('编辑候选尚未确认，保留原任务');
    const resolved = await apiResolveMediaAssets({ dramaProjectId: projectId, assetIds: [result.assetId] }, { signal });
    check();
    const asset = resolved.assets?.find(item => item.assetId === result.assetId && item.available);
    if (!asset?.originalUrl) throw new Error('编辑结果暂不可预览，保留原任务');
    return { ...result, asset_id: result.assetId, media_type: result.mediaType, url: asset.originalUrl,
      original_url: asset.originalUrl, originalUrl: asset.originalUrl, imageUrl: asset.originalUrl,
      video_url: result.mediaType === 'video' ? asset.originalUrl : undefined,
      thumbnail_url: asset.thumbnailUrl, poster_url: asset.posterUrl, candidateId: result.id, ...(subject ? { subjectId: itemId, mediaType: 'image' } : { storyboard_id: itemId }) };
  });
}
