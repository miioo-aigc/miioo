import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const code = await readFile(new URL('../src/components/canvas/CanvasSelectionPersistence.js',import.meta.url),'utf8');
const {saveCanvasSelection:save}=await import('data:text/javascript,'+encodeURIComponent(code.replace(/^import .*;/m,'')));
const node={id:'n',data:{nodeResults:{batches:[{results:[{id:'local',assetId:'a'}]}]}}};
const server={outputVersion:3,currentResultId:'old',batches:[{outputs:[{resultId:'real',assetId:'a'}]}]};
test('选择使用服务端结果编号并携带当前版本',async()=>{
 const res=await save('c',node,'local',()=>true,async(c,n,body)=>{
   if(!body)return server;
   assert.deepEqual(body,{resultId:'real',expectedOutputVersion:3});
   return {currentResultId:'real',outputVersion:4};
 });assert.equal(res.outputVersion,4);
});
test('同原件对应多条结果时不猜测归属',async()=>{
 let calls=0;await assert.rejects(save('c',node,'local',()=>true,async()=>{calls++;return {...server,batches:[...server.batches,{outputs:[{resultId:'alt',assetId:'a'}]}]};}),/唯一/);assert.equal(calls,1);
});
test('读取期间切换画布不提交',async()=>{let active=true;let calls=0;assert.equal(await save('c',node,'local',()=>active,async()=>{calls++;active=false;return server;}),null);assert.equal(calls,1);});

test('编号相同但原件不同不允许误切换',async()=>{let calls=0;await assert.rejects(save('c',node,'local',()=>true,async()=>{calls++;return {...server,batches:[{outputs:[{resultId:'local',assetId:'other'}]}]};}),/不匹配/);assert.equal(calls,1);});
