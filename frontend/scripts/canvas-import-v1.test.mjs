import test from 'node:test';
import assert from 'node:assert/strict';
import {canvasImportItems,mapCanvasImportReceipt} from '../src/utils/CanvasAssetImportContract.js';
import {createAssetWriteJournal} from '../src/utils/assetWriteJournal.js';
const items=canvasImportItems([{type:'history',historyId:'h',assetId:'a'},{type:'libraryItem',libraryItemId:'l',assetId:'a'}]);
test('同一原件的不同逻辑条目分别导入，按输入顺序核对回执',()=>{
 const data={projectId:'p',canvasId:'c',inputToNode:[{...items[1],nodeId:'b'},{...items[0],nodeId:'a'}]};
 assert.deepEqual(mapCanvasImportReceipt(data,items).input_to_node.map(r=>r.node_id),['a','b']);
 data.inputToNode[0].nodeId='a';assert.throws(()=>mapCanvasImportReceipt(data,items));
 assert.throws(()=>canvasImportItems([items[0],items[0]]));
});
test('响应丢失按原编号查回，子集导入不重放整批',async()=>{
 let count=0;const write=createAssetWriteJournal({uuid:()=>String(++count)});const path='/v1/canvas-project-imports';const seen=[];
 const submit=async(body,key)=>{seen.push(key);if(seen.length===1)throw Error('断网');return {project_id:'p',canvas_id:'c'};};
 await assert.rejects(write(path,{items},submit));await write(path,{items:items.slice(0,1)},submit);await write(path,{items},submit);await write(path,{items},submit);
 assert.deepEqual(seen,['1','2','1','3']);
});
