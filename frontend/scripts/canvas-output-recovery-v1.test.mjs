import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as domain from '../src/components/canvas/CanvasNodeResults.js';
const src=await readFile(new URL('../src/components/canvas/CanvasOutputRecovery.js',import.meta.url),'utf8');
const restore=new Function('domain', 'const { normalizeCanvasResultBatch, validateCanvasNodeResults, projectCanvasCurrentResult } = domain;\n'+src.replace(/^import .*$/gm,'').replaceAll('export ','')+'\nreturn restoreCanvasOutputs;')(domain);
const state={nodeId:'t',outputVersion:2,currentResultId:'first',batches:['first','second'].map((id,i)=>({batchId:'batch-'+i,createdAt:'2026-12-16T00:00:00Z',outputs:[{index:0,resultId:id,text:id}]}))};
const nodes=[{id:'t',type:'text',data:{content:'stale'}},{id:'empty',type:'image',data:{}}];
test('刷新恢复选中的旧批次而非最后一个结果，空节点不发请求',async()=>{
 let calls=0;const loaded=await restore('c',nodes,[state],undefined,()=>true,async()=>{calls++;return state;});
 assert.equal(calls,1);assert.equal(loaded[0].data.content,'first');assert.equal(loaded[0].data.outputVersion,2);assert.equal(loaded[1],nodes[1]);
});
test('不接受其他节点或过期版本',async()=>{
 for(const change of [{nodeId:'other'},{outputVersion:1}])await assert.rejects(restore('c',nodes,[state],undefined,()=>true,async()=>({...state,...change})));
});
test('离开后不应用迟到的历史结果',async()=>{let current=true;const loaded=await restore('c',nodes,[state],undefined,()=>current,async()=>{current=false;return state;});assert.equal(loaded[0],nodes[0]);});
