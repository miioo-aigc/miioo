import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('剪辑有预览优先预览，无预览立即使用原件，不创建计算任务',async()=>{
  const source=readFileSync(new URL('../src/api/CompositionPreview.js',import.meta.url),'utf8');
  const runtime=source.slice(source.indexOf('export async function')).replace('export ','');
  let asset={contentType:'video/mp4',original_url:'/original.mp4',width:null,height:null};
  let calls=0;
  const api=new Function('readCompositionAsset','authFetch','throwResponseError','displayRatio','BASE',runtime+';return apiCompositionPreview;')(
    async()=>{calls++;return asset;},()=>{throw new Error('不应调用旧接口');},()=>{},()=>null,'');
  const original=await api('asset',{projectId:'project',create:true});
  assert.equal(original.preview.status,'ready');assert.equal(original.preview.url,'/original.mp4');
  asset={...asset,preview_video_url:'/preview.mp4'};
  assert.equal((await api('asset',{projectId:'project'})).preview.url,'/preview.mp4');
  assert.equal(calls,2);
  assert.ok(!source.includes('ensureCompositionVideoPreview'));
});
test('缺失预览建立一次派生任务，排队不失败，成功后解析真实预览产物',async()=>{
  const source=readFileSync(new URL('../src/api/CompositionVideoPreviewV1.js',import.meta.url),'utf8');
  const calls=[];let stage=0;
  const request=async(path,options)=>{calls.push({path,options});return {jobId:'job',operation:'video.derivatives',inputs:[{assetId:'source'}],
    status:stage++===0?'queued':'succeeded',outputs:[{assetId:'preview',contentType:'video/mp4'}],data:{probe:{width:1920,height:1080}}};};
  const runtime=source.slice(source.indexOf('const jobs')).replace('export ','');
  const ensure=new Function('requestJson','getAuthSessionGeneration','assertAuthSessionGeneration','apiResolveMediaAssets',runtime+';return ensureCompositionVideoPreview;')(
    request,()=>1,()=>{},async({assetIds})=>{assert.deepEqual(assetIds,['preview']);return {assets:[{assetId:'preview',available:true,originalUrl:'/preview.mp4'}]};});
  assert.equal((await ensure('source')).status,'processing');
  const result=await ensure('source');assert.equal(result.status,'ready');assert.equal(result.url,'/preview.mp4');
  assert.equal(calls[0].options.method,'POST');assert.equal(calls[1].path,'/api/v1/compute/media/job');
  assert.equal(calls[0].options.body.parameters.profile,'ordinary');
});
