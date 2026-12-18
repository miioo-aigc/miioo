import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createTestViteServer } from './lib/create-test-vite-server.mjs';

// SSR 不执行请求副作用，也不挂载 Portal。保留真实详情到标签的整条传参路径。
const server = await createTestViteServer({
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom',
  ssr: { noExternal: ['react-dom'] },
  plugins: [{
    name: 'model-name-fixture', enforce: 'pre',
    resolveId(id) { if (id === 'react-dom') return '\0test-portal'; },
    load(id) {
      if (id === '\0test-portal') return 'export const createPortal = value => value;';
      if (id.endsWith('/src/hooks/useCreationModelName.js')) return `
        export const queries = [];
        export function useCreationModelName(ref, type) {
          if (!ref) return '';
          queries.push([ref, type]);
          return ref === 'removed' ? '' : '目录名称';
        }`;
    },
  }],
});
after(() => server.close());
const { queries } = await server.ssrLoadModule('/src/hooks/useCreationModelName.js');
const { default: Tags } = await server.ssrLoadModule('/src/components/creation/CreationConversationPromptTags.jsx');
const { default: Panel } = await server.ssrLoadModule('/src/components/storyboard/StoryboardMediaDetailPanel.jsx');
const { default: Overview } = await server.ssrLoadModule('/src/components/project/ProjectOverviewMediaDetail.jsx');
const render = (component, props) => {
  queries.length = 0;
  return renderToStaticMarkup(createElement(component, props));
};

test('创作标签按有效展示名优先，input 有无不改变目录选择，编辑和下架模型不泄漏引用', () => {
  for (const turn of [
    { input: { modelRef: 'internal', modelName: '快照名称' } },
    { model: '快照名称', input: { modelRef: 'internal' } },
  ]) {
    assert.match(render(Tags, { turn }), />快照名称</);
    assert.deepEqual(queries, []);
  }
  for (const turn of [
    { modelRef: 'internal', modelName: '  ' },
    { generation: { modelRef: 'internal' } },
    { input: { modelRef: 'internal' } },
  ]) {
    assert.match(render(Tags, { turn: { ...turn, mediaType: 'audio' } }), />目录名称</);
    assert.deepEqual(queries, [['internal', 'audio']]);
  }
  const edit = render(Tags, { turn: { input: { modelRef: 'internal', sceneKey: 'image.smart_upscale' } } });
  assert.match(edit, />智能超清</);
  assert.doesNotMatch(edit, /internal|目录名称/);
  assert.deepEqual(queries, []);
  assert.equal(render(Tags, { turn: { mediaType: 'video', modelRef: 'removed' } }), '');
  assert.deepEqual(queries, [['removed', 'video']]);
});

test('分镜无历史编号也能按快照引用查目录，已有快照名和编辑模式不查询', () => {
  const detail = generation => render(Panel, { video: true, media: { generation, references: [] } });
  assert.match(detail({ modelRef: 'native' }), />目录名称</);
  assert.deepEqual(queries, [['native', 'video']]);
  assert.match(detail({ modelRef: 'native', modelName: '快照名称' }), />快照名称</);
  assert.deepEqual(queries, []);
  assert.doesNotMatch(detail({ modelRef: 'native', editMode: 'subtitle_remove' }), /目录名称|native/);
  assert.deepEqual(queries, []);
});

test('项目概况图像、视频和音频按快照名、快照引用、媒体引用顺序取名', t => {
  globalThis.window = { innerWidth: 1400, innerHeight: 860 };
  globalThis.document = { body: {} };
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  for (const type of ['image', 'video', 'audio']) {
    const detail = generation => render(Overview, { media: { type, url: '/media', modelRef: 'media-ref', generation } });
    assert.match(detail({ modelName: '快照名称', modelRef: 'snapshot-ref' }), />快照名称</);
    assert.deepEqual(queries, []);
    assert.match(detail({ modelName: '  ', modelRef: 'snapshot-ref' }), />目录名称</);
    assert.deepEqual(queries, [['snapshot-ref', type]]);
    assert.match(detail(), />目录名称</);
    assert.deepEqual(queries, [['media-ref', type]]);
  }
});
