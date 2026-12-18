import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { appendCanvasImageEdit, canvasImageEditCard } from '../src/components/canvas/CanvasImageEdits.js';
import { createCanvasNode } from '../src/components/canvas/canvasNodeUtils.js';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createTestViteServer } from './lib/create-test-vite-server.mjs';

const server = await createTestViteServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
after(() => server.close());
const { default: Toolbar } = await server.ssrLoadModule('/src/components/canvas/CanvasNodeToolbar.jsx');
const render = (nodeType, asset = { url: '/original', asset_type: nodeType }) =>
  renderToStaticMarkup(createElement(Toolbar, { nodeType, asset }));
function buttons(html) {
  return [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map(([, attrs, body]) => ({
    label: attrs.match(/aria-label="([^"]+)"/)?.[1], disabled: /\bdisabled(?:=|\s|$)/.test(attrs), body,
  }));
}

test('图片工具栏按内容宽度居中，并围绕中心补偿画布缩放', () => {
  const css = readFileSync(new URL('../src/components/canvas/canvas-nodes.css', import.meta.url), 'utf8');
  const rule = css.match(/\.canvas-node__toolbar-scale\s*\{([^}]+)\}/)[1];
  for (const property of ['left: 50%', 'width: max-content', 'translateX(-50%)', 'scale(var(--canvas-inverse-zoom, 1))', 'transform-origin: top center']) {
    assert.ok(rule.includes(property), property);
  }
});

test('空图片节点禁用依赖素材的操作，更多菜单仍可用', () => {
  const actions = buttons(render('image', null));
  assert.deepEqual(actions.filter(action => !action.disabled).map(action => action.label), ['更多']);
  assert.ok(actions.some(action => action.label === '裁剪' && action.disabled));
});

test('有图时显示可用的图片编辑与快捷操作，多机位暂不展示', () => {
  const actions = buttons(render('image'));
  assert.deepEqual(actions.map(action => action.label), ['智能超清', '局部重绘', '消除笔', '扩图', '更多', '裁剪', '翻转', '下载', '查看']);
  assert.ok(actions.every(action => !action.disabled));
});

test('图片和视频主操作图标用18像素，更多箭头用16像素', () => {
  for (const type of ['image', 'video']) {
    const actions = buttons(render(type));
    assert.ok(actions.length > 1);
    for (const { label, body } of actions) {
      const size = label === '更多' ? 16 : 18;
      assert.ok(body.includes(`width="${size}"`) && body.includes(`height="${size}"`), label);
    }
  }
});

test('视频节点引用非视频素材时禁止视频编辑，音频节点不显示视频编辑入口', () => {
  const editLabels = ['智能超清', '去字幕', '选帧', '剪辑'];
  for (const type of ['image', 'video']) {
    const actions = buttons(render('video', { url: '/source', asset_type: type }));
    for (const label of editLabels) assert.equal(actions.find(action => action.label === label)?.disabled, type !== 'video', label);
  }
  assert.deepEqual(buttons(render('audio')).map(action => action.label), ['更多', '下载']);
});

test('详情与画布共用图片编辑图标并继承文字颜色', async () => {
  const { default: ImageIcon } = await server.ssrLoadModule('/src/components/image-edit/ImageEditIcon.jsx');
  const { default: DetailIcon } = await server.ssrLoadModule('/src/components/creation/CreationDetailEditIcon.jsx');
  for (const label of ['智能超清', '局部重绘', '消除笔', '扩图', '裁剪', '翻转']) {
    const icon = renderToStaticMarkup(createElement(ImageIcon, { label }));
    assert.equal(icon, renderToStaticMarkup(createElement(DetailIcon, { label })));
    assert.match(icon, /currentColor/);
    assert.match(icon, /width="16"/);
  }
});

test('编辑适配优先原图且不使用节点编号伪造资产编号', () => {
  const card = canvasImageEditCard({ url: '/preview.png', original_url: '/original.png', asset_id: 'asset-1' });
  assert.equal(card.imageUrl, '/original.png');
  assert.equal(card.asset_id, 'asset-1');
  assert.equal(canvasImageEditCard({ url: '/local.png' }).creationAssetId, undefined);
});

test('图片编辑回原节点，保留原图历史及面板状态，重复回调不重复插入', () => {
  const source = createCanvasNode('image', { x: 0, y: 0 }, 'source');
  source.data.asset = { url: '/original.png', asset_type: 'image', asset_id: '10000000-0000-0000-0000-000000000001' };
  const before = structuredClone(source);
  const asset = { url: '/edited.png', asset_type: 'image', asset_id: '20000000-0000-0000-0000-000000000001', width: 1024, height: 1024 };
  const result = appendCanvasImageEdit([source], source, asset, 'result');
  assert.equal(result.length, 1);
  assert.deepEqual(source, before);
  assert.equal(result[0].data.asset.url, '/edited.png');
  assert.equal(result[0].data.nodeResults.batches.length, 2);
  assert.equal(result[0].data.label, source.data.label);
  assert.deepEqual(result[0].position, source.position);
  assert.equal(appendCanvasImageEdit(result, source, asset, 'result'), result);
});
