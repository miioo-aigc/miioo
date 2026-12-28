import { usesFirstFrameRatio } from '../utils/videoModelCapabilities.js';
import { apiAppendCanvasTextBatch } from './CanvasTextSubmissions.js';
import { apiGetCanvasRun, apiSubmitCanvasExecution, apiResolveCanvasAssetViews, apiCanvasNodeResults, appendImportedCanvasResult } from './canvas.js';
import { apiListModels } from './config.js';
import { requestJson, getAuthSessionGeneration } from './request.js';

const pick = (obj, keys) => Object.fromEntries(keys.filter(k => obj[k] != null).map(k => [k,obj[k]]));
export function executionInput(plan, type, revision, outputVersion) {
  const p = plan.params || {};
  const modelRef = plan.modelRef || plan.model?.modelRef || plan.model?.id || plan.model;
  const base = { requestId: plan.requestId, nodeId: plan.nodeId, baseRevision: revision,
    expectedOutputVersion: outputVersion, operation: type + '.generate', modelRef };
  const prompt = plan.prompt || undefined;
  if (type === 'audio') {
    const voiceRef = p.voiceRef || p.voice?.voiceRef || p.voiceId || p.voice_id;
    if (!voiceRef) throw new Error('请选择音色');
    const speech = p.segments ? { segments: p.segments } : { text: prompt };
    const parameters = pick(p, ['speed','volume','pitch','format']);
    if (p.segments) parameters.format = 'mp3';
    else if (p.emotion) parameters.emotion = p.emotion;
    return { ...base, parameters: { voiceRef, ...speech, parameters } };
  }
  if (type === 'image') {
    const size = p.size?.trim() || p.resolution?.trim();
    const aspectRatio = p.aspectRatio?.trim() || p.aspect_ratio?.trim() || p.ratio?.trim();
    return { ...base, parameters: { prompt, n: plan.requestedCount || 1,
      ...(size && { size }), ...(aspectRatio && { aspectRatio }),
      ...pick(p, ['quality','outputFormat','outputCompression','background','moderation']) } };
  }
  if (type === 'video') {
    const caps = plan.capabilities || p.videoCapabilities || {};
    const expectedCapabilitiesVersion = p.expectedCapabilitiesVersion ?? caps.capabilitiesVersion ?? caps.version;
    if (expectedCapabilitiesVersion == null) throw new Error('视频能力版本缺失，请重新选择模型');
    const mode = plan.generationMode || p.generationMode || p.mode || p.generation_mode;
    return { ...base, expectedCapabilitiesVersion, parameters: { prompt, mode,
      ...(!usesFirstFrameRatio(mode, plan.model, plan.modelName || p.modelName) && { ratio: p.ratio ?? p.aspectRatio ?? p.aspect_ratio }),
      durationSeconds: (p.durationSeconds ?? p.duration ?? p.videoDuration) != null ? Number(p.durationSeconds ?? p.duration ?? p.videoDuration) : undefined,
      generateAudio: p.generateAudio ?? p.generate_audio,
      ...pick(p,['resolution','firstFrame','lastFrame']) } };
  }
  return { ...base, parameters: { prompt } };
}

// 保留界面的模式路由，在提交边界用实际模型查询能力，避免把模型别名当作正式引用。
export async function resolveCanvasRoute(plan, type, signal, check) {
  const models = await apiListModels({ category: type === 'audio' ? 'voice' : 'video', availableOnly: true });
  check();
  const selected = plan.model?.modelRef || plan.model?.id || plan.model;
  const matches = models.filter(item => item.is_enabled !== false && selected &&
    [item.modelRef, item.id, item.model_id].includes(selected));
  const modelRef = matches.length === 1 && matches[0].modelRef;
  if (!modelRef) throw new Error('所选模型不可用或存在同名模型，请重新选择');
  if (type === 'audio') return { ...plan, modelRef };
  const caps = await requestJson('/api/v1/compute/video-capabilities/' + encodeURIComponent(modelRef), { signal });
  check();
  if (caps?.available === false || (caps?.modelRef && caps.modelRef !== modelRef) || caps?.capabilitiesVersion == null) {
    throw new Error('所选视频模型的能力版本未确认，请重新选择模型');
  }
  // 全能参考是界面选项；纯文字输入优先使用当前模型明确开放的文生视频模式。
  const params = plan.params || {};
  const mode = plan.generationMode || params.generationMode || params.mode || params.generation_mode;
  const textOnly = (plan.sources || []).every(source => source.type === 'text') &&
    !params.firstFrame && !params.lastFrame && !params.references?.length;
  const supportsText = Array.isArray(caps.modes)
    ? caps.modes.some(item => item.mode === 'text_to_video' && item.supported === true)
    : plan.capabilities?.supported_generation_modes?.includes('text_to_video');
  const generationMode = mode === 'full' && textOnly && supportsText ? 'text_to_video' : mode;
  return { ...plan, modelRef, modelName: matches[0].name, generationMode, params: { ...params, expectedCapabilitiesVersion: caps.capabilitiesVersion } };
}

