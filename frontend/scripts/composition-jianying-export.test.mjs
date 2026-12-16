import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compositionFieldsToV1, compositionFromV1 } from '../src/utils/CompositionV1Adapter.js';

test('工程剪映下载失败后继续读取原导出并重新授权，不再次创建工程包', async () => {
  const source = readFileSync(new URL('../src/api/StoryboardJianyingExport.js', import.meta.url), 'utf8');
  const calls = [], downloads = [];
  let record, signatures = 0;
  const view = { id:'export', projectId:'p', episodeId:'e', compositionId:'c', source:'composition',
    requestId:'stable', state:'succeeded', assetId:'zip', filename:'工程.jypack.zip' };
  const run = new Function('requestJson', 'getAuthSessionGeneration', 'assertAuthSessionGeneration', 'runProjectWrite', 'apiResolveMediaAssets',
    source.slice(source.indexOf('export async function')).replace('export ', '') + ';return exportStoryboardJianying;')(
    async (path, options) => { calls.push({path, body:options?.body, method:options?.method || 'GET'}); return view; },
    () => 1, () => {},
    async (_scope, input, execute) => {
      record ||= { requestId:'stable', fingerprint:JSON.stringify(input) };
      const result = await execute(record, () => {}); record = null; return result;
    },
    async () => ({ assets:[{assetId:'zip', available:true, downloadUrl:'/signed-' + ++signatures}] }),
  );
  await assert.rejects(run('p','e',{compositionId:'c',baseRevision:53,onReady:async result=>{
    downloads.push(result.url); throw new Error('下载连接中断');
  }}), /下载连接中断/);
  assert.equal(record.accepted.id, 'export');
  await run('p','e',{compositionId:'c',baseRevision:53,onReady:async result=>downloads.push(result.url)});
  assert.deepEqual(downloads, ['/signed-1','/signed-2']);
  assert.equal(calls.filter(call=>call.method==='POST').length,1);
  assert.equal(calls.filter(call=>call.method==='GET').length,1);
  assert.deepEqual(calls[0].body, {requestId:'stable',format:'jypack',compositionId:'c',baseRevision:53});
});

function menuHarness({ pending = null, saveFailure = false, switchDuringSave = false } = {}) {
  const source = readFileSync(new URL('../src/components/compositionEditor/CompositionExportMenu.jsx', import.meta.url), 'utf8');
  const action = source.slice(source.indexOf('  async function exportJianying()'), source.indexOf('  return <div'));
  const events = [];
  let saves = 0;
  let state = {projectId:'p', episodeId:'e', compositionId:'c', compositionRevision:52, dirty:true,
    save:async () => {
      events.push('save');
      if (saveFailure) throw new Error('保存失败');
      state = { ...state, compositionRevision: state.compositionRevision + 1, dirty: ++saves < 2,
        compositionId: switchDuringSave ? 'other' : state.compositionId };
    },
  };
  const run = new Function('lock','disabledReason','setPacking','useCompositionEditorStore','getAuthSessionGeneration','startDownloadFeedback','readProjectWrite','exportStoryboardJianying','downloadResolvedAsset','checkCompositionSourcePreflight', action + ';return exportJianying;')(
    {current:false}, '', () => {}, {getState:()=>state}, () => 1,
    () => ({complete:async()=>events.push('complete'),fail:async error=>events.push(error)}), () => pending,
    async (projectId, episodeId, options) => { events.push({projectId,episodeId,compositionId:options.compositionId,baseRevision:options.baseRevision});await options.onReady({url:'/signed',filename:'工程.zip'}); },
    async resolve => {events.push(await resolve());},
    async () => {},
  );
  return {run, events};
}
test('工程导出等待保存期间产生的新修改落盘，再按最新修订导出', async () => {
  const h = menuHarness(); await h.run();
  assert.deepEqual(h.events.slice(0,3), ['save','save',{projectId:'p',episodeId:'e',compositionId:'c',baseRevision:54}]);
});
test('原导出未确认时不保存新修订替换原请求，保存失败或切工程则不提交', async () => {
  const recovering = menuHarness({pending:{fingerprint:JSON.stringify({baseRevision:53})}});
  await recovering.run(); assert.equal(recovering.events[0].baseRevision,53);
  for (const options of [{saveFailure:true},{switchDuringSave:true}]) {
    const h = menuHarness(options); await h.run();
    assert.equal(h.events.some(event=>typeof event==='object'),false);
  }
});

test('修订53的六视频及分离原声采用同一素材，重读保存不改变时长或互斥音轨', () => {
  const ids=['d9557410-3547-48d5-a2d0-98c6fae2b8bb','26038ca4-86b5-4400-98f4-3fb9b489046b',
    'ea9ea863-78a9-4038-b1ec-dd9e6af62203','bfdbb516-3191-432e-8bba-f562d8f8ba37',
    '651f0331-e74a-4181-9597-cc865df0ae9d','65ad5047-236e-4d29-9741-7cef8561d46a'];
  const starts=[0,6.08,9.869751096268098,15.949751096268098,22.0297510962681,28.1097510962681];
  const timeline=ids.map((assetId,index)=>({kind:'video',speed:1,track:0,assetId,hasAudio:index!==0,
    startSeconds:starts[index],durationSeconds:index===1?3.7897510962680983:6.08,sourceStartSeconds:0,
    visualTransform:{x:0,y:0,fit:'manual',scale:1,width:1920,height:1102.2222222222222,rotation:0}}));
  timeline.push({kind:'audio',speed:1,track:0,volume:1,assetId:ids[0],startSeconds:0,durationSeconds:6.08,sourceStartSeconds:0});
  const raw={revision:53,resolution:'1080p',aspectRatio:'16:9',timeline,trackSettings:[{kind:'video',index:0,hidden:false,isMain:false,volume:1,excludeGaps:true},
    {kind:'audio',index:0,hidden:false,isMain:false,volume:1,excludeGaps:false},{kind:'subtitle',index:0,hidden:false,isMain:false,excludeGaps:false}]};
  const fields=compositionFieldsToV1(compositionFromV1(raw));
  assert.deepEqual(JSON.parse(JSON.stringify(fields.timeline)),timeline);
  assert.deepEqual(fields.trackSettings,raw.trackSettings);
  // 该断言证明契约映射没有改坏用户输入，不能证明原件实际流终点足够长。
});
