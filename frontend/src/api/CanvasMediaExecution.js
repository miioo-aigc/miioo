import { apiGetCanvasRun, apiSubmitCanvasExecution, apiResolveCanvasAssetViews, apiCanvasNodeResults } from './canvas.js';
import { getAuthSessionGeneration } from './request.js';

const pick = (obj, keys) => Object.fromEntries(keys.filter(k => obj[k] != null).map(k => [k,obj[k]]));
export function executionInput(plan, type, revision, outputVersion) {
  const p = plan.params || {};
  const modelRef = plan.model?.modelRef || plan.model?.id || plan.model;
  const base = { requestId: plan.requestId, nodeId: plan.nodeId, baseRevision: revision,
    expectedOutputVersion: outputVersion, operation: type + '.generate', modelRef };
  const prompt = plan.prompt || undefined;
  if (type === 'audio') {
    const voiceRef = p.voiceRef || p.voice?.voiceRef || p.voiceId || p.voice_id;
    if (!voiceRef) throw new Error('请选择音色');
    return { ...base, parameters: { voiceRef, text: prompt, parameters: pick(p, ['speed','volume','pitch','format']) } };
  }
  if (type === 'image') return { ...base, parameters: { prompt, n: plan.requestedCount || 1,
    size: p.size || p.resolution, aspectRatio: p.aspectRatio || p.aspect_ratio || p.ratio,
    ...pick(p, ['quality','outputFormat','outputCompression','background','moderation']) } };
  if (type === 'video') {
    const caps = plan.capabilities || p.videoCapabilities || {};
    const expectedCapabilitiesVersion = p.expectedCapabilitiesVersion ?? caps.capabilitiesVersion ?? caps.version;
    if (expectedCapabilitiesVersion == null) throw new Error('视频能力版本缺失，请重新选择模型');
    return { ...base, expectedCapabilitiesVersion, parameters: { prompt, mode: p.mode || p.generation_mode,
      ...pick(p,['duration','resolution','aspectRatio','generateAudio','firstFrame','lastFrame','seed']) } };
  }
  return { ...base, parameters: { prompt } };
}

function wait(signal) {
  return new Promise((resolve,reject) => {
    signal?.throwIfAborted();
    const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, 1500);
    function abort() { clearTimeout(timer); reject(signal.reason); }
    signal?.addEventListener('abort',abort,{once:true});
  });
}

export async function generateCanvasMedia(bridge, canvasId, plan, type, options) {
  const { signal, onTaskCreated } = options;
  const session = getAuthSessionGeneration();
  const check = () => {
    signal?.throwIfAborted();
    if (!bridge?.ready || bridge.canvasId !== canvasId || session !== getAuthSessionGeneration() || !bridge.current()
      || !bridge.getNodes().some(n => n.id === plan.nodeId && n.data.generationRequestId === plan.requestId)) {
      throw new Error('画布或节点已变化，请重新确认');
    }
  };
  check();
  if (!await bridge.persist(false, { nodeId: plan.nodeId, requestId: plan.requestId })) throw new Error('画布尚未保存');
  check();
  const revision = bridge.revision();
  const state = await apiCanvasNodeResults(canvasId,plan.nodeId,{signal});
  check();
  const localVersion = bridge.getNodes().find(n => n.id === plan.nodeId)?.data.outputVersion;
  if (Number.isInteger(localVersion) && localVersion !== state.outputVersion) throw new Error('节点结果已更新，请刷新后重试');
  const input = executionInput(plan,type,revision,state.outputVersion);
  let run = await apiSubmitCanvasExecution(canvasId,input,{signal});
  check();
  onTaskCreated?.({taskIds:[run.executionId],taskId:run.executionId});
  for (let i=0; ['queued','running','pending','processing'].includes(run.status); i++) {
    if (i >= 1200) throw new Error('生成仍在进行，请稍后查看任务');
    await wait(signal);
    check();
    run = await apiGetCanvasRun(canvasId,run.executionId,{signal,nodeId:plan.nodeId});
    check();
  }
  if (run.status !== 'succeeded') throw new Error(run.errorCode || '任务尚未成功，请核对任务状态');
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
  const committed = await apiCanvasNodeResults(canvasId,plan.nodeId,{signal});
  check();
  const saved = new Map(committed.batches.flatMap(batch => batch.outputs).map(o => [o.resultId,o.assetId]));
  if (!Number.isInteger(committed.outputVersion) || committed.outputVersion <= state.outputVersion
    || outputs.some(o => saved.get(o.resultId) !== o.assetId)) throw new Error('节点生成结果尚未确认，请刷新后核对');
  if (!outputs.some(o => o.resultId === committed.currentResultId)) throw new Error('节点已选择其他结果，已保留服务端选择，请刷新查看');
  const selected = outputs.find(output => output.resultId === committed.currentResultId);
  if (!urls[selected.index]) throw new Error('已选生成结果暂时无法预览，请刷新后核对');
  plan.selectedOutputId = selected.resultId;
  plan.outputVersion = committed.outputVersion;
  plan.outputIds = identities;
  return { [type+'s']: urls, [type+'AssetIds']: assetIds, imageOriginalUrls: originals };
}
