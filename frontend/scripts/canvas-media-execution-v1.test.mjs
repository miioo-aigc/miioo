import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import { usesFirstFrameRatio } from '../src/utils/videoModelCapabilities.js';
const source = readFileSync(new URL('../src/api/CanvasMediaExecution.js',import.meta.url),'utf8').replace(/^import .*$/gm,'').replaceAll('export function','function').replaceAll('export async function','async function');
function exercise({saved=true,switched=false}={}) {
  const calls=[];
  let active=true;
  const plan={nodeId:'n',requestId:'r',prompt:'生成',model:'model',params:{}};
  const bridge={ready:true,canvasId:'c',current:()=>active,getNodes:()=>[{id:'n',data:{generationRequestId:'r'}}],
    persist:async (text,owner)=>{assert.equal(text,false);assert.equal(owner.requestId,'r');calls.push('保存');return saved;},revision:()=>7};
  const run=runInNewContext(source+'\ngenerateCanvasMedia',{
    getAuthSessionGeneration:()=>1,
    apiCanvasNodeResults:async()=>{calls.push('读版本');if(switched)active=false;return calls.includes('提交') ? {outputVersion:3,currentResultId:'b',batches:[{outputs:[{resultId:'b',assetId:'a'}]}]} : {outputVersion:0};},
    apiSubmitCanvasExecution:async(id,input)=>{assert.equal(input.baseRevision,7);assert.equal(input.expectedOutputVersion,0);calls.push('提交');return {executionId:'e',status:'succeeded',outputs:[{index:0,assetId:'a',resultId:'b'}]};},
    apiResolveCanvasAssetViews:async()=>({items:[{asset_id:'a',availability:'ready',preview_url:'url'}]}),
  });
  return {calls,plan,result:run(bridge,'c',plan,'image',{})};
}
test('画布生成以已保存版本提交并回填预览',async()=>{const {result,calls}=exercise();assert.equal((await result).images[0],'url');assert.deepEqual(calls,['保存','读版本','提交','读版本']);});
test('未保存时不派发任务',async()=>{const {result,calls}=exercise({saved:false});await assert.rejects(result,/尚未保存/);assert.deepEqual(calls,['保存']);});
test('版本查询期间离开画布后不派发任务',async()=>{const {result,calls}=exercise({switched:true});await assert.rejects(result,/变化/);assert.deepEqual(calls,['保存','读版本']);});

test('生成成功保留后端结果编号，切换时不依赖原件名称',async()=>{const {result,plan}=exercise();await result;assert.equal(plan.outputIds.get(0),'b');assert.equal(plan.selectedOutputId,'b');assert.equal(plan.outputVersion,3);});

test('多图回填尊重服务端第二张选择并解除生成锁', async()=>{
 const {applyCanvasImageResult}=await import('../src/components/canvas/CanvasImageGeneration.js');
 const plan={nodeId:'n',requestId:'r',batchId:'batch-r',requestedCount:2,submittedAt:Date.now(),taskIds:['e'],sources:[],params:{},prompt:'提示',model:'m',outputVersion:2,outputIds:new Map([[0,'first'],[1,'second']]),selectedOutputId:'second'};
 const assets=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'].map(asset_id=>({asset_id,url:'/'+asset_id,asset_type:'image'}));
 const [node]=applyCanvasImageResult([{id:'n',type:'image',data:{generating:true,generationRequestId:'r',submissionLocked:true}}],plan,assets);
 assert.equal(node.data.nodeResults.currentResultId,'second');assert.equal(node.data.asset.asset_id,assets[1].asset_id);assert.equal(node.data.generating,false);
});


