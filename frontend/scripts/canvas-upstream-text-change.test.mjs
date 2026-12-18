import test from 'node:test';
import assert from 'node:assert/strict';
import {getCanvasUpstreamUpdates} from '../src/components/canvas/CanvasUpstreamUpdates.js';
test('同一结果编号下修改正文也要提醒，断开后撤销提醒',()=>{
  const source={id:'text',type:'text',data:{content:'原文',nodeResults:{currentResultId:'r'}}};
  const target={id:'image',type:'image',data:{nodeResults:{batches:[{snapshot:{inputs:[{nodeId:'text',resultId:'r',content:'原文'}]}}]}}};
  const edges=[{source:'text',target:'image'}];
  const updated=()=>getCanvasUpstreamUpdates([source,target],edges).upstreamUpdatedIds.has('image');
  assert.equal(updated(),false);source.data.content='新内容';assert.equal(updated(),true);edges.pop();assert.equal(updated(),false);
});
