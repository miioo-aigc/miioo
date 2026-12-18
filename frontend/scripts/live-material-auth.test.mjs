import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(new URL('../src/api/liveMaterials.js', import.meta.url))],
  bundle: true, write: false, format: 'cjs', platform: 'node',
  external: ['./MaterialsV1.js', './request.js', './MediaAssets.js', './projectWriteJournal.js'],
});
const detail = '请前往请求接口所使用的 API Key 编辑页面，设置只用供应商，素材库使用请看文档 https://docs.onelinkai.cloud/8655248m0';

function loadApi(createMaterialAuthSession) {
  const module = { exports: {} };
  const load = name => name === './MaterialsV1.js' ? { createMaterialAuthSession } : {};
  new Function('module', 'exports', 'require', outputFiles[0].text)(module, module.exports, load);
  return module.exports;
}

for (const status of [400, 403, 500]) {
  test(`认证失败 ${status} 保留后端说明和文档地址`, async () => {
    const api = loadApi(async () => { throw Object.assign(new Error(detail), { status, detail }); });
    await assert.rejects(api.apiCreateLiveMaterialAuthSession({ source: 'assets' }), (error) => {
      assert.equal(error.status, status);
      assert.equal(error.detail, detail);
      assert.equal(error.message, detail);
      return true;
    });
  });
}

test('空错误响应保留兜底信息，不伪造后端说明', async () => {
  const api = loadApi(async () => { throw Object.assign(new Error('创建认证会话失败: 502'), { status: 502 }); });
  await assert.rejects(api.apiCreateLiveMaterialAuthSession(), (error) => {
    assert.equal(error.detail, undefined);
    assert.equal(error.message, '创建认证会话失败: 502');
    return true;
  });
});

test('认证成功正常返回会话', async () => {
  const session = { session_id: 'test-session', launch_url: 'https://example.test/auth' };
  const api = loadApi(async () => ({ sessionId: session.session_id, launchUrl: session.launch_url, state: 'pending' }));
  const result = await api.apiCreateLiveMaterialAuthSession({ source: 'creation' });
  assert.equal(result.session_id, session.session_id);
  assert.equal(result.launch_url, session.launch_url);
});

for (const state of ['expired', 'failed', 'unknown']) {
  test(`认证回执状态 ${state} 不得误报成功`, async () => {
    const api = loadApi(async () => ({ sessionId: 'old', state }));
    await assert.rejects(api.apiCreateLiveMaterialAuthSession(), /失败或过期|结果未知/);
  });
}
