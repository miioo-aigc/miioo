import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/api/MaterialsV1.js',import.meta.url),'utf8').replace(/^import .*;$/gm,'').replaceAll('export ','');
function setup(request,record={requestId:'stable'}) {
 const calls=[];const env={getAuthSessionGeneration:()=>1,assertAuthSessionGeneration(){},requestJson:async(...args)=>{calls.push(args);return request(...args);},runProjectWrite:async(_s,_i,execute)=>execute(record,()=>{})};
 return {calls,record,api:new Function(...Object.keys(env),source+';return {listMaterialGroups,createMaterialGroup,deleteMaterialResource,createMaterialAuthSession};')(...Object.values(env))};
}
test('素材列表真实游标分页，重复游标拒绝，不隐式同步',async()=>{
 const h=setup(async url=>url.includes('cursor=next')?{items:[{groupId:'b'}],nextCursor:null}:{items:[{groupId:'a'}],nextCursor:'next'});
 assert.equal((await h.api.listMaterialGroups({type:'real'})).length,2);assert.equal(h.calls.length,2);
 await assert.rejects(setup(async()=>({items:[],nextCursor:'repeat'})).api.listMaterialGroups());
});
test('未结算素材创建刷新只查原操作，不创建替代资源',async()=>{
 const h=setup(async url=>url.includes('/operations/')?{operationId:'op',state:'unknown'}:{operation:{operationId:'op',state:'creating'}});
 await assert.rejects(h.api.createMaterialGroup('组'));await assert.rejects(h.api.createMaterialGroup('组'));
 assert.equal(h.calls.filter(call=>call[1]?.method==='POST').length,1);assert.equal(h.calls.at(-1)[0],'/api/v1/materials/operations/op');
});
test('删除必须明确范围及修订，未指定不能默认远端删除',async()=>{
 const h=setup(async()=>({}));assert.throws(()=>h.api.deleteMaterialResource('groups','g'));assert.equal(h.calls.length,0);
 await h.api.deleteMaterialResource('items','m',{revision:3,scope:'local'});
 assert.equal(h.calls[0][1].body.scope,'local');assert.equal(h.calls[0][1].body.revision,3);
});
test('素材登记确认成功但后续实体读失败，重试只查原操作',async()=>{
 let reads=0;const record={requestId:'stable'};
 const h=setup(async(url,options)=>{
  if(options?.method==='POST')return{operation:{operationId:'op',state:'succeeded',resultLocalId:'g'}};
  if(url.includes('/operations/'))return{operationId:'op',state:'succeeded',resultLocalId:'g'};
  if(++reads===1)throw new Error('读取中断');return{groupId:'g',revision:1};
 },record);
 await assert.rejects(h.api.createMaterialGroup('组'));assert.equal((await h.api.createMaterialGroup('组')).groupId,'g');
 assert.equal(h.calls.filter(call=>call[1]?.method==='POST').length,1);
});
test('认证会话关闭重开恢复原会话，不重新创建',async()=>{
 const h=setup(async(url,options)=>options?.method?{sessionId:'session',state:'pending',launchUrl:'https://example.test/launch'}:{sessionId:'session',state:'pending'});
 await assert.rejects(h.api.createMaterialAuthSession(),error=>error.session.sessionId==='session');
 await assert.rejects(h.api.createMaterialAuthSession(),error=>error.session.sessionId==='session');
 assert.equal(h.calls.filter(call=>call[1]?.method==='POST').length,1);
});
