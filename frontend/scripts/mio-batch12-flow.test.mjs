import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source=readFileSync(new URL('../src/hooks/useShotMediaGeneration.js',import.meta.url),'utf8').replace(/^import .*;$/gm,'').replace('export default ','');
function fixture({read,save,submit,targets}={}) {
 const tasks=[];const calls=[];const submissions=[];let current=true;let sequence=0;
 const deps={useRef:value=>({current:value}),crypto:{randomUUID:()=> 'request-'+(++sequence)},
 submitShotMediaGeneration:async(...args)=>{calls.push('submit');submissions.push(args[4]);const raw={id:'task-'+sequence};args[5]?.(raw);return submit?submit():raw;},
 readShotMediaGeneration:async(...args)=>read?read(...args):({status:'completed',results:[{id:'candidate',url:'url'}]}),
 recoverShotMediaSubmission:async()=>null,apiUpdateStoryboardCreationForm:async()=>{calls.push('save');if(save)await save();},
 listStoryboardV1:async()=>targets||[{id:'shot'}],normalizeStoryboardList:x=>x,
 addPendingTask:(_p,t)=>{const i=tasks.findIndex(item=>item.taskId===t.taskId);if(i<0)tasks.push(t);else tasks[i]=t;},removePendingTask:(_p,id)=>{for(let i=tasks.length-1;i>=0;i--)if(tasks[i].taskId===id)tasks.splice(i,1);},
 getPendingTasks:()=>tasks,assertPendingTaskStorageReady:()=>{}};
 const hook=new Function(...Object.keys(deps),source+';return useShotMediaGeneration;')(...Object.values(deps));
 const ref=value=>({current:value});
 const api=hook({projectId:'p',ownerId:'u',episodeId:'e',captureGenerationScope:()=>()=>current,shotsRef:ref([]),imageFormStateRef:ref({}),videoFormStateRef:ref({}),creationFormSaveTimersRef:ref(new Map()),creationFormSaveQueuesRef:ref(new Map()),storyboardSaveQueuesRef:ref(new Map()),
 beginMediaTask:()=>()=>{},addPendingCandidate:()=> 'pending',bindPendingCandidate(){},removePendingCandidate(){},applyMediaTaskResults:async()=>{calls.push('apply');},showToast(){},setGeneratingImages(){},setGeneratingVideos(){}});
 return{api,tasks,calls,submissions,leave:()=>{current=false}};
}
test('保存输入后提交，成功只读回候选并清任务',async()=>{const h=fixture();const result=await h.api.runShotMedia('image',{id:'shot'},{});assert.equal(result.id,'candidate');assert.deepEqual(h.calls,['save','submit','apply']);assert.equal(h.tasks.length,0);});
test('旧unknown不阻拦新点击，每次请求身份独立且旧记录保留',async()=>{
 const h=fixture({read:()=>({status:'unknown',results:[]})});
 await assert.rejects(h.api.runShotMedia('image',{id:'shot'},{}),/尚未确认/);
 await assert.rejects(h.api.runShotMedia('image',{id:'shot'},{}),/尚未确认/);
 assert.equal(h.calls.filter(x=>x==='submit').length,2);
 assert.notEqual(h.submissions[0].submissionKey,h.submissions[1].submissionKey);
 assert.equal(h.tasks.length,2);
});
test('保存失败不提交生成且移除未提交占位',async()=>{const h=fixture({save:()=>{throw new Error('保存失败')}});await assert.rejects(h.api.runShotMedia('image',{id:'shot'},{}),/保存失败/);assert.deepEqual(h.calls,['save']);assert.equal(h.tasks.length,0);});
test('批量覆盖未滚动加载的完整镜头，不自动跳过有候选但无定稿的镜头',async()=>{const targets=Array.from({length:12},(_,i)=>({id:'s'+i}));const h=fixture({targets});await h.api.startBatchGenImages({only_undrafted:true});assert.equal(h.calls.filter(x=>x==='submit').length,12);});
test('离开分集后保存回执不再提交生成',async()=>{let h;h=fixture({save:()=>h.leave()});await assert.rejects(h.api.runShotMedia('image',{id:'shot'},{}),/已离开/);assert.equal(h.calls.includes('submit'),false);});

test('历史任务不阻拦或被新任务删除',async()=>{
 const h=fixture();h.tasks.push({taskId:'old',shotId:'shot',ownerId:'u',type:'video'});
 await h.api.runShotMedia('video',{id:'shot'},{});
 assert.equal(h.tasks.length,1);assert.equal(h.tasks[0].taskId,'old');
 assert.equal(h.calls.filter(x=>x==='submit').length,1);
});
test('当前一次提交未结束时仍拦截连点',async()=>{
 let release;const waiting=new Promise(resolve=>{release=resolve;});
 const h=fixture({save:()=>waiting});const first=h.api.runShotMedia('video',{id:'shot'},{});
 await assert.rejects(h.api.runShotMedia('video',{id:'shot'},{}),/请勿重复提交/);
 release();await first;assert.equal(h.calls.filter(x=>x==='submit').length,1);
});

test('同批两个镜头在首个结果未落盘前均提交，占位同时建立',async()=>{
 let release;const gate=new Promise(resolve=>{release=resolve;});let reading=0;
 const h=fixture({targets:[{id:'a'},{id:'b'}],read:async()=>{reading++;await gate;return{status:'completed',results:[{id:'candidate',url:'url'}]};}});
 const batch=h.api.startBatchGenVideos({});
 for(let i=0;i<40;i++)await Promise.resolve();
 assert.equal(h.calls.filter(x=>x==='submit').length,2);assert.equal(reading,2);
 release();await batch;assert.equal(h.api.getActiveBatches().length,0);
});
test('重叠批次同镜头分别受理且第一批结束不清第二批状态',async()=>{
 let release;const gate=new Promise(resolve=>{release=resolve;});
 const h=fixture({read:async()=>{await gate;return{status:'completed',results:[{id:'candidate',url:'url'}]};}});
 const a=h.api.startBatchGenImages({});
 for(let i=0;i<30;i++)await Promise.resolve();
 const b=h.api.startBatchGenImages({});
 for(let i=0;i<50;i++)await Promise.resolve();
 assert.equal(h.calls.filter(x=>x==='submit').length,2);assert.equal(h.api.getActiveBatches().length,2);
 assert.notEqual(h.submissions[0].submissionKey,h.submissions[1].submissionKey);
 release();await Promise.all([a,b]);assert.equal(h.api.getActiveBatches().length,0);
});
