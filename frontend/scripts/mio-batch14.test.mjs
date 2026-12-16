import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compositionFieldsToV1, compositionFromV1 } from '../src/utils/CompositionV1Adapter.js';
test('时间线零起点、零音量、静音与分离音轨双向保存',()=>{
  const input={resolution:'1080p',aspectRatio:'16:9',timeline:[{type:'video',clip_id:'v',track:'V1',start:0,duration:4,offset:0,speed:1,has_audio:false},
    {type:'audio',clip_id:'v',track:'A2',start:0,duration:4,offset:0,volume:0,useSourceEnd:true}],trackSettings:{V1:{hidden:false,isMain:true},A2:{volume:0,excludeGaps:false}}};
  const fields=compositionFieldsToV1(input);
  assert.equal(fields.timeline[0].hasAudio,false);assert.equal(fields.timeline[0].track,0);
  assert.equal(fields.timeline[1].volume,0);assert.equal(fields.timeline[1].track,1);
  const output=compositionFromV1(fields);
  assert.equal(output.timeline[1].track,'A2');assert.equal(output.timeline[1].useSourceEnd,true);
  assert.equal(output.trackSettings.A2.excludeGaps,false);
});
test('手工构图百分比按成片像素换算并可逆，不受视口影响',()=>{
  const transform={version:1,mode:'manual',center_x:0.25,center_y:0.75,width:0.5,height:0.6};
  const fields=compositionFieldsToV1({resolution:'1080p',aspectRatio:'16:9',timeline:[{type:'image',clip_id:'i',track:'V2',start:2,duration:3,visual_transform:transform}]});
  assert.equal(fields.timeline[0].visualTransform.width,960);
  assert.equal(fields.timeline[0].visualTransform.x,-480);
  assert.deepEqual(compositionFromV1(fields).timeline[0].visual_transform,transform);
});
test('字幕位置零值、背景关闭与透明度保留，轨道上限严格检查',()=>{
  const fields=compositionFieldsToV1({timeline:[{type:'subtitle',track:'S1',start:0,duration:2,text:'内容',style:{x:0,y:0,color:'#ffffff',textOpacity:0,background:'#000000',backgroundOn:false,outlineOn:false}}]});
  const style=compositionFromV1(fields).timeline[0].style;
  assert.equal(style.x,0);assert.equal(style.y,0);assert.equal(style.textOpacity,0);assert.equal(style.backgroundOn,false);assert.equal(style.outlineOn,false);
  assert.throws(()=>compositionFieldsToV1({timeline:[{type:'image',track:'V7'}]}));
});
test('修订冲突使用已载入修订，未知提交冻结请求体且只重放原写入', async()=>{
  const text=readFileSync(new URL('../src/api/CompositionV1.js',import.meta.url),'utf8');
  let backend={id:'c',projectId:'p',episodeId:'e',revision:1,name:'旧',timeline:[],trackSettings:[]};
  const records=new Map(),calls=[];
  let fail=true;
  const request=async(path,options)=>{calls.push({path,options});if(!options)return backend;
    if(fail){fail=false;throw new TypeError('断网');} backend={...backend,...options.body,revision:2};return backend;};
  const journal=async(scope,input,execute)=>{let record=records.get(scope)||{requestId:'original'};records.set(scope,record);try{const result=await execute(record,()=>{});records.delete(scope);return result;}catch(error){throw error;}};
  const runtime=text.slice(text.indexOf('const root')).replaceAll('export ','');
  const api=new Function('requestJson','getAuthSessionGeneration','assertAuthSessionGeneration','runProjectWrite','compositionFromV1','compositionFieldsToV1',runtime+';return {readCompositionV1,updateCompositionV1};')(request,()=>1,()=>{},journal,compositionFromV1,compositionFieldsToV1);
  await api.readCompositionV1('p','c');
  await assert.rejects(api.updateCompositionV1('p','c',{name:'新',baseRevision:1}));
  backend={...backend,revision:9};
  await api.updateCompositionV1('p','c',{name:'新',baseRevision:1});
  const writes=calls.filter(item=>item.options);
  assert.equal(writes.length,2);assert.deepEqual(writes[0].options.body,writes[1].options.body);assert.equal(writes[1].options.body.baseRevision,1);
});
