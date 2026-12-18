import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvasSaveSession } from '../src/components/canvas/CanvasSaveSession.js';
for (const changed of [true,false]) test(changed ? '远端有改动不覆盖' : '版本推进内容不变只重试一次',async()=>{
  const calls=[];
  const session=createCanvasSaveSession(async (_,b)=>{
    calls.push(b);
    if(calls.length===1) throw Object.assign(new Error('冲突'),{status:409});
    return {revision:226};
  },()=>String(calls.length),{current:()=>true,project:d=>d,read:async()=>({id:'c',revision:225,document:{y:2,x:changed?3:1}})});
  session.remember('c',{x:1,y:2});
  const save=session.save('c',224,{x:5,y:2});
  if(changed){await assert.rejects(save,/冲突/);assert.equal(calls.length,1);return;}
  assert.equal((await save).revision,226);
  assert.deepEqual(calls.map(c=>c.baseRevision),[224,225]);
  assert.notEqual(calls[0].clientSaveId,calls[1].clientSaveId);
});

for (const scenario of ['视口变化','内容已保存','其他节点变化']) test('版本472冲突：'+scenario,async()=>{
  const base={records:[{id:'a',x:0},{id:'b',x:0}],viewport:{x:0,y:0,zoom:1},businessBindings:[]};
  const local={...base,records:[{id:'a',x:20},base.records[1]]};
  const remote=scenario==='内容已保存'?local:structuredClone(base);
  if(scenario==='视口变化')remote.viewport.x=30;
  if(scenario==='其他节点变化')remote.records[1].x=50;
  const calls=[];
  const session=createCanvasSaveSession(async(_,body)=>{
    calls.push(body.baseRevision);
    if(body.baseRevision===472)throw Object.assign(new Error('冲突'),{status:409,code:'REVISION_CONFLICT'});
    return {revision:body.baseRevision+1};
  },()=>String(calls.length),{current:()=>true,project:d=>d,read:async()=>({id:'c',revision:473,document:remote})});
  session.remember('c',base);
  const save=session.save('c',472,local);
  if(scenario==='其他节点变化'){await assert.rejects(save,/冲突/);assert.deepEqual(calls,[472]);return;}
  const result=await save;
  assert.equal(result.revision,scenario==='内容已保存'?473:474);
  await session.save('c',472,base);
  assert.equal(calls.at(-1),result.revision);
});


test('双端独立修改合并，同正文以已落盘为准，后续保存不丢远端修改',async()=>{
  const base={records:[{id:'a',x:1,props:{content:'旧'}},{id:'b',props:{label:'旧'}}],businessBindings:[],viewport:{zoom:1}};
  const remote=structuredClone(base),local=structuredClone(base);
  remote.records[0].props.content='远端';remote.records[1].props.label='新';
  local.records[0].x=5;local.records[0].props.content='本地';
  let applied;
  const session=createCanvasSaveSession(async(_,body)=>{
    if(body.baseRevision===1)throw Object.assign(new Error('冲突'),{status:409});
    assert.equal(body.document.records[0].x,5);assert.equal(body.document.records[0].props.content,'远端');
    assert.equal(body.document.records[1].props.label,'新');return {revision:body.baseRevision+1};
  },()=>crypto.randomUUID(),{current:()=>true,project:d=>d,read:async()=>({id:'c',revision:2,document:remote}),reconcile:d=>{applied=d;}});
  session.remember('c',base);await session.save('c',1,local);await session.save('c',3,applied);
});
