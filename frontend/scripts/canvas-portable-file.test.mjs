import test from 'node:test';
import assert from 'node:assert/strict';
import { exportPortableCanvas, preparePortableCanvas } from '../src/components/canvas/CanvasPortableFile.js';
import { serializeCanvasDocument, readCanvasDocument } from '../src/components/canvas/CanvasDocument.js';
import { createCanvasNodeResults, commitCanvasResultBatch, projectCanvasCurrentResult } from '../src/components/canvas/CanvasNodeResults.js';

const ids = Array.from({length: 3}, () => crypto.randomUUID());
const options = {
  signAsset: id => id,
  fetchMedia: async id => new Response(String(ids.indexOf(id)), {headers: {'Content-Type': id === ids[2] ? 'video/mp4' : 'image/png'}}),
  encode: async blob => ({ contentType: blob.type, bytesBase64: btoa(await blob.text()) }),
};
const nodes = ['image','video'].map((type,i) => ({id: type, type, position:{x:i*300,y:10},data:{label:type,asset:{asset_id:ids[i*2],asset_type:type}}}));
test('媒体原件只导出一次，重新上传后节点和历史使用新编号，保留选中版本',async () => {
  const state = commitCanvasResultBatch(createCanvasNodeResults(), {id:'batch', source:'generation', requestedCount:2,submittedAt:1,completedAt:2,taskIds:[],snapshot:{},results:ids.slice(0,2).map((assetId,index)=>({assetId,index,type:'image',id:`result-${index}`}))});
  const image = { ...nodes[0], data:{label:'图片',nodeResults:state,...projectCanvasCurrentResult(state)} };
  const text = await exportPortableCanvas([image,nodes[1]],'测试',options);
  assert.equal(Object.keys(JSON.parse(text).media).length,3);
  for(const id of ids) assert.ok(!text.includes(id));
  const newIds = ids.map(()=>crypto.randomUUID());
  const progress = [];
  const result = await preparePortableCanvas(text,[],async(file,type)=>({asset_id:newIds[Number(await file.text())],asset_type:type}),
    undefined, (done,total) => progress.push([done,total]));
  assert.deepEqual(progress, [[0,3],[1,3],[2,3],[3,3]]);
  const restored = readCanvasDocument(serializeCanvasDocument(result.nodes)).nodes;
  assert.equal(restored[0].data.asset.asset_id,newIds[ids.indexOf(image.data.asset.asset_id)]);
  assert.equal(result.queues[0].length,2);
  assert.equal(result.queues[0].at(-1).assetId,restored[0].data.asset.asset_id);
  assert.equal(restored[1].data.asset.asset_id,newIds[2]);
});
test('无权导出的媒体不写入文件，上传失败不返回半成品',async()=>{
  const omitted = await exportPortableCanvas(nodes,'测试',{...options,canExportAsset:async()=>false});
  assert.deepEqual(JSON.parse(omitted).media,{});
  const text = await exportPortableCanvas(nodes,'测试',options);
  await assert.rejects(preparePortableCanvas(text,[],async()=>{throw new Error('上传失败')}),/上传失败/);
});
import { appendPortableHistory } from '../src/components/canvas/CanvasPortableFile.js';
test('导入只续写已确认前缀，拒绝覆盖不一致的记录', async () => {
  const queue = [{assetId:'a'}, {assetId:'b'}];
  const conflict = Object.assign(new Error('冲突'), {code:'OUTPUT_VERSION_CONFLICT'});
  const read = async () => ({outputVersion:1,currentResultId:'r',batches:[{outputs:[{resultId:'r',assetId:'a'}]}]});
  const writes = [];
  const append = async (value, version) => {
    if (!version) throw conflict;
    writes.push([value.assetId, version]);
    return version + 1;
  };
  const progress = [];
  await appendPortableHistory(queue, append, read, count => progress.push(count));
  assert.deepEqual(progress, [1,2]);
  assert.deepEqual(await appendPortableHistory(queue.slice(0,1), append, read), await read());
  await assert.rejects(appendPortableHistory(queue.slice(1), append, read), /冲突/);
  assert.deepEqual(writes, [['b',1]]);
});
test('已有选中视频乙时只补甲，再选回乙，重复核对不重复写入', async () => {
  const queue = [{assetId:'a'}, {assetId:'b'}];
  const state = {outputVersion:1, currentResultId:'乙', batches:[{outputs:[{assetId:'b',resultId:'乙'}]}]};
  const calls = [];
  const restore = () => appendPortableHistory(queue, async (item, version) => {
    calls.push([item.assetId,version]);
    state.batches.push({outputs:[{...item,resultId:'甲'}]});
    state.currentResultId = '甲';
    return ++state.outputVersion;
  }, async () => state, undefined, state.outputVersion, undefined, async (id, version) => {
    calls.push([id,version]);
    state.currentResultId = id;
    state.outputVersion++;
    return state;
  });
  assert.equal((await restore()).currentResultId,'乙');
  assert.equal((await restore()).batches.length,2);
  assert.deepEqual(calls,[['a',1],['乙',2]]);
});
test('保存时已有结果，首次写入前核对，避免先提交版本零', async () => {
  const state = {outputVersion:1,currentResultId:'r',batches:[{outputs:[{resultId:'r',assetId:'a'}]}]};
  const writes = [];
  const restore = ids => appendPortableHistory(ids.map(assetId => ({assetId})), async (value, version) => {
    writes.push([value.assetId, version]);
    return version + 1;
  }, async () => state, undefined, 1);
  assert.equal(await restore(['a']), state);
  await restore(['a','b']);
  await assert.rejects(restore(['b']), /停止导入/);
  assert.deepEqual(writes, [['b',1]]);
});
