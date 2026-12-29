import test from 'node:test';
import { paintShareFrame } from '../src/components/canvas/ShareMediaQueue.js';

test('首帧只保留缩略画面，后续视频尺寸更新不会替换图片节点', () => {
  const video = { videoWidth:3840, videoHeight:2160 };
  let args;
  const canvas = { getContext: () => ({ drawImage: (...values) => { args = values; } }) };
  paintShareFrame(canvas, video);
  assert.deepEqual(args, [video, 0, 0, 720, 405]);
  const image = { id:'img', data:{ mediaType:'image', mediaSize:{ width:320, height:180 } } };
  let nodes = [image, ...Array.from({length:40}, (_,i) => ({ id:i, data:{mediaType:'video',mediaSize:{width:240,height:240}} }))];
  for (let i=39; i>=0; i--) nodes = resizeSharedNode(nodes,i,3840,2160);
  assert.equal(nodes[0],image);
  assert.ok(nodes.slice(1).every(n => n.data.mediaSize.width > 240));
});
import assert from 'node:assert/strict';
import { createShareQueue, resizeSharedNode } from '../src/components/canvas/ShareMediaQueue.js';

test('分享页排队、取消与重复完成不丢失后续请求', () => {
  const queue = createShareQueue(2);
  const seen = [];
  const jobs = Array.from({length: 40}, (_, i) => queue(() => seen.push(i)));
  assert.deepEqual(seen, [0,1]);
  jobs[2](); jobs[1](); jobs[1]();
  assert.deepEqual(seen, [0,1,3]);
  jobs.forEach(done => done());
  assert.equal(seen.length, 39);
  assert.equal(seen.at(-1), 39);
});

test('迟到的横竖屏尺寸同步更新卡片及画布宽度，无效尺寸不覆盖', () => {
  for (const mediaType of ['image', 'video']) {
    let nodes = [{id:'n', data:{mediaType, mediaSize:{width:240,height:240}}}];
    for (const [w,h] of [[1920,1080],[720,1280]]) {
      nodes = resizeSharedNode(nodes, 'n', w,h);
      const { width, height } = nodes[0].data.mediaSize;
      assert.equal(nodes[0].style.width, width);
      assert.ok(Math.abs((width-2)/(height-2)-w/h)<1e-6);
      assert.equal(resizeSharedNode(nodes,'n',0,0),nodes);
    }
  }
});
