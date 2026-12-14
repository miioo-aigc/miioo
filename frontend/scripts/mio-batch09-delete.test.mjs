import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../src/pages/SubjectPage.jsx',import.meta.url),'utf8');
const start=page.indexOf('  const handleCandidateDelete = async (imageId) => {');
const end=page.indexOf('  if (!char) return null;',start);
const source=page.slice(start,end);
test('候选删除成功才移除，删除定稿清封面，失败保留列表',async()=>{
 for(const outcome of ['success','failure','stale']) {
  let current=true, images=[{id:'candidate',assetId:'asset',settled:true}],closed=false;const covers=[],calls=[];
  const env={candidateDeleteRef:{current:false},isSaveCurrent:()=>current,generatedImages:images,projectId:'p',char:{id:'s'},
   beginManualPrimary:()=>null,apiDeleteSubjectImage:async(...args)=>{calls.push(args);if(outcome==='failure')throw Error('失败');if(outcome==='stale')current=false;},
   deletedAssetIdsRef:{current:new Set()},setGeneratedImages:fn=>{images=fn(images);},setPrimaryImageUrl(){},setPrimaryImageId(){},
   onCoverChange:value=>covers.push(value),setMediaDetailOpen:()=>{closed=true;},showToast(){}};
  const run=new Function(...Object.keys(env),source+';return handleCandidateDelete;')(...Object.values(env));
  await run('candidate');assert.deepEqual(calls,[['p','s','candidate']]);
  assert.equal(images.length,outcome==='success'?0:1);assert.equal(closed,outcome==='success');assert.equal(covers.length,outcome==='success'?1:0);
  assert.equal(env.candidateDeleteRef.current,false);
 }
});
