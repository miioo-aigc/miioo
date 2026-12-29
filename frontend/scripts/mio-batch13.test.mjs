import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/api/StoryboardMediaEdit.js', import.meta.url), 'utf8');
const start = source.indexOf('export async function storyboardEditBody');
const end = source.indexOf('async function videoRoute', start);
const body = new Function(source.slice(start,end).replace('export ', '') + '; return storyboardEditBody;')();
test('本地裁剪只登记已上传资产，选帧允许零秒，视频裁剪使用秒边界', async () => {
  assert.deepEqual(await body({mode:'crop',file:{}},async()=> 'asset'),{mode:'uploaded',assetId:'asset'});
  assert.deepEqual(await body({mode:'frame_extract',timestamp:0}),{target:{timestampSeconds:0}});
  assert.deepEqual(await body({mode:'trim',start_time:0,end_time:2}),{mode:'trim',startSeconds:0,endSeconds:2});
  await assert.rejects(body({mode:'trim',start_time:2,end_time:1}));
});
test('图片场景不传模型，像素扩边及超清档位严格映射', async () => {
  const value=await body({mode:'upscale',target_resolution:'3K'});
  assert.equal(value.operation,'smart_upscale');
  assert.equal(value.parameters.size,'3K');
  assert.equal(Object.hasOwn(value,'modelRef'),false);
  const geometry={left:100,right:100,top:0,bottom:0};
  assert.deepEqual((await body({mode:'outpaint',geometry})).parameters,{geometry});
  await assert.rejects(body({mode:'outpaint',geometry:{left:-1,right:0,top:0,bottom:0}}));
});
test('蒙版上传为PNG资产，去字幕保持区域，视频分辨率转契约小写', async () => {
  const mask=await body({mode:'inpaint',prompt:'重绘',mask:'data:image/png;base64,AA=='},async file=>{assert.equal(file.type,'image/png');return 'mask';});
  assert.deepEqual(mask,{mode:'model',instruction:'重绘',parameters:{maskAssetId:'mask'}});
  const erase=await body({mode:'erase',prompt:'禁止发送',mask:'data:image/png;base64,AA=='},async()=> 'mask');
  assert.deepEqual(erase,{mode:'model',operation:'erase',parameters:{maskAssetId:'mask'}});
  await assert.rejects(body({mode:'inpaint',prompt:'  '},assert.fail),/重绘提示词/);
  assert.deepEqual(await body({mode:'upscale',resolution:'4K'}),{mode:'upscale',resolution:'4k'});
});
test('宿主绕过旧创作接口，选帧不二次登记候选，导出按完整分集', () => {
  const modal=readFileSync(new URL('../src/components/storyboard/StoryboardMediaDetailModal.jsx',import.meta.url),'utf8');
  assert.ok(modal.includes('onSave={mediaEdit.imageSave}'));
  assert.ok(modal.includes('value={mediaEdit.videoHost}'));
  assert.ok(modal.includes('result.candidateId ? true'));
  const menu=readFileSync(new URL('../src/components/storyboard/StoryboardEditMenu.jsx',import.meta.url),'utf8');
  assert.ok(menu.includes('exportStoryboardJianying(projectId, episodeId)'));
  assert.ok(!menu.includes('apiExportJianyingDraft'));
});
test('已受理任务恢复只查询GET，候选结果不重复登记', async () => {
  const calls=[];
  const accepted={id:'task',projectId:'p',itemId:'s',state:'running'};
  const record={fingerprint:JSON.stringify({candidateId:'source',mode:'trim'}),body:{requestId:'original'},accepted};
  const runtime=source.slice(source.indexOf('const enc'));
  const run=new Function('requestJson','getAuthSessionGeneration','assertAuthSessionGeneration','runProjectWrite','readProjectWrite','readShotCandidates','apiUploadMediaAsset','apiResolveMediaAssets','apiListModels',runtime.replaceAll('export ', '')+';return runStoryboardMediaEdit;')(
    async(path,options)=>{ calls.push([path,options?.method || 'GET']); return {...accepted,state:'succeeded',output:{candidateId:'new',assetId:'asset'}}; },
    ()=>1,()=>{},async(scope,input,execute)=>execute(record,()=>{}),()=>record,
    async()=>({revision:3,items:[{id:'new',assetId:'asset',mediaType:'video'}]}),
    async()=>{throw new Error('不得上传');},async()=>({assets:[{assetId:'asset',available:true,originalUrl:'/signed'}]}),async()=>[]);
  const result=await run({projectId:'p',shotId:'s',candidate:{id:'source',assetId:'sourceAsset'}},{mode:'trim',resume:true});
  assert.equal(result.candidateId,'new');
  assert.deepEqual(calls,[['/api/v1/drama-projects/p/tasks/task','GET']]);
});
test('导出反馈包含准备阶段，在线剪辑不受导出锁影响', () => {
  const menu=readFileSync(new URL('../src/components/storyboard/StoryboardEditMenu.jsx',import.meta.url),'utf8');
  assert.ok(menu.indexOf('startDownloadFeedback(') < menu.indexOf('await exportStoryboardJianying('));
  const online=menu.split(String.fromCharCode(10)).find(line=>line.includes("key: 'online'"));
  assert.ok(!online.includes('exporting'));
  assert.ok(!menu.includes('loading={exporting'));
  assert.ok(menu.includes('exportLock') && menu.includes('openingLock'));
});
test('视频编辑释放后台详情视频，分镜选帧保存不再编码原片', () => {
  const modal=readFileSync(new URL('../src/components/storyboard/StoryboardMediaDetailModal.jsx',import.meta.url),'utf8');
  assert.ok(modal.includes('video && videoEditing ? null'));
  assert.ok(modal.includes('<VideoFrameModal serverExport'));
  const hook=readFileSync(new URL('../src/components/video-edit/useFrameSelection.js',import.meta.url),'utf8');
  const begin=hook.indexOf("if (purpose === 'prepare' && serverExport)");
  const branch=hook.slice(begin,hook.indexOf('if (!originalUrl)',begin));
  assert.ok(branch.includes('times[index]'));
  assert.ok(branch.includes('return;'));
  assert.ok(!branch.includes('postMessage'));
});