test('两个图片节点共享版本时先后受理，第二个可在第一张生成结束前完成',async()=>{
  const page=readFileSync(new URL('../src/pages/CanvasPage.jsx',import.meta.url),'utf8');
  const activeOwner={};
  const enqueueSubmission=new Function('activeOwner','return '+page.split('enqueueSubmission: ')[1].split(',\n      persist:')[0])(activeOwner);
  const nodes=['a','b'].map(id=>({id,type:'image',data:{generating:true,generationRequestId:id}}));
  const submitted=[];let revision=0,release;
  const gate=new Promise(resolve=>{release=resolve;});
  const bridge={ready:true,canvasId:'c',current:()=>true,getNodes:()=>nodes,enqueueSubmission,
    persist:async()=>{revision++;return true;},revision:()=>revision};
  const result=id=>({executionId:id,status:'succeeded',outputs:[{assetId:id,resultId:id,index:0}]});
  const run=runInNewContext(source+'\ngenerateCanvasMedia',{
    getAuthSessionGeneration:()=>1,setTimeout:fn=>queueMicrotask(fn),clearTimeout,
    apiCanvasNodeResults:async(_,id)=>submitted.includes(id)?{outputVersion:1,currentResultId:id,batches:[result(id)]}:{outputVersion:0},
    apiSubmitCanvasExecution:async(_,input)=>{assert.equal(input.baseRevision,revision);submitted.push(input.nodeId);return {executionId:input.nodeId,status:'queued'};},
    apiGetCanvasRun:async(_,id)=>{if(id==='a')await gate;return result(id);},
    apiResolveCanvasAssetViews:async(_,[id])=>({items:[{asset_id:id,availability:'ready',preview_url:id}]})
  });
  const [a,b]=nodes.map(({id})=>run(bridge,'c',{nodeId:id,requestId:id,model:'m'},'image',{}));
  assert.equal((await b).images[0],'b');assert.deepEqual(submitted,['a','b']);release();assert.equal((await a).images[0],'a');
});

test('视频提示词留空时先登记手写正文，第二次复用结果并保留额外指令',async()=>{
  const text={id:'t',type:'text',data:{content:'雨后街道'}};
  const bridge={ready:true,current:()=>true,canvasId:'c',persist:async()=>true,revision:()=>3,
    getNodes:()=>[text,{id:'v',data:{generationRequestId:'r'}}],
    acceptTextResult:(_,state)=>Object.assign(text.data,{outputVersion:state.outputVersion,nodeResults:state})};
  const calls=[];
  const run=runInNewContext(source+'\ngenerateCanvasMedia',{
    usesFirstFrameRatio,
    crypto,getAuthSessionGeneration:()=>1,apiCanvasNodeResults:async()=>({outputVersion:0,batches:[]}),
    apiAppendCanvasTextBatch:async(_,id,body)=>{calls.push([id,body.expected_version,body.results[0].content]);return {outputVersion:1,currentResultId:'a',batch:{outputs:[{resultId:'a',text:'雨后街道'}]}};},
    apiListModels:async()=>[{modelRef:'m'}],requestJson:async()=>({capabilitiesVersion:1}),
    apiSubmitCanvasExecution:async(_,input)=>{calls.push(input.parameters.prompt);throw Error('已捕获提交');},
  });
  for(const prompt of ['', '推镜']) await assert.rejects(run(bridge,'c',{nodeId:'v',requestId:'r',model:'m',prompt:prompt||'雨后街道',usesTextAsPrompt:!prompt,sources:[{type:'text',id:'t',content:'雨后街道'}]},'video',{}),/已捕获提交/);
  assert.deepEqual(calls,[['t',0,'雨后街道'],undefined,'推镜']);
});


test('全能参考按实时能力区分纯文字与媒体，不覆盖首尾帧或强制使用未开放模式', async () => {
  const modes = [{mode:'full',supported:true},{mode:'text_to_video',supported:true}];
  const route = runInNewContext(source+'\nresolveCanvasRoute', {
    apiListModels:async()=>[{modelRef:'m'}], requestJson:async()=>({capabilitiesVersion:'v',modes}),
  });
  const submit = async (types, generationMode='full') => (await route({model:'m',generationMode,
    sources:types.map(type=>({type})),params:{duration:6,resolution:'480p',ratio:'16:9'}},'video',undefined,()=>{})).generationMode;
  assert.equal(await submit(['text']),'text_to_video');
  assert.equal(await submit(['text','image']),'full');
  assert.equal(await submit(['video']),'full');
  assert.equal(await submit(['image','image'],'start_end'),'start_end');
  modes[1].supported=false;
  assert.equal(await submit(['text']),'full');
});
test('画布图片独立省略空尺寸和比例，保留有效选项', () => {
  const input = runInNewContext(source + '\nexecutionInput');
  for (const [params, expected] of [
    [{ resolution: '', ratio: '' }, {}],
    [{ size: ' ', resolution: '2K', ratio: '' }, { size: '2K' }],
    [{ size: '', aspect_ratio: '16:9' }, { aspectRatio: '16:9' }],
  ]) {
    const result = input({ prompt: '生成', params }, 'image', 1, 0);
    assert.deepEqual({ ...result.parameters }, { prompt: '生成', n: 1, ...expected });
  }
});