function wait(signal) {
  return new Promise((resolve,reject) => {
    signal?.throwIfAborted();
    const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, 1500);
    function abort() { clearTimeout(timer); reject(signal.reason); }
    signal?.addEventListener('abort',abort,{once:true});
  });
}

// 画布保存只写正文。执行服务沿连线读取选中的结果，不能用重复拼接提示词代替。
async function ensureTextInputs(bridge, canvasId, plan, signal, check) {
  const sources = (plan.sources || []).filter(source => source.type === 'text');
  for (const source of sources) {
    const readNode = () => bridge.getNodes().find(node => node.id === source.id && node.type === 'text');
    const node = readNode();
    const text = source.content ?? node?.data.content;
    if (!text?.trim() || node?.data.content !== text) throw new Error('上游文本已变化，请确认后重新生成');
    if (node.data.outputVersion > 0 && node.data.nodeResults?.currentResultId) continue;
    let state = await apiCanvasNodeResults(canvasId, source.id, { signal });
    check();
    if (!state.currentResultId) {
      if (readNode()?.data.content !== text) throw new Error('上游文本已变化，请确认后重新生成');
      const result = await apiAppendCanvasTextBatch(canvasId, source.id, {
        operation_id: crypto.randomUUID(), expected_version: state.outputVersion, results: [{ content: text }],
      }, signal);
      check();
      state = { ...result, batches: [...state.batches, result.batch] };
    }
    const selected = state.batches.flatMap(batch => batch.outputs).find(output => output.resultId === state.currentResultId);
    if (selected?.text !== text || readNode()?.data.content !== text) throw new Error('上游文本版本已变化，请核对后重试');
    bridge.acceptTextResult(source.id, state);
    source.resultId = state.currentResultId;
  }
}

function mediaIdentity(asset) {
  return asset?.liveMaterialAssetId || asset?.asset_id || asset?.assetId || asset?.backendId;
}

// 画布文档不写入结果。仅补齐尚未绑定的素材，不覆盖其他会话已选择的结果。
export async function ensureMediaInputs(bridge, canvasId, plan, signal, check) {
  const inputs = new Map((plan.sources || []).filter(source => ["image", "video", "audio"].includes(source.type)).map(source => [source.id, source]));
  for (const [id, source] of inputs) {
    const read = () => bridge.getNodes().find(node => node.id === id);
    const node = read();
    if (node?.type !== source.type) throw new Error("上游素材已变化，请确认后重新生成");
    const asset = node.data.asset;
    const key = asset?.liveMaterialAssetId ? "materialId" : "assetId";
    const value = mediaIdentity(asset);
    const verify = () => {
      check();
      const latest = read()?.data.asset;
      if (!value || mediaIdentity(latest) !== value ||
          (source?.asset && mediaIdentity(source.asset) !== value)) throw new Error("上游素材已变化，请确认后重新生成");
    };
    verify();
    let state = await apiCanvasNodeResults(canvasId, id, { signal });
    verify();
    if (!state.currentResultId) {
      await appendImportedCanvasResult(canvasId, id, { [key]: value }, state.outputVersion, signal);
      verify();
      state = await apiCanvasNodeResults(canvasId, id, { signal });
      verify();
    }
    const selected = state.batches.flatMap(batch => batch.outputs).find(item => item.resultId === state.currentResultId);
    if (!state.currentResultId || selected?.[key] !== value) throw new Error("上游素材结果不一致，请刷新画布后重试");
    if (inputs.size === 1) return state;
  }
}

