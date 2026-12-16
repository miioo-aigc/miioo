import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/hooks/useStoryboardTaskRecovery.js',import.meta.url),'utf8');
const start=source.indexOf('    const resumeMedia =');
const end=source.indexOf('    pending.forEach',start);
test('自动恢复unknown静默保留记录，同时清理占位及运行标记',async()=>{
 const calls=[];const env={projectId:'p',episodeId:'e',ownerId:'u',isCurrent:()=>true,
 callbacks:{beginMediaTask:()=>()=>calls.push('finish'),addPendingCandidate:()=>calls.push('pending'),removePendingCandidate:()=>calls.push('remove-placeholder'),showToast:()=>calls.push('toast')},
 readShotMediaGeneration:async()=>({status:'unknown',results:[]}),
 recoverShotMediaSubmission(){throw new Error('不得重发')},addPendingTask(){throw new Error('不得改写')},removePendingTask(){calls.push('delete-record')},
 finishMediaTask(){calls.push('settled')},};
 const run=new Function(...Object.keys(env),source.slice(start,end)+';return resumeMedia;')(...Object.values(env));
 await run({taskId:'old',shotId:'s',type:'video'});
 assert.deepEqual(calls,['pending','remove-placeholder','finish']);
});
