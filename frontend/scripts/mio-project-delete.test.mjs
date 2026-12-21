import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const file = readFileSync(new URL('../src/api/project.js', import.meta.url), 'utf8');
const source = file.slice(file.indexOf('const pendingDeletes'), file.indexOf('export async function apiDownloadProjectAssets')).replaceAll('export ', '');
function setup(request) {
  const invalidated = []; let generation = 1, calls = 0;
  const env = { getAuthSessionGeneration: () => generation, projectKey: id => generation + ':' + id,
    projectPath: id => '/api/v1/drama-projects/' + id, revisionOf: async () => 3,
    assertAuthSessionGeneration: expected => { if (generation !== expected) throw new DOMException('账号切换', 'AbortError'); },
    requestJson: async (...args) => { calls++; return request(...args); }, projectRevisions: new Map(),
    invalidate: key => invalidated.push(key),
    K: Object.fromEntries(['project','projectOverview','subjectsPrefix','storyboardsPrefix','storyboardPagePrefix','episodes','script','projectsPrefix'].map(key => [key, id => key + id])),
  };
  return { remove: new Function(...Object.keys(env), source + ';return apiDeleteProject;')(...Object.values(env)),
    invalidated, switchAccount: () => generation++, calls: () => calls };
}
for (const status of ['deleted', 'archived']) test(`项目删除成功才清缓存，携带修订：${status}`, async () => {
  const h = setup(async (url, options) => {
    assert.equal(url, '/api/v1/drama-projects/p');
    assert.equal(options.method, 'DELETE');
    assert.deepEqual(options.body, { baseRevision: 3 });
    return { id: 'p', status, revision: 4 };
  });
  await h.remove('p'); assert.equal(h.invalidated.length, 8);
});
test('错误响应和修订冲突不清缓存也不自动重试', async () => {
  for (const value of [null, { id: 'other', status: 'deleted', revision: 4 }, { id: 'p', status: 'active', revision: 4 }, { id: 'p', status: 'deleted', revision: 2 }]) {
    const h = setup(async () => value); await assert.rejects(h.remove('p')); assert.equal(h.invalidated.length, 0);
  }
  const h = setup(async () => { throw new Error('修订冲突'); });
  await assert.rejects(h.remove('p'), /修订冲突/); assert.equal(h.calls(), 1);
});
test('并发删除去重，账号切换后拒绝迟到成功', async () => {
  let finish; const h = setup(() => new Promise(resolve => { finish = resolve; }));
  const a = h.remove('p'), b = h.remove('p');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.calls(), 1); h.switchAccount(); finish({ id: 'p', status: 'archived', revision: 4 });
  const results = await Promise.allSettled([a, b]);
  assert.ok(results.every(result => result.status === 'rejected' && result.reason.name === 'AbortError'));
  assert.equal(h.invalidated.length, 0);
});
