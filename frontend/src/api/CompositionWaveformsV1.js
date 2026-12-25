import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request';
const requests=new Map();
export function normalizeCompositionWaveform(result) {
  const processing=['accepted','queued','pending','running','processing','reconciling','cancel_requested','unknown'].includes(result.state);
  const valid=Array.isArray(result.peaks)&&result.peaks.length>0&&result.peaks.every(value=>Number.isFinite(value)&&value>=0&&value<=1)
    && Number.isFinite(result.durationSeconds)&&result.durationSeconds>0;
  return {status:processing?'pending':result.state==='succeeded'&&valid?'ready':'failed',
    peaks:result.state==='succeeded'&&valid?result.peaks:[],duration:valid?result.durationSeconds:0,errorCode:result.errorCode};
}
/** 波形重读沿用同一请求身份；不写草稿、不返回模拟峰值。 */
export async function readCompositionWaveform(projectId,assetId,signal,retry=false,canvasId) {
  const generation=getAuthSessionGeneration();
  const key=generation+':'+projectId+':'+assetId;
  if(retry||!requests.has(key))requests.set(key,crypto.randomUUID());
  const result=await requestJson((canvasId ? '/api/v1/canvases/'+encodeURIComponent(canvasId) : '/api/v1/drama-projects/'+encodeURIComponent(projectId))+'/media-waveforms',
    {method:'POST',body:{requestId:requests.get(key),assetId},signal});
  assertAuthSessionGeneration(generation);
  if(result.assetId!==assetId)throw new Error('波形资产身份异常');
  return normalizeCompositionWaveform(result);
}
