import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const raw=readFileSync(new URL('../src/api/MaterialLibraryAdapter.js',import.meta.url),'utf8');
const source=raw.slice(raw.indexOf('let registrationTail')).replace('export { readMaterialOperation };','').replaceAll('export ','');
function setup(extra={}) {
 const calls=[];
 const env={readProjectWrite:()=>null,requestJson:async()=>({}),getAuthSessionGeneration:()=>1,assertAuthSessionGeneration(){},runProjectWrite:async(_s,_i,fn)=>fn({requestId:'stable'},()=>{}),
 apiUploadMediaAsset:async()=>({assetId:'a'}),apiResolveMediaAssets:async()=>({materials:[]}),listMaterialGroups:async()=>[],listGroupMaterials:async()=>[],
 readMaterialGroup:async()=>({groupId:'g',revision:4}),readMaterial:async()=>({materialId:'m',groupId:'g',sourceAssetId:'source',name:'图片',revision:3,state:'rejected',assetType:'image'}),
 readMaterialOperation(){},renameMaterialGroup(){},registerMaterial:async(...args)=>{calls.push(args);return{materialId:'replacement',state:'processing',assetType:'image'};},createMaterialGroup(){},
 deleteMaterialResource:async(...args)=>{calls.push(args);return{id:args[1],deleted:true};},
 createMaterialAuthSession(){},readMaterialAuthSession(){},refreshMaterialAuthSession(){},refreshMaterial(){},...extra};
 return{calls,api:new Function(...Object.keys(env),source+';return {deleteAsset,reauthenticate,materialView,certifySubjectFinal};')(...Object.values(env))};
}
test('删除明确提交供应商范围与当前修订，成功不读取已删除资源',async()=>{
 const h=setup();const result=await h.api.deleteAsset('m');assert.equal(result.deleted,true);
 assert.deepEqual(h.calls,[['items','m',{revision:3,scope:'upstream'}]]);
});
test('重新认证重新登记原件，不将刷新当重新审核',async()=>{
 const h=setup({readMaterial:async id=>id==='m'?{materialId:'m',groupId:'g',sourceAssetId:'source',name:'图片',state:'rejected',assetType:'image'}:{materialId:'replacement',state:'processing',assetType:'image'}});const result=await h.api.reauthenticate('m');assert.equal(result.id,'replacement');assert.equal(result.status,'processing');
 assert.deepEqual(h.calls,[['g','source','图片']]);
});
test('没有本地原件拒绝重新审核，不虚构URL或成功',async()=>{
 const h=setup({readMaterial:async()=>({materialId:'m',sourceAssetId:null})});await assert.rejects(h.api.reauthenticate('m'));assert.equal(h.calls.length,0);
});
test('角色认证冻结确切定稿原件，审核通过后仅提交materialId，不覆盖其他字段',async()=>{
 const subject={id:'s',projectId:'p',kind:'character',name:'角色',revision:4,primaryCandidateId:'c',materialId:null};
 const requests=[];
 const h=setup({requestJson:async(url,options)=>{requests.push({url,...options});if(url.endsWith('/candidates'))return{revision:4,items:[{id:'c',assetId:'source'}]};if(options?.method==='PATCH')return{...subject,materialId:'m',revision:5};return subject;},
 registerMaterial:async()=>({materialId:'m'}),readMaterial:async()=>({materialId:'m',assetType:'image',state:'active'})});
 await h.api.certifySubjectFinal('g','p','s');
 assert.deepEqual(requests.find(item=>item.method==='PATCH').body,{baseRevision:4,materialId:'m'});
});
test('认证等待中不写绑定；定稿改变时拒绝旧结果',async()=>{
 for(const scenario of ['pending','changed']){
  let reads=0,patches=0;
  const h=setup({requestJson:async(url,options)=>{if(options?.method==='PATCH')patches++;if(url.endsWith('/candidates'))return{revision:4,items:[{id:'c',assetId:'source'}]};return{id:'s',projectId:'p',kind:'character',name:'角色',revision:4,primaryCandidateId:++reads>1&&scenario==='changed'?'other':'c'};},
   registerMaterial:async()=>({materialId:'m'}),readMaterial:async()=>({materialId:'m',state:scenario==='pending'?'processing':'active',assetType:'image'}),refreshMaterial:async()=>({materialId:'m',state:'processing',assetType:'image'})});
  await assert.rejects(h.api.certifySubjectFinal('g','p','s'));assert.equal(patches,0);
 }
});
