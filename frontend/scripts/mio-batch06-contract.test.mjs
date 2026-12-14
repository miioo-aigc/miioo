import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = name => readFileSync(new URL('../src/api/' + name, import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replaceAll('export ', '').replace('import.meta.env.VITE_API_BASE_URL', 'undefined');
function journal(storage = new Map()) {
  let owner = 'a', generation = 1;
  const env = { getAuthSessionUserId: () => owner, getAuthSessionGeneration: () => generation,
    assertAuthSessionGeneration: n => { if (n !== generation) throw new DOMException('账号变化', 'AbortError'); },
    sessionStorage: { getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v), removeItem: k => storage.delete(k) } };
  return { run: new Function(...Object.keys(env), read('projectWriteJournal.js') + ';return runProjectWrite;')(...Object.values(env)), storage,
    switchOwner: value => { owner = value; generation++; } };
}
test('结果未知在刷新后复用请求标识，业务拒绝允许修正', async () => {
  const h = journal(); let id;
  await assert.rejects(h.run('create', { name: '项目' }, async r => { id = r.requestId; throw new TypeError('断网'); }));
  const next = journal(h.storage);
  await next.run('create', { name: '项目' }, async r => assert.equal(r.requestId, id));
  assert.equal(h.storage.size, 0);
  await assert.rejects(next.run('create', { name: '旧' }, async () => { throw Object.assign(new Error('无效'), { status: 400 }); }));
  await next.run('create', { name: '新' }, async () => 'ok');
});
test('并发去重，不同输入拒绝，切账号不接受迟到成功', async () => {
  const h = journal(); let finish, count = 0;
  const task = h.run('copy', {}, () => { count++; return new Promise(r => { finish = r; }); });
  assert.equal(task, h.run('copy', {}, () => {}));
  await assert.rejects(h.run('copy', { changed: true }, async () => {}));
  await new Promise(r => setImmediate(r)); assert.equal(count, 1);
  h.switchOwner('b'); finish('ok'); await assert.rejects(task, { name: 'AbortError' });
  await h.run('copy', {}, async () => '另一个账号'); assert.equal(h.storage.size, 1);
});
function projects(request, overrides = {}) {
  const env = { requestJson: request, getAuthSessionGeneration: () => 1, assertAuthSessionGeneration() {},
    apiResolveMediaAssets: async () => ({ assets: [] }), apiGetVisualStyleOptions: async () => [], invalidate() {}, setCache() {},
    K: { projectsPrefix: () => 'projects', project: id => id }, MEDIUM: { CONTENT: 'content' }, ...overrides };
  return new Function(...Object.keys(env), read('project.js') + ';return {apiGetProjects,apiGetProject,apiCreateProject,apiUpdateProject,apiCopyProject,apiGetProjectOverview};')(...Object.values(env));
}
const project = (id, extra = {}) => ({ id, revision: 1, name: id, aspectRatio: '16:9', creationMode: 'dialogue', visualStyle: 'anime', ...extra });
test('列表游标原样传递并按创建时间排序，重复游标拒绝', async () => {
  const calls = []; const api = projects(async url => { calls.push(url); return calls.length === 1
    ? { items: [project('old', { createdAt: '2025-01-01' })], nextCursor: 'a/b+=' }
    : { items: [project('new', { createdAt: '2026-01-01' })], nextCursor: null }; });
  assert.deepEqual((await api.apiGetProjects()).map(p => p.id), ['new', 'old']);
  assert.equal(new URL(calls[1], 'http://test').searchParams.get('cursor'), 'a/b+=');
  await assert.rejects(projects(async () => ({ items: [], nextCursor: 'same' })).apiGetProjects(), /分页/);
});
test('签名失败不误报创建失败，自定义风格映射回原字段', async () => {
  const api = projects(async () => project('p', { coverAssetId: 'asset', visualStyle: 'custom:s' }), {
    apiResolveMediaAssets: async () => { throw new Error('签名暂不可用'); },
    apiGetVisualStyleOptions: async () => [{ value: 'custom:s', label: '我的风格', prompt: '描述' }],
    createProjectResource: async () => project('p', { coverAssetId: 'asset' }) });
  assert.equal((await api.apiCreateProject({ name: 'p' })).id, 'p');
  const p = await api.apiGetProject('p'); assert.equal(p.cover, null); assert.equal(p.visual_style_label, '我的风格');
});
test('更新提交已读修订与字段映射，冲突不自动重试', async () => {
  const calls = []; const api = projects(async (url, options) => { calls.push({url,...options}); return project('p', { revision: options ? 2 : 1 }); });
  await api.apiUpdateProject('p', { name: '新名', aspect_ratio: '9:16' });
  assert.deepEqual(calls[1].body, { baseRevision: 1, name: '新名', aspectRatio: '9:16' });
  let count = 0; const conflict = projects(async () => { count++; throw Object.assign(new Error('冲突'), { status: 409 }); });
  await assert.rejects(conflict.apiUpdateProject('p', { baseRevision: 1, name: '新名' })); assert.equal(count, 1);
});
test('复制受理后断网，刷新只查询原操作不重新提交', async () => {
  const h = journal(); const calls = []; let fail = true;
  const request = async (url, options) => { calls.push({url,...options});
    if (url.endsWith('/copies')) return { id: 'op', projectId: 'target', state: 'pending' };
    if (url.includes('drama-operations')) { if (fail) throw new Error('断网'); return { id: 'op', projectId: 'target', state: 'succeeded' }; }
    return project(url.endsWith('target') ? 'target' : 'source'); };
  await assert.rejects(projects(request, { runProjectWrite: h.run }).apiCopyProject('source'));
  fail = false;
  assert.equal((await projects(request, { runProjectWrite: journal(h.storage).run }).apiCopyProject('source')).id, 'target');
  assert.equal(calls.filter(c => c.url.endsWith('/copies')).length, 1);
});
test('风格修订映射及占用冲突原样返回，不伪造删除', async () => {
  const calls = [], invalidated = []; const env = { getAuthSessionGeneration: () => 1, assertAuthSessionGeneration() {},
    invalidate: k => invalidated.push(k), K: { visualStyles: () => 'styles' },
    requestJson: async (url, options) => { calls.push({url,...options});
      if (options?.method === 'DELETE') throw Object.assign(new Error('使用中'), { code: 'STYLE_IN_USE', status: 409 });
      if (options?.method === 'PATCH') return { id: 's', name: '新风格', profile: '新描述', revision: 2 };
      return { items: [{ id: 's', name: '风格', profile: '描述', revision: 1 }] }; } };
  const api = new Function(...Object.keys(env), read('user-styles.js') + ';return {apiGetVisualStyleOptions,apiUpdateUserStyle,apiDeleteUserStyle};')(...Object.values(env));
  assert.equal((await api.apiGetVisualStyleOptions())[0].value, 'custom:s');
  await api.apiUpdateUserStyle('s', { name: '新风格', prompt: '新描述' });
  assert.deepEqual(calls[1].body, { baseRevision: 1, name: '新风格', profile: '新描述' });
  await assert.rejects(api.apiDeleteUserStyle('s'), { code: 'STYLE_IN_USE' });
  assert.equal(calls[2].body.baseRevision, 2); assert.equal(invalidated.length, 1);
});

test('复制名称追加副本并按 Unicode 字符截取，提交未知重试冻结名称及修订', async () => {
  for (const name of ['测试项目', '😀'.repeat(50)]) {
    const h = journal(); const submitted = []; let fail = true, sourceReads = 0;
    const request = async (url, options) => {
      if (url.endsWith('/copies')) {
        submitted.push(options.body);
        if (fail) throw new TypeError('提交结果未知');
        return { id: 'op', projectId: 'target', state: 'pending' };
      }
      if (url.includes('drama-operations')) return { id: 'op', projectId: 'target', state: 'succeeded' };
      if (url.endsWith('source')) { sourceReads++; return project('source', { name, revision: 7 }); }
      return project('target');
    };
    await assert.rejects(projects(request, { runProjectWrite: h.run }).apiCopyProject('source'));
    fail = false;
    await projects(request, { runProjectWrite: journal(h.storage).run }).apiCopyProject('source');
    assert.equal(sourceReads, 1);
    assert.deepEqual(submitted[0], submitted[1]);
    assert.equal(submitted[0].name, Array.from(name).slice(0, 48).join('') + '副本');
    assert.equal(submitted[0].baseRevision, 7);
    assert.ok(Array.from(submitted[0].name).length <= 50);
  }
});


test('总览读取 v1 并验证项目归属，分集状态投影不伪造媒体', async () => {
  const calls = [];
  const data = { project: {id:'p'}, episodes:[{id:'e',episodeNumber:1,status:'storyboarded'}], media:{subjects:[],shots:[],audio:[],films:[]} };
  const api = projects(async (url,options) => {calls.push({url,options}); return data;});
  const result = await api.apiGetProjectOverview('p');
  assert.equal(calls[0].url,'/api/v1/drama-projects/p/overview');
  assert.equal(result.episode_progress[0].episode_id,'e');
  assert.equal(result.episode_progress[0].status,'storyboarded');
  assert.deepEqual(result.media,data.media);
  await assert.rejects(api.apiGetProjectOverview('other'),/总览响应异常/);
});
