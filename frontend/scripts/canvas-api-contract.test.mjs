import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { getResponseErrorCode, throwResponseError } from '../src/api/error.js';

const source = readFileSync(new URL('../src/api/canvas.js', import.meta.url), 'utf8')
  .replace(/^import .*;\n/gm, '')
  .replace('import.meta.env.VITE_API_BASE_URL', '"https://api.example.test"')
  .replace(/export /g, '');

const id='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const doc={id,projectId:other,revision:1,document:{records:[]}};
function setup(...responses) {
 const calls=[];let session=1;
 const request=kind=>async(url,opts)=>{
   const call={kind,path:new URL(url).pathname,query:new URL(url).searchParams,method:opts.method||'GET',body:opts.body?JSON.parse(opts.body):undefined,opts};calls.push(call);
   const reply=responses.shift(); if(!reply)throw Error('意外请求 '+url);
   const data=typeof reply==='function'?await reply(call):reply;
   return new Response(JSON.stringify(data),{status:data.httpStatus||200,headers:{'Content-Type':'application/json'}});
 };
 const names=Array.from(source.matchAll(/(?:function|const) (api\w+)/g),m=>m[1]);
 const api=runInNewContext(source+'\n({'+names.join(',')+'})',{authFetch:request('auth'),fetch:request('public'),throwResponseError,getResponseErrorCode,URLSearchParams,crypto:globalThis.crypto,getAuthSessionGeneration:()=>session,setTimeout});
 return {calls,api,switchUser:()=>session++};
}
test('解析去重、保持顺序、失效地址不泄露',async()=>{
 const {api,calls}=setup({assets:[{assetId:other,available:false,originalUrl:'private'},{assetId:id,available:true,originalUrl:'x',contentType:'image/png'}]});
 const out=await api.apiResolveCanvasAssetViews('c',[id,id,other]);assert.deepEqual(calls[0].body,{canvasId:'c',assetIds:[id,other]});assert.equal(out.items[0].asset_id,id);assert.equal(out.items[1].original_url,undefined);
});
test('认证素材独立身份及合计上限',async()=>{
 const {api,calls}=setup({assets:[],materials:[{materialId:id,available:true,previewUnavailable:true}]});const out=await api.apiResolveCanvasAssetViews('c',[],{liveMaterialAssetIds:[id,id]});assert.deepEqual(calls[0].body.materialIds,[id]);assert.equal(out.live_material_items[0].can_preview,false);
 assert.throws(()=>api.apiResolveCanvasAssetViews('c',Array.from({length:200},(_,i)=>String(i)),{liveMaterialAssetIds:[id]}));
});
test('解析响应只保留合法的非负过期时间',async()=>{
 const cases=[[60,60],[0,0],['120',120],['15.5',15.5],[null,undefined],[undefined,undefined],['',undefined],['   ',undefined],[-1,undefined],['-5',undefined],['abc',undefined],[NaN,undefined],[Infinity,undefined],[false,undefined],[true,undefined],[[],undefined],[{},undefined]];
 for(const [expiresIn,expected] of cases){
  const {api}=setup({assets:[{assetId:id,available:true,originalUrl:'https://example.test/a.png',expiresIn}]});
  const item=(await api.apiResolveCanvasAssetViews('c',[id])).items[0];
  assert.equal(item.expires_in,expected,`expiresIn=${String(expiresIn)}`);
  assert.equal(Object.hasOwn(item,'expires_in'),expected!==undefined);
 }
});
test('列表只读指定项目，拒绝跨项目及重复游标',async()=>{
 const {api,calls}=setup({items:[doc],nextCursor:'a+b'},{items:[]},{items:[doc]});assert.equal((await api.apiListCanvasDocuments({projectId:other})).total,1);assert.equal(calls[1].query.get('cursor'),'a+b');await assert.rejects(api.apiListCanvasDocuments({projectId:id}));await assert.rejects(setup({items:[],nextCursor:'x'},{items:[],nextCursor:'x'}).api.apiListCanvasDocuments({projectId:id}));
});
test('保存仅提交允许字段，保留原请求号和零版本',async()=>{
 const {api,calls}=setup(doc);await api.apiUpdateCanvasDocument(id,{baseRevision:0,clientSaveId:id,title:'画布',projectId:other});assert.deepEqual(calls[0].body,{baseRevision:0,title:'画布',requestId:id});assert.equal(calls[0].method,'PATCH');
});
test('执行查询、恢复、取消校验任务并透传取消信号',async()=>{
 const task={executionId:id,nodeId:'n',canvasId:other};const {api,calls}=setup({items:[task]},task,task,task);const signal=new AbortController().signal;await api.apiGetCanvasRuns(other,{signal});await api.apiGetCanvasRun(other,id,{signal});await api.apiRecoverCanvasRun(other,id,{signal});await api.apiCancelCanvasRun(other,id,{signal});assert.ok(calls.every(c=>c.opts.signal===signal));assert.deepEqual(calls.map(c=>c.method),['GET','GET','POST','POST']);assert.ok(calls[2].path.endsWith('/recover'));assert.ok(calls[3].path.endsWith('/cancel'));assert.notEqual(calls[2].body.requestId,calls[3].body.requestId);
});
test('分享开关使用正式路径，归档有请求号',async()=>{
 const off={enabled:false,token:null};const {api,calls}=setup(off,{enabled:true,token:'t'},off,{id,archivedAt:'2026-12-21'});await api.apiGetCanvasShareStatus(id);await api.apiEnableCanvasShare(id);await api.apiDisableCanvasShare(id);await api.apiArchiveCanvasDocument(id);assert.deepEqual(calls.map(c=>c.method),['GET','PUT','PUT','DELETE']);assert.ok(calls.every(c=>c.path.startsWith('/api/v1/canvases/'+id)));assert.ok(calls[3].body.requestId);
});
test('永久删除必须由后端确认相同的画布',async()=>{
 const {api,calls}=setup({id,purged:true},{id:other,purged:true},{id,purged:false});
 await api.apiPurgeCanvasDocument(id);
 assert.equal(calls[0].path,'/api/v1/canvases/'+id+'/purge');
 await assert.rejects(api.apiPurgeCanvasDocument(id),/未确认/);
 await assert.rejects(api.apiPurgeCanvasDocument(id),/未确认/);
});
for(const kind of ['canvasCopy','shareImport'])test(kind+'按操作编号查回，不重发',async()=>{
 const {api,calls}=setup({operationId:id},{operationId:id,kind,status:'succeeded',result:{projectId:other,canvasId:id}},doc);const value=kind==='canvasCopy'?await api.apiDuplicateCanvasDocument(other,{clientRequestId:id}):await api.apiImportSharedCanvas('token',{clientRequestId:id});assert.equal(value.id,id);assert.deepEqual(calls[0].body,{requestId:id});assert.deepEqual(calls.map(c=>c.method),['POST','GET','GET']);assert.ok(calls.every(c=>c.kind==='auth'));
});
test('匿名分享文档及媒体均不带凭证',async()=>{
 const {api,calls}=setup({document:{records:[{id:'n',type:'free-canvas-node',props:{assetId:id,nodeType:'image'}}]}},{assetId:id,url:'https://example.test/a'});const res=await api.apiGetSharedCanvas('token');assert.equal(res.assets.length,1);assert.ok(calls.every(c=>c.kind==='public'&&c.opts.credentials==='omit'));
});
test('匿名分享为合法剪辑封面签发图片资产且不覆盖节点资产编号',async()=>{
 const cover='33333333-3333-4333-8333-333333333333';
 const result='44444444-4444-4444-8444-444444444444';
 const {api,calls}=setup({document:{records:[{id:'clip',type:'free-canvas-node',props:{nodeType:'clip',assetId:id,coverAssetId:cover}}]},nodeStates:[{nodeId:'clip',currentResultId:'r',outputs:[{resultId:'r',assetId:result}]}]},
   {assetId:result,url:'https://example.test/old'}, {assetId:cover,url:'https://example.test/cover'});
 const res=await api.apiGetSharedCanvas('token');
 assert.equal(res.document.records[0].props.nodeType,'clip');
 assert.equal(res.document.records[0].props.assetId,id);
 assert.equal(res.document.records[0].props.coverAssetId,cover);
 assert.deepEqual(calls.slice(1).map(call=>call.path),['/api/v1/canvas-shares/token/assets/'+result,'/api/v1/canvas-shares/token/assets/'+cover]);
 assert.equal(res.assets.find(item=>item.asset_id===cover).media_type,'image');
});
test('冲突不覆盖当前版本，账号变化丢弃回执',async()=>{
 const {api}=setup({httpStatus:409,error:{code:'REVISION_CONFLICT',message:'冲突'}});await assert.rejects(api.apiUpdateCanvasDocument(id,{baseRevision:1,title:'a'}),e=>e.status===409||e.code==='REVISION_CONFLICT');const late=setup(()=>{late.switchUser();return doc;});await assert.rejects(late.api.apiGetCanvasDocument(id),/登录账号/);
});
test('排序按项目版本提交完整序列',async()=>{
 const {api,calls}=setup({id,canvasOrderVersion:0},{projectId:id,canvasIds:[other],canvasOrderVersion:1});await api.apiReorderCanvasDocuments({projectId:id,orderedCanvasIds:[other]});assert.equal(calls[1].body.expectedOrderVersion,0);assert.deepEqual(calls[1].body.canvasIds,[other]);assert.equal(calls[1].method,'PUT');
});
test('拒绝重复、空、模拟编号及越界项目',async()=>{
 const {api,calls}=setup();for(const orderedCanvasIds of [[],[id,id],['fake']])await assert.rejects(api.apiReorderCanvasDocuments({projectId:id,orderedCanvasIds}));assert.equal(calls.length,0);
});
test('排序队列失败后继续，取消项不派发',async()=>{
 const {api,calls}=setup({httpStatus:409,error:{code:'PROJECT_ARCHIVED'}},{id,canvasOrderVersion:2},{projectId:id,canvasIds:[other]});const args={projectId:id,orderedCanvasIds:[other]};const abort=new AbortController();const one=api.apiReorderCanvasDocuments(args);const two=api.apiReorderCanvasDocuments({...args,signal:abort.signal});abort.abort();const three=api.apiReorderCanvasDocuments(args);const result=await Promise.allSettled([one,two,three]);assert.deepEqual(result.map(r=>r.status),['rejected','rejected','fulfilled']);assert.equal(calls.length,3);
});

test('新建文本节点编辑后保存只传正文，重读能恢复且不破坏本地历史', async () => {
  const { createCanvasNode } = await import('../src/components/canvas/canvasNodeUtils.js');
  const { commitCanvasNodeOutput } = await import('../src/components/canvas/CanvasResultMutations.js');
  const { serializeCanvasDocument, readCanvasDocument } = await import('../src/components/canvas/CanvasDocument.js');
  const content = '正文第一行\n第二行';
  const node = commitCanvasNodeOutput(createCanvasNode('text', {x: 5, y: 8}, 'text-one'), {
    id:'edit', source:'edit', requestedCount:1, results:[{id:'edited', index:0, type:'text', content}],
    submittedAt:1, completedAt:1, snapshot:{source:'inline-edit'}, taskIds:[],
  });
  const document = serializeCanvasDocument([node]);
  const {api,calls} = setup(doc);
  await api.apiUpdateCanvasDocument(id, {baseRevision:0, clientSaveId:id, document});
  const sent = calls[0].body.document;
  assert.equal(sent.records[0].props.nodeResults, undefined);
  assert.equal(document.records[0].props.nodeResults.currentResultId, 'edited');
  assert.equal(readCanvasDocument({document: sent}).nodes[0].data.content, content);
});
