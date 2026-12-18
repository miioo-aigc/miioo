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
  const result = await preparePortableCanvas(text,[],async(file,type)=>({asset_id:newIds[Number(await file.text())],asset_type:type}));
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
