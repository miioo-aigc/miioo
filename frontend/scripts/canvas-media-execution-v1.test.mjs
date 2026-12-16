import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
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