export async function generateCanvasMedia(bridge, canvasId, plan, type, options) {
  const { signal, onTaskCreated } = options;
  const session = getAuthSessionGeneration();
  const check = () => {
    signal?.throwIfAborted();
    if (!bridge?.ready || bridge.canvasId !== canvasId || session !== getAuthSessionGeneration() || !bridge.current()
      || !bridge.getNodes().some(n => n.id === plan.nodeId && (n.data.generationRequestId === plan.requestId
        || (plan.media === n.type && plan.group && plan.taskIds?.length)))) {
      throw new Error('画布或节点已变化，请重新确认');
    }
  };
  // 同一画布的保存和受理共享版本；收到执行编号后立即放行下一节点。
  const submit = async () => {
    check();
    if (!await bridge.persist(false, { nodeId: plan.nodeId, requestId: plan.requestId })) throw new Error('画布尚未保存');
    check();
    const revision = bridge.revision();
    const state = await apiCanvasNodeResults(canvasId,plan.nodeId,{signal});
    check();
    const localVersion = bridge.getNodes().find(n => n.id === plan.nodeId)?.data.outputVersion;
    if (Number.isInteger(localVersion) && localVersion !== state.outputVersion && !plan.concurrent) throw new Error('节点结果已更新，请刷新后重试');
    await ensureTextInputs(bridge, canvasId, plan, signal, check);
    check();
    await ensureMediaInputs(bridge, canvasId, plan, signal, check);
    check();
    let requestPlan = plan.usesTextAsPrompt ? { ...plan, prompt: undefined } : plan;
    if (type === 'video' || type === 'audio') {
      requestPlan = await resolveCanvasRoute(requestPlan, type, signal, check);
      check();
    }
    const input = executionInput(requestPlan,type,revision,state.outputVersion);
    const accepted = await apiSubmitCanvasExecution(canvasId,input,{signal});
    check();
    return { accepted, state };
  };
  const { accepted, state } = await (bridge.enqueueSubmission ? bridge.enqueueSubmission(submit) : submit());
  check();
  let run = accepted;
  if (!run.executionId || !['queued','running','pending','processing','succeeded'].includes(run.status)) {
    throw Object.assign(new Error(run.errorCode || '创作请求未受理'), { errorMessage: run.errorMessage });
  }
  onTaskCreated?.({taskIds:[run.executionId],taskId:run.executionId});
  for (let i=0; ['queued','running','pending','processing'].includes(run.status); i++) {
    if (i >= 1200) throw new Error('生成仍在进行，请稍后查看任务');
    await wait(signal);
    check();
    run = await apiGetCanvasRun(canvasId,run.executionId,{signal,nodeId:plan.nodeId});
    check();
  }
  if (run.status !== 'succeeded') throw Object.assign(new Error(run.errorCode || '任务尚未成功，请核对任务状态'), {
    errorMessage: run.errorMessage,
  });
  const outputs = run.outputs.filter(o => o.assetId && o.resultId);
  if (!outputs.length) throw new Error('任务未返回可用媒体');
  const identities = new Map();
  const seenResults = new Set();
  for (const output of outputs) {
    if (!Number.isSafeInteger(output.index) || output.index < 0 || output.index >= (plan.requestedCount || 1)
      || identities.has(output.index) || seenResults.has(output.resultId)) throw new Error('画布生成结果编号或顺序不匹配');
    identities.set(output.index, output.resultId);
    seenResults.add(output.resultId);
  }
  const {items} = await apiResolveCanvasAssetViews(canvasId,outputs.map(o=>o.assetId),{signal});
  check();
  const urls = [], assetIds = [], originals = [];
  for (const output of outputs) {
    const media = items.find(item=>item.asset_id===output.assetId);
    if (media?.availability !== 'ready') continue;
    const index = output.index;
    urls[index] = media.preview_url || media.original_url;
    assetIds[index] = output.assetId;
    originals[index] = media.original_url;
  }
  if (!urls.some(Boolean)) throw new Error('生成已完成，预览暂不可用');
  let committed = await apiCanvasNodeResults(canvasId,plan.nodeId,{signal});
  check();
  const saved = new Map(committed.batches.flatMap(batch => batch.outputs).map(o => [o.resultId,o.assetId]));
  if (!Number.isInteger(committed.outputVersion) || committed.outputVersion <= state.outputVersion
    || outputs.some(o => saved.get(o.resultId) !== o.assetId)) throw new Error('节点生成结果尚未确认，请刷新后核对');
  const current = outputs.find(output => output.resultId === committed.currentResultId);
  const group = plan.group;
  if (!current && !(group?.order.length > 1)) throw new Error('节点已选择其他结果，已保留服务端选择，请刷新查看');
  const selected = current || outputs.find(output => urls[output.index]);
  if (!urls[selected.index]) throw new Error('已选生成结果暂时无法预览，请刷新后核对');
  if (group) {
    const index = group.order.indexOf(plan.requestId);
    for (const output of outputs) group.outputs.add(output.resultId);
    if (group.latest == null || index > group.latest) {
      group.latest = index;
      group.preferred = selected.resultId;
    }
    // 仅纠正本组任务乱序完成造成的选择变化，保留其他操作的结果。
    const local = bridge.getNodes().find(n => n.id === plan.nodeId)?.data;
    if (group.order.length > 1 && group.outputs.has(committed.currentResultId)
      && committed.currentResultId !== group.preferred && saved.has(group.preferred)
      && (local?.generating || local?.nodeResults?.currentResultId === group.preferred)) {
      committed = await apiCanvasNodeResults(canvasId, plan.nodeId, { signal, resultId: group.preferred,
        requestId: crypto.randomUUID(), expectedOutputVersion: committed.outputVersion });
      check();
    }
  }
  plan.selectedOutputId = selected.resultId;
  plan.outputVersion = committed.outputVersion;
  plan.outputIds = identities;
  return { [type+'s']: urls, [type+'AssetIds']: assetIds, imageOriginalUrls: originals };
}
