import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/api/ShotMediaGeneration.js', import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replaceAll('export ', '');
function fixture({ task, candidates, request, shotOverrides, record = { requestId: 'stable' } } = {}) {
 const calls = []; let generation = 1;
 const dependencies = { requestJson: async (...args) => { calls.push(args); return request ? request(...args) : task || {id:'task',projectId:'project',action:'shot_video',state:'pending'}; },
 getAuthSessionGeneration: () => generation, assertAuthSessionGeneration: value => { if(value !== generation) throw new Error('账号已切换'); },
 runProjectWrite: async (_scope,_input,execute) => execute(record,()=>{}), readProjectWrite:()=>record,
 apiListModels: async()=>[{modelRef:'ref',model_id:'model',is_default:true}],
 readStoryboardVersion: async()=>({set:{id:'set'},shots:[{id:'shot',projectId:'project',setId:'set',revision:8,...shotOverrides}]}),
 readShotCandidates:async()=>({items:candidates || []}),
 apiResolveMediaAssets:async({assetIds})=>({assets:assetIds.map(assetId=>({assetId,available:true,originalUrl:'https://media/'+assetId}))}) };
 const api = new Function(...Object.keys(dependencies), source+';return {submitShotMediaGeneration,readShotMediaGeneration,recoverShotMediaSubmission};')(...Object.values(dependencies));
 return { api,calls,record,switchOwner:()=>generation++ };
}
test('视频先读实时能力版本，按镜头修订和稳定模型提交新接口',async()=>{
 const h=fixture({request:async(url)=>url.includes('capabilities')?{modelRef:'ref',available:true,capabilitiesVersion:'version',modes:[{mode:'full',supported:true}]}:{id:'task',projectId:'project',action:'shot_video',state:'pending'}});
 await h.api.submitShotMediaGeneration('project','episode','shot','video',{model:'model',generate_mode:'full',duration:'8s',sound_effect:false});
 assert.equal(h.calls[0][0],'/api/v1/generations/videos/capabilities?modelRef=ref');
 assert.equal(h.calls[1][0],'/api/v1/drama-shots/shot/video-generations');
 assert.deepEqual(h.calls[1][1].body,{requestId:'stable',baseRevision:8,modelRef:'ref',expectedCapabilitiesVersion:'version',parameters:{mode:'full',durationSeconds:8,generateAudio:false}});
});
test('图片传原显示词和参数，不把地址作为生成请求输入',async()=>{
 const h=fixture({task:{id:'task',projectId:'project',action:'shot_image',state:'pending'}});
 await h.api.submitShotMediaGeneration('project','episode','shot','image',{model:'model',prompt:'词',resolution:'2K',ratio:'16:9'});
 assert.deepEqual(h.calls[0][1].body,{requestId:'stable',baseRevision:8,modelRef:'ref',parameters:{size:'2K',aspect_ratio:'16:9'},promptOverride:'词'});
});
test('查询只读后端已登记候选，按任务和候选编号核对，不创建候选',async()=>{
 const h=fixture({task:{id:'task',projectId:'project',action:'shot_image',state:'succeeded',output:[{shotId:'shot',candidateIds:['candidate']}]},candidates:[{id:'candidate',taskId:'task',assetId:'asset',mediaType:'image'}]});
 const task=await h.api.readShotMediaGeneration('project','task','shot','image');
 assert.equal(task.results[0].url,'https://media/asset');assert.equal(task.status,'completed');assert.equal(h.calls.length,1);
});
test('候选身份不符不接收结果，unknown不冒充成功',async()=>{
 const h=fixture({task:{id:'task',projectId:'project',action:'shot_image',state:'succeeded',output:[{shotId:'shot',candidateIds:['candidate']}]},candidates:[{id:'candidate',taskId:'other',assetId:'asset',mediaType:'image'}]});
 await assert.rejects(h.api.readShotMediaGeneration('project','task','shot','image'),/尚未完整/);
 const u=fixture({task:{id:'task',projectId:'project',action:'shot_image',state:'unknown'}});assert.equal((await u.api.readShotMediaGeneration('project','task','shot','image')).status,'unknown');
});
test('冻结的原请求已有任务编号只GET原任务，失败不换编号重发',async()=>{
 const record={requestId:'stable',body:{requestId:'stable'},taskId:'task'};
 const h=fixture({record,task:{id:'task',projectId:'project',action:'shot_image',state:'failed'}});
 await h.api.submitShotMediaGeneration('project','episode','shot','image',{});assert.equal(h.calls.length,1);assert.equal(h.calls[0][1],undefined);
});
test('提交等待期间切账号拒绝迟到结果',async()=>{
 let h;h=fixture({request:async()=>{h.switchOwner();return{id:'task',projectId:'project',action:'shot_image',state:'pending'};}});
 await assert.rejects(h.api.submitShotMediaGeneration('project','episode','shot','image',{}),/账号已切换/);
});

test('分镜根据已保存的图片引用选择视频模式，能力不支持时不创建任务', async () => {
  for (const supported of [false, true]) {
    const h = fixture({
      shotOverrides: { creationForm: { references: [{ assetId: 'image-id', mediaType: 'image' }] } },
      request: async url => url.includes('capabilities')
        ? { modelRef: 'ref', available: true, capabilitiesVersion: 'v', modes: [{ mode: 'reference_subjects', supported }] }
        : { id: 'task', projectId: 'project', action: 'shot_video', state: 'pending' },
    });
    const pending = h.api.submitShotMediaGeneration('project', 'episode', 'shot', 'video', { model: 'model' });
    if (!supported) {
      await assert.rejects(pending, { status: 422 });
      assert.equal(h.calls.length, 1);
      assert.match(h.calls[0][0], /capabilities/);
      continue;
    }
    await pending;
    assert.equal(h.calls[1][1].body.parameters.mode, 'reference_subjects');
    assert.equal(h.calls[1][1].body.baseRevision, 8);
  }
});

test('分镜图片生成绑定已保存的镜头修订，不透传临时预览地址', async () => {
  const h = fixture({task:{id:'task',projectId:'project',action:'shot_image',state:'pending'}});
  await h.api.submitShotMediaGeneration('project','episode','shot','image',{model:'model',reference_images:['blob:local']});
  assert.equal(h.calls[0][1].body.baseRevision, 8);
  assert.doesNotMatch(JSON.stringify(h.calls), /blob:local/);
});
