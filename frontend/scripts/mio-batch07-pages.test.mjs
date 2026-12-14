import test from 'node:test';
import assert from 'node:assert/strict';
import { createOverviewPageController } from '../src/utils/projectOverviewPageController.js';
test('每次最多10条，分类独立且并发去重，续页失败保留已读数据', async () => {
 let state, finish; const calls=[];
 const c=createOverviewPageController({projectId:'p',episodeId:'e',onChange:s=>{state=s;},readPage:args=>{calls.push(args);return new Promise(r=>{finish=r;});}});
 const first=c.read('audio'); await c.read('audio'); assert.equal(calls.length,1);assert.equal(calls[0].limit,10);
 finish({items:[{id:'a'}],nextCursor:'next'});await first;
 const second=c.read('audio','next');finish({items:Array.from({length:11},(_,i)=>({id:String(i)})),nextCursor:null});await second;
 assert.equal(state.audio.items[0].id,'a');assert.equal(state.audio.cursor,'next');assert.ok(state.audio.error);
 c.dispose();
});
test('切换项目后取消请求，迟到结果不回填；分镜带分集过滤', async () => {
 let state, finish, args;
 const c=createOverviewPageController({projectId:'p',episodeId:'e',onChange:s=>{state=s;},readPage:a=>{args=a;return new Promise(r=>{finish=r;});}});
 const task=c.read('storyboards');assert.equal(args.episodeId,'e');c.dispose();assert.equal(args.signal.aborted,true);
 finish({items:[{id:'s',episode_id:'e'}],nextCursor:null});await task;assert.equal(state.storyboards.loading,true);
});
test('游标重复和跨分集条目报错，不接受假空列表成功', async () => {
 let state, n=0;
 const c=createOverviewPageController({projectId:'p',episodeId:'e',onChange:s=>{state=s;},readPage:async()=>++n===1?{items:[{id:'s',episode_id:'other'}],nextCursor:null}:{items:[],nextCursor:'x'}});
 await c.read('storyboards');assert.ok(state.storyboards.error);
 await c.read('audio');await c.read('audio','x');assert.match(state.audio.error,/游标/);c.dispose();
});
