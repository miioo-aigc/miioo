import test from 'node:test';
import assert from 'node:assert/strict';
import {syncClips,linkClip,serializeClip} from '../src/components/canvas/ClipProject.js';
test('居中铺满的横竖素材使用铺满模式，保留普通手动位置和大小', () => {
  const manual = {version:1, mode:'manual', center_x:0.5, center_y:0.5, width:1, height:1.0205761316872428};
  const moved = {...manual, center_x:0.3, width:0.5, height:0.6};
  const segments = [manual, {...manual,width:1.2,height:1}, moved].map(visualTransform => ({type:'video',visualTransform}));
  const cover = {version:1,mode:'cover'};
  assert.deepEqual(serializeClip({segments}).segments.map(s => s.visualTransform), [cover,cover,moved]);
  assert.equal(manual.mode,'manual');
});

test('旧工程只保存具体比例，不提交比例模式', () => {
  for (const aspectMode of ['auto', 'fixed']) {
    const clip = serializeClip({aspectMode, aspectRatio:'864:496'});
    assert.equal(clip.aspectRatio, '864:496');
    assert.equal('aspectMode' in clip, false);
  }
});
const input = (id,type='video') => ({id,type,data:{asset:{asset_id:id,duration:5},content:'字幕'}});
function fixture(manual=false) {
  let nodes = [{id:'c',type:'clip',data:{}},input('a'),input('b'),input('d','audio'),input('e','text')];
  for (const source of ['b','a','d','e']) nodes=linkClip(nodes,{source,target:'c'},manual);
  return syncClips(nodes);
}
test('连接顺序与独立轨道，字幕只进素材箱',()=>{
  const project=fixture()[0].data.clip;
  assert.deepEqual(project.segments.map(s=>[s.sourceId,s.track,s.start]),[['b','V1',0],['a','V1',5],['d','A1',0]]);
  assert.equal(project.sources.length,4);
  assert.equal(fixture(true)[0].data.clip.segments.length,0);
});
test('跨轨重复片段替换只保留最早位置，字幕换版清空旧引用',()=>{
  const nodes=fixture();
  const list=nodes[0].data.clip.segments;
  list[0].start=10;
  list.push({...list[0],id:'copy',track:'V2',start:2,offset:1},
    {sourceId:'e',type:'subtitle',track:'S1',start:0,duration:3});
  nodes[2].data.asset.asset_id='new';
  nodes[4].data.content='新字幕';
  const result=syncClips(nodes)[0].data.clip.segments;
  assert.deepEqual(result.filter(s=>s.sourceId==='b').map(s=>[s.track,s.start,s.offset,s.assetId]),[['V2',2,0,'new']]);
  assert.ok(!result.some(s=>s.sourceId==='e'));
});
test('断开按轨道吸附设置补位',()=>{
  for(const snap of [true,false]) {
    const nodes=fixture();
    nodes[0].data.clip.trackSettings.V1.excludeGaps=snap;
    const p=syncClips(nodes.filter(n=>n.id!=='b'))[0].data.clip;
    assert.equal(p.segments[0].start,snap?0:5);
    assert.equal(p.sources.length,3);
  }
});
test('替换重置剪辑，已移出轨道的素材不回填',()=>{
  const nodes=fixture();
  nodes[0].data.clip.segments.splice(1,1);
  nodes[0].data.clip.segments[0].speed=2;
  for(const n of nodes.slice(1,3)) n.data.asset.asset_id+='2';
  const p=syncClips(nodes)[0].data.clip;
  assert.equal(p.segments.length,2);
  assert.equal(p.segments[0].speed,1);
  assert.equal(p.segments[0].assetId,'b2');
});
