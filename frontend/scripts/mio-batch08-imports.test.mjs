import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/api/ScriptImports.js', import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replaceAll('export ', '');
test('文档与 Excel 上传一次后仅以稳定资产身份导入，未知结果重试不重新上传', async () => {
  for (const storyboard of [false, true]) {
    const record = { requestId: 'stable' }; const calls = []; let uploads = 0, fail = true;
    const env = { runProjectWrite: async (_scope, _input, execute) => execute(record, () => {}),
      apiUploadMediaAsset: async () => { uploads++; return { assetId: 'asset' }; },
      apiResolveMediaAssets() {}, requestJson: async (url, options) => {
        calls.push({ url, ...options });
        if (!options?.method) return { revision: 9 };
        if (fail) throw new Error('网络中断');
        return { stage: storyboard ? 'published' : 'draft', text: '正文', revision: 10 };
      } };
    const api = new Function(...Object.keys(env), source + ';return {importScriptSource};')(...Object.values(env));
    const file = { name: storyboard ? '分镜.xlsx' : '剧本.md', size: 20, type: 'known', lastModified: 1 };
    await assert.rejects(api.importScriptSource('p', file, storyboard));
    fail = false; await api.importScriptSource('p', file, storyboard);
    assert.equal(uploads, 1);
    const writes = calls.filter(call => call.method === 'POST');
    assert.equal(writes.length, 2); assert.deepEqual(writes[0].body, writes[1].body);
    assert.deepEqual(writes[1].body, { requestId: 'stable', baseRevision: 9, assetId: 'asset' });
    assert.equal(writes[0].url, '/api/v1/drama-projects/p/' + (storyboard ? 'storyboard-imports' : 'script/sources'));
  }
});
test('不支持旧 doc 和超限文件时零上传零提交', async () => {
  let calls = 0;
  const env = { runProjectWrite() { calls++; }, requestJson() { calls++; }, apiUploadMediaAsset() { calls++; }, apiResolveMediaAssets() {} };
  const api = new Function(...Object.keys(env), source + ';return {importScriptSource};')(...Object.values(env));
  await assert.rejects(api.importScriptSource('p', { name: '旧.doc', size: 1 }));
  await assert.rejects(api.importScriptSource('p', { name: '大.pdf', size: 17 * 1024 * 1024 }));
  assert.equal(calls, 0);
});
