import test from 'node:test';
import assert from 'node:assert/strict';
import { getCanvasNodeNavigator } from '../src/components/canvas/CanvasNodeNavigatorData.js';
import { CANVAS_SEARCH_TYPES, filterCanvasSearchNodes } from '../src/components/canvas/CanvasSearch.js';
import { getClipCover } from '../src/components/canvas/CanvasMediaSources.js';

test('两个入口均可筛选剪辑，保留组内结果和正确数量', () => {
  assert.deepEqual(CANVAS_SEARCH_TYPES.slice(-3).map(item => item.label), ['音频', '剪辑', '分组']);
  const clip = { id: 'clip', type: 'clip', parentId: 'group', data: { label: '剪辑预告片' } };
  const items = [...nodes, clip];
  const result = getCanvasNodeNavigator(items, '预告', 'clip');
  assert.equal(result.nodeCount, 1);
  assert.equal(result.groups[0].childNodes[0].node, clip);
  assert.deepEqual(filterCanvasSearchNodes(items, '预告', 'clip'), [clip]);
});

test('剪辑封面跳过音频，从完整节点集合读取图片、视频和无海报视频', () => {
  const asset = { posterUrl: 'poster', url: 'video' };
  const sources = [{ id: 'v', data: { asset } }, { id: 'i', data: { asset: { thumbnail_url: 'image' } } }];
  const segments = [{ type: 'audio' }];
  assert.ok(!getClipCover({ segments }, sources).cover);
  segments.push({ type: 'video', sourceId: 'v' });
  assert.equal(getClipCover({ segments }, sources).cover, 'poster');
  delete asset.posterUrl;
  assert.equal(getClipCover({ segments }, sources).media.url, 'video');
  segments.unshift({ type: 'image', sourceId: 'i' });
  assert.equal(getClipCover({ segments }, sources).cover, 'image');
  assert.ok(!getClipCover({ segments }, []).cover);
});

const nodes = [
  { id: 'group', type: 'canvasGroup', position: { x: 0, y: 0 }, data: { label: '角色' } },
  { id: 'nested', parentId: 'group', type: 'canvasGroup', position: { x: 20, y: 20 }, data: { label: '主角' } },
  { id: 'image', parentId: 'nested', type: 'image', position: { x: 0, y: 0 }, data: { label: '林默定妆' } },
  { id: 'text', parentId: 'group', type: 'text', position: { x: 0, y: 0 }, data: { label: '人物小传' } },
  { id: 'video', type: 'video', position: { x: 0, y: 0 }, data: { label: '预告片' } },
  { id: 'orphan', parentId: 'missing', type: 'audio', position: { x: 0, y: 0 }, data: { label: '环境声' } },
  { id: 'empty', type: 'canvasGroup', position: { x: 0, y: 0 }, data: { label: '空分组' } },
];

test('按真实 parentId 构建嵌套分组，顶层和孤儿节点进入未分组区域', () => {
  const result = getCanvasNodeNavigator(nodes);
  assert.equal(result.count, 7);
  assert.equal(result.totalNodeCount, 4);
  assert.equal(result.nodeCount, 4);
  assert.deepEqual(result.groups.map((group) => group.id), ['group', 'empty']);
  assert.deepEqual(result.groups[0].childNodes.map((item) => item.node.id), ['text']);
  assert.deepEqual(result.groups[0].childGroups[0].childNodes.map((item) => item.node.id), ['image']);
  assert.deepEqual(result.ungrouped.map((item) => item.node.id), ['video', 'orphan']);
});

test('组合只作为容器，不参与节点数量统计', () => {
  const countedNodes = [
    { id: 'group', type: 'canvasGroup', data: { label: '组合1' } },
    { id: 'image', parentId: 'group', type: 'image', data: { label: '图片8' } },
    { id: 'text', parentId: 'group', type: 'text', data: { label: '文本1' } },
    { id: 'video', type: 'video', data: { label: '视频1' } },
  ];
  const result = getCanvasNodeNavigator(countedNodes);
  assert.equal(result.totalNodeCount, 3);
  assert.equal(result.nodeCount, 3);
});

test('搜索命中后代时保留祖先分组，并只展示匹配节点', () => {
  const result = getCanvasNodeNavigator(nodes, '林默', 'all');
  assert.equal(result.count, 1);
  assert.equal(result.nodeCount, 1);
  assert.equal(result.groups[0].id, 'group');
  assert.equal(result.groups[0].matching, false);
  assert.equal(result.groups[0].childNodes.length, 0);
  assert.equal(result.groups[0].childGroups[0].id, 'nested');
  assert.equal(result.groups[0].childGroups[0].childNodes[0].node.id, 'image');
  assert.equal(result.groups.length, 1);
});

test('类型筛选隐藏不匹配节点和没有结果的分组', () => {
  const result = getCanvasNodeNavigator(nodes, '', 'image');
  assert.equal(result.count, 1);
  assert.equal(result.nodeCount, 1);
  assert.equal(result.groups.length, 1);
  assert.equal(result.groups[0].id, 'group');
  assert.equal(result.groups[0].childGroups[0].childNodes[0].node.id, 'image');
  assert.deepEqual(result.ungrouped, []);
});

test('分组筛选保留匹配的祖先关系，搜索可以同时约束名称与类型', () => {
  const result = getCanvasNodeNavigator(nodes, '主角', 'canvasGroup');
  assert.equal(result.count, 1);
  assert.equal(result.groups[0].id, 'group');
  assert.equal(result.groups[0].childGroups[0].id, 'nested');
  assert.equal(result.groups[0].childNodes.length, 0);
  assert.deepEqual(result.groups[0].childGroups[0].childNodes.map(({ node }) => node.id), ['image']);
  assert.equal(result.groups[0].childGroups[0].childGroups.length, 0);
  assert.equal(getCanvasNodeNavigator(nodes, '不存在的节点', 'all').count, 0);
});

test('分组筛选展开后展示组内普通节点卡片，并继续按搜索词过滤卡片', () => {
  const allGroupChildren = getCanvasNodeNavigator(nodes, '', 'canvasGroup');
  assert.equal(allGroupChildren.nodeCount, 2);
  assert.deepEqual(allGroupChildren.groups[0].childNodes.map((item) => item.node.id), ['text']);
  assert.deepEqual(allGroupChildren.groups[0].childGroups[0].childNodes.map((item) => item.node.id), ['image']);

  const matchingGroupChildren = getCanvasNodeNavigator(nodes, '林默', 'canvasGroup');
  assert.equal(matchingGroupChildren.nodeCount, 1);
  assert.equal(matchingGroupChildren.groups[0].childNodes.length, 0);
  assert.deepEqual(matchingGroupChildren.groups[0].childGroups[0].childNodes.map((item) => item.node.id), ['image']);
});
