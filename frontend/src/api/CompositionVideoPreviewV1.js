import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request';
import { apiResolveMediaAssets } from './MediaAssets';
const jobs = new Map();
const activeStates = new Set(['accepted','queued','pending','running','reconciling','cancel_requested']);
/** 缺少派生预览时受理真实普通档计算，查询始终沿用同一任务。 */
export async function ensureCompositionVideoPreview(assetId, { signal } = {}) {
  const generation = getAuthSessionGeneration();
  const key = generation + ':' + assetId;
  if (!jobs.has(key)) jobs.set(key, { requestId: crypto.randomUUID() });
  const record = jobs.get(key);
  const job = record.jobId
    ? await requestJson('/api/v1/compute/media/' + encodeURIComponent(record.jobId), { signal })
    : await requestJson('/api/v1/compute/media', { method:'POST', signal, body:{ requestId:record.requestId,
      operation:'video.derivatives', inputs:[{assetId}], parameters:{profile:'ordinary'} } });
  assertAuthSessionGeneration(generation);
  if (!job.jobId || job.operation !== 'video.derivatives' || job.inputs?.[0]?.assetId !== assetId) throw new Error('视频预览任务身份异常');
  record.jobId = job.jobId;
  if (activeStates.has(job.status)) return { status:'processing' };
  if (job.status !== 'succeeded') return { status:'failed', error:{message:'视频预览处理失败：' + (job.errorCode || job.status)} };
  const output = job.outputs?.find(item => item.contentType === 'video/mp4');
  if (!output?.assetId) return { status:'failed', error:{message:'预览任务没有返回可播放的视频文件'} };
  const response = await apiResolveMediaAssets({assetIds:[output.assetId]}, {signal});
  assertAuthSessionGeneration(generation);
  const preview = response.assets?.find(item=>item.assetId===output.assetId && item.available);
  if (!preview?.originalUrl) throw new Error('预览文件授权暂不可用');
  const probe = job.data?.probe;
  return { status:'ready', url:preview.originalUrl, width:probe?.width, height:probe?.height,
    display_aspect_ratio:{num:probe?.width,den:probe?.height} };
}
