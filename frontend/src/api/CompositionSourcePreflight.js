import { requestJson, getAuthRequestSignal, getAuthSessionGeneration, assertAuthSessionGeneration } from './request';
import { apiResolveMediaAssets } from './MediaAssets';
import { compositionSourceRequirements, inspectCompositionSourceWindows, compositionSourceIssueMessage } from '../utils/CompositionSourceWindows';
import { toVideoMediaUrl } from '../utils/VideoMediaUrl';

/** 原件检查总计最多等待20秒；超时/权限/格式限制只标记未核实，交由后端验证。 */
export function readCompositionSourceRanges(assets, { signal, timeoutMs = 20000, createWorker } = {}) {
  if (!assets.length) return Promise.resolve([]);
  if (!createWorker && typeof Worker === 'undefined') return Promise.resolve([]);
  return new Promise((resolve, reject) => {
    let worker, timer, settled = false;
    let measurements = [];
    const finish = error => {
      if (settled) return;
      settled = true; clearTimeout(timer); signal?.removeEventListener('abort', abort); worker?.terminate();
      if (error) reject(error); else resolve(measurements);
    };
    const abort = () => finish(new DOMException('已停止检查原件', 'AbortError'));
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener('abort', abort, { once: true });
    try {
      worker = createWorker ? createWorker() : new Worker(new URL('../components/compositionEditor/CompositionSourceProbeWorker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        if (Array.isArray(data?.measurements)) measurements = data.measurements;
        if (data?.done) finish();
      };
      worker.onerror = () => finish();
      worker.onmessageerror = () => finish();
      timer = setTimeout(() => finish(), timeoutMs);
      worker.postMessage({ assets, baseUrl: globalThis.document?.baseURI || globalThis.location?.href });
    } catch { finish(); }
  });
}

/** 按已保存修订检查，不改草稿；未确认受理的原请求禁止加入重新核验/改写。 */
export async function checkCompositionSourcePreflight(projectId, compositionId, baseRevision) {
  const generation = getAuthSessionGeneration();
  const authSignal = getAuthRequestSignal();
  const deadline = AbortSignal.timeout(20000);
  const signal = AbortSignal.any([authSignal, deadline]);
  let draft, measurements;
  try {
    draft = await requestJson('/api/v1/drama-compositions/' + encodeURIComponent(compositionId), { signal });
    assertAuthSessionGeneration(generation);
    if (draft.id !== compositionId || draft.projectId !== projectId || draft.revision !== baseRevision) {
      throw Object.assign(new Error('工程修订已变化，请保留当前编辑并核对草稿后重试导出'), { code: 'COMPOSITION_REVISION_CHANGED' });
    }
    const requirements = compositionSourceRequirements(draft.timeline, draft.trackSettings);
    const ids = [...new Set(requirements.map(item => item.assetId).filter(Boolean))];
    const assets = [];
    for (let offset = 0; offset < ids.length; offset += 100) {
      const response = await apiResolveMediaAssets({ dramaProjectId: projectId, assetIds: ids.slice(offset, offset + 100) }, { signal });
      assertAuthSessionGeneration(generation);
      assets.push(...(response.assets || []).filter(item => item.available && item.originalUrl)
        .map(item => ({ assetId: item.assetId, url: toVideoMediaUrl(item.originalUrl) })));
    }
    measurements = await readCompositionSourceRanges(assets, { signal });
  } catch (error) {
    assertAuthSessionGeneration(generation);
    if (authSignal.aborted || error.code === 'COMPOSITION_REVISION_CHANGED') throw error;
    if (!deadline.aborted && error.name === 'AbortError') throw error;
    // 客户端核验失败不能被冒充为原件损坏，也不能取代服务端的准入校验。
    console.info('[成片源区间检查] 部分原件未能核实，继续由后端校验');
    return;
  }
  assertAuthSessionGeneration(generation);
  const result = inspectCompositionSourceWindows(compositionSourceRequirements(draft.timeline, draft.trackSettings), measurements);
  // 只记录资产身份和流区间，供真实环境继续定位，不记录媒体签名/原件内容。
  console.info('[成片源区间检查]', { compositionId, revision: baseRevision, measurements, unverified: result.unverified });
  if (result.issues.length) {
    throw Object.assign(new Error(compositionSourceIssueMessage(result.issues[0])), { code: 'COMPOSITION_SOURCE_WINDOW', issues: result.issues });
  }
}
