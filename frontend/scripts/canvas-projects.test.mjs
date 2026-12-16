import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

function setup(replies, name = 'CanvasProjects') {
  const calls = [];
  const source = readFileSync(new URL('../src/api/' + name + '.js', import.meta.url), 'utf8')
    .replace(/^import .*;$/gm, '').replaceAll('import.meta.env.VITE_API_BASE_URL', "''").replace(/export /g, '');
  const names = [...source.matchAll(/function (api\w+)\(/g)].map(match => match[1]);
  const api = runInNewContext(source + '\n({' + names.join(',') + '})', {
    URLSearchParams, crypto: globalThis.crypto, getAuthSessionGeneration: () => 1,
    authFetch: async (url, options) => {
      calls.push({ url, method: options.method, body: options.body && JSON.parse(options.body) });
      const data = replies.shift();
      if (data instanceof Error) throw data;
      return { ok: true, json: async () => data };
    },
  });
  return { api, calls };
}

test('原子创建项目与首张画布，不发送风格字段', async () => {
  const {api,calls} = setup([{ projectId:'p',firstCanvasId:'c' }]);
  assert.equal((await api.apiCreateCanvasProject()).first_canvas_id,'c');
  assert.equal(calls[0].url,'/api/v1/canvas-projects');
  assert.deepEqual(Object.keys(calls[0].body).sort(),['name','requestId']);
});
test('断网及首张画布缺失均不重复创建',async()=>{
  for(const reply of [new Error('断网'),{projectId:'p'}]) {
    const {api,calls}=setup([reply]); await assert.rejects(api.apiCreateCanvasProject()); assert.equal(calls.length,1);
  }
});
test('跨页去重且透传游标',async()=>{
  const {api,calls}=setup([{items:[{id:'a'}],nextCursor:'a+b'},{items:[{id:'a'},{id:'b'}]}]);
  assert.equal((await api.apiListCanvasProjects()).length,2); assert.match(calls[1].url,/cursor=a%2Bb/);
});
test('拒绝重复游标、异常格式，离页停止读取', async()=>{
  const page={items:[],nextCursor:'a'};
  for(const data of [[page,page],[{}]]) await assert.rejects(setup(data).api.apiListCanvasProjects());
  const {api,calls}=setup([page]); await api.apiListCanvasProjects({isCurrent:()=>!calls.length}); assert.equal(calls.length,1);
});
test('只打开当前项目的默认画布',async()=>{
  const {api}=setup([{id:'p',defaultCanvasId:'c'},{id:'b',defaultCanvasId:'c'}]);
  assert.equal(await api.apiGetCanvasProjectEntry('p'),'c'); await assert.rejects(api.apiGetCanvasProjectEntry('p'));
});
test('画布保存仅提交文档及版本，拒绝未推进的版本',async()=>{
  const item={id:'c',projectId:'p',revision:2};const {api,calls}=setup([item,item],'canvas');
  const result=await api.apiUpdateCanvasDocument('c',{baseRevision:1,document:{},clientSavedAt:'x'});
  assert.equal(result.project_id,'p');assert.deepEqual(Object.keys(calls[0].body).sort(),['baseRevision','document','requestId']);
  await assert.rejects(api.apiUpdateCanvasDocument('c',{baseRevision:2,title:'新标题'}));
});
test('分享开启与关闭使用同一接口并核对实际状态',async()=>{
  const {api,calls}=setup([{enabled:true,token:'t'},{enabled:false,token:null}],'canvas');
  assert.equal((await api.apiEnableCanvasShare('c')).share_token,'t');
  assert.equal((await api.apiDisableCanvasShare('c')).share_enabled,false);
  assert.ok(calls.every(c=>c.method==='PUT' && c.url==='/api/v1/canvases/c/share'));
});

test('私有媒体解析按画布与身份匹配，未授权项不回填地址', async () => {
  const {api,calls}=setup([{assets:[{assetId:'a',available:false,previewUrl:'private'},{assetId:'b',available:true,contentType:'video/mp4',playbackUrl:'preview'}]}],'canvas');
  const result=await api.apiResolveCanvasAssetViews('c',['b','a','b']);
  assert.deepEqual(calls[0].body,{canvasId:'c',assetIds:['b','a']});
  assert.equal(result.items[0].preview_url,'preview');
  assert.equal(result.items[1].preview_url,undefined);
});
test('四类任务保留零版本，拒绝跨节点响应', async () => {
  for(const operation of ['image.generate','text.generate','audio.generate','video.generate']) {
    const item={executionId:'e',operation,nodeId:'n',canvasId:'c'};
    const {api,calls}=setup([item,{...item,nodeId:'other'}],'canvas');
    const args={operation,nodeId:'n',baseRevision:0,expectedOutputVersion:0,parameters:{}};
    assert.equal((await api.apiSubmitCanvasExecution('c',args)).executionId,'e');
    assert.equal(calls[0].body.expectedOutputVersion,0);
    await assert.rejects(api.apiSubmitCanvasExecution('c',args),/不匹配/);
  }
});
