import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/api/DramaStoryboards.js', import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replaceAll('export ', '');
const shot = { id: 's', projectId: 'p', episodeId: 'e', setId: 'set', revision: 3 };
const set = { id: 'set', projectId: 'p', episodeId: 'e', revision: 5 };
const candidate = { id: 'a', shotId: 's', assetId: 'asset', mediaType: 'image' };
function setup(request) {
 const calls=[]; const record={requestId:'original'};
 const env={requestJson:async(...args)=>{calls.push(args);return request(...args);},getAuthSessionGeneration:()=>1,assertAuthSessionGeneration(){},crypto:{randomUUID:()=> 'stable'},runProjectWrite:async(_s,_i,execute)=>execute(record,()=>{})};
 return {calls,api:new Function(...Object.keys(env),source+';return {readStoryboardVersion,reorderDramaShots,copyDramaShotWithCandidates};')(...Object.values(env))};
}
test('拒绝跨项目、跨版本及重复镜头',async()=>{
 for(const shots of [[{...shot,projectId:'other'}],[{...shot,setId:'old'}],[shot,shot]]) await assert.rejects(setup(async()=>({set,shots})).api.readStoryboardVersion('p','e'));
});
test('排序需要完整排列并使用版本修订',async()=>{
 const h=setup(async()=>({set,shots:[shot]}));
 await assert.rejects(h.api.reorderDramaShots('p','e',[]));
 await h.api.reorderDramaShots('p','e',['s']);
 assert.equal(h.calls.at(-1)[1].body.baseRevision,5);
});
test('候选回执丢失重试恢复原副本及原登记请求',async()=>{
 let lost=true;let saved=false;
 const h=setup(async(url,options)=>{
  if(url.endsWith('/storyboard'))return{set,shots:[shot]};
  if(url.endsWith('/copies'))return{...shot,id:'copy',revision:1};
  if(url.endsWith('/s/candidates'))return{revision:3,items:[candidate]};
  if(options?.method==='POST'){saved=true;if(lost){lost=false;throw new Error('回执丢失');}return{...candidate,id:'new',shotId:'copy',revision:2};}
  return{revision:saved?2:1,items:saved?[{...candidate,id:'new',shotId:'copy'}]:[]};
 });
 await assert.rejects(h.api.copyDramaShotWithCandidates('p','e','s'),/回执丢失/);
 assert.equal((await h.api.copyDramaShotWithCandidates('p','e','s')).candidates.length,1);
 assert.equal(h.calls.filter(([url])=>url.endsWith('/copies')).length,1);
 const posts=h.calls.filter(([url,options])=>url.endsWith('/copy/candidates')&&options?.method==='POST');
 assert.deepEqual(posts[0][1].body,posts[1][1].body);
});
