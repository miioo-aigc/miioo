import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

test('官方音色按接口年龄筛选，不从儿童绘本等简介猜测年龄', async (t) => {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => server.close());
  const { matchesVoiceQueryFilters: matches } = await server.ssrLoadModule('/src/api/voices.js');
  const child = { age_group: '儿童' };
  assert.equal(matches({ age: '儿童', age_group: '青年' }, child), true);
  assert.equal(matches({ age_group: '儿童' }, child), true);
  for (const age of ['青年', '中年', '老年']) {
    const voice = { age, description: '适合儿童绘本' };
    assert.equal(matches(voice, child), false);
    assert.equal(matches(voice, { age_group: age }), true);
  }
  const unknown = { age: '', description: '儿童有声书' };
  assert.equal(matches(unknown, { age_group: '不限' }), true);
  for (const age of ['儿童', '幼年', '青年', '中年', '老年']) {
    assert.equal(matches(unknown, { age_group: age }), false);
  }
});
