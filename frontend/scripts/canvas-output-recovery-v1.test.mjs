import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as domain from '../src/components/canvas/CanvasNodeResults.js';
const src=await readFile(new URL('../src/components/canvas/CanvasOutputRecovery.js',import.meta.url),'utf8');
import { restoreDubbing, rememberDubbing } from '../src/utils/dubbingAnnotations.js';
const restore=new Function('domain','restoreDubbing', 'const { normalizeCanvasResultBatch, validateCanvasNodeResults, projectCanvasCurrentResult } = domain;\n'+src.replace(/^import .*$/gm,'').replaceAll('export ','')+'\nreturn restoreCanvasOutputs;')(domain,restoreDubbing);
test('重新进入画布时按结果恢复台词，不借用其他版本或草稿', async () => {
  const assetId = '11111111-1111-4111-8111-111111111111';
  const remote = { ...state, batches: state.batches.map(b => ({ ...b, outputs: b.outputs.map(o => ({ ...o, assetId, transcript: o.text })) })) };
  const [audio] = await restore('c', [{ id: 't', type: 'audio', data: { prompt: '改过的草稿' } }], [remote], undefined, () => true, async () => remote);
  const { nodeResults, asset } = audio.data;
  assert.equal(domain.getCanvasResultAudioTranscript(nodeResults, asset), 'first');
  assert.equal(domain.getCanvasResultAudioTranscript(domain.selectCanvasNodeResult(nodeResults, 'second'), asset), 'second');
});
test('复制音频登记后按素材恢复台词，不借用新草稿或其他结果', async () => {
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  const remote = { ...state, batches: state.batches.map((b, i) => ({ ...b,
    outputs: [{ index: 0, resultId: b.outputs[0].resultId, assetId: ids[i] }] })) };
  const data = { pendingMediaCopy: true, prompt: '改过的草稿', nodeResults: { batches: [
    { source: 'generation', snapshot: { prompt: '原音频台词' }, results: [{ assetId: ids[0] }] },
  ] } };
  const [audio] = await restore('c', [{ id: 't', type: 'audio', data }], [remote], undefined, () => true, async () => remote);
  assert.equal(domain.getCanvasResultAudioTranscript(audio.data.nodeResults, audio.data.asset), '原音频台词');
  assert.equal(audio.data.nodeResults.batches[1].results[0].transcript, undefined);
});
test('情绪标注按账号和资产隔离，保留停顿、语气，不缓存台词正文', t => {
  const entries = new Map();
  const previous = globalThis.sessionStorage;
  globalThis.sessionStorage = { getItem: key => entries.get(key), setItem: (key, value) => entries.set(key, value) };
  t.after(() => { globalThis.sessionStorage = previous; });
  const marked = '{calm}书生{/calm}<#0.25#>{happy}你好(laughs){/happy}';
  const text = '书生<#0.25#>你好(laughs)';
  rememberDubbing(['asset'], marked, 'a');
  assert.equal(restoreDubbing(['asset'], text, 'a'), marked);
  assert.equal(restoreDubbing(['asset'], text, 'b'), text);
  assert.equal(restoreDubbing(['other'], text, 'a'), text);
  assert.equal(restoreDubbing(['asset'], '不同台词', 'a'), '不同台词');
  assert.doesNotMatch([...entries.values()].join(''), /书生|你好/);
});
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
