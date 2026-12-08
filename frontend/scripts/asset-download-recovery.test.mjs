import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createTestViteServer } from './lib/create-test-vite-server.mjs';
import { resolveDownloadTask, downloadTaskFailed, downloadTaskReady } from '../src/utils/assetDownloadTasks.js';
const server = await createTestViteServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
after(() => server.close());
const { downloadResolvedAsset } = await server.ssrLoadModule('/src/api/assetDownload.js');

test('每次点击重新解析下载地址，明确过期只更新一次且保存原文件', async () => {
  let resolves = 0; let reads = 0; const saved = [];
  const resolve = async () => ({ download_url: `url-${++resolves}` });
  await downloadResolvedAsset(resolve, { filename: '原图.png', fetchFile: async (url) => {
    reads++; assert.equal(url, `url-${reads}`);
    return reads === 1 ? Response.json({ code: 'DOWNLOAD_TOKEN_EXPIRED' }, { status: 403 }) : new Response('original');
  }, save: (blob, name) => saved.push({ blob, name }) });
  assert.equal(resolves, 2); assert.equal(saved[0].name, '原图.png'); assert.equal(await saved[0].blob.text(), 'original');
});

test('权限错误、文件清理和普通网络错误不冒充地址过期、不绕过下载权限', async () => {
  for (const response of [() => new Response('', { status: 403 }), () => new Response('', { status: 410 }), () => { throw new TypeError('network'); }]) {
    let resolves = 0;
    await assert.rejects(downloadResolvedAsset(async () => { resolves++; return { url: 'original' }; }, { fetchFile: response, save: () => assert.fail('不可保存') }));
    assert.equal(resolves, 1);
  }
});

test('重复过期最多两次尝试，缺少下载地址不使用预览回退', async () => {
  let count = 0;
  await assert.rejects(downloadResolvedAsset(async () => { count++; return { url: 'expired' }; }, { fetchFile: async () => Response.json({ detail: { code: 'DOWNLOAD_LINK_EXPIRED' } }, { status: 403 }) }));
  assert.equal(count, 2);
  await assert.rejects(downloadResolvedAsset(async () => ({ preview_url: 'preview' }), { fetchFile: () => assert.fail('不能下载预览') }));
});

test('已取消的下载不会解析地址', async () => {
  const controller = new AbortController(); controller.abort();
  await assert.rejects(downloadResolvedAsset(() => assert.fail(), { signal: controller.signal }), { name: 'AbortError' });
});

test('ZIP查询网络失败保留原任务，恢复后仍查询同一个任务', async () => {
  const reference = { jobId: 'job' }; let reads = 0;
  const api = { downloads: { get: async (id) => { assert.equal(id, 'job'); if (++reads === 1) throw new TypeError('network'); return { status: 'completed' }; } } };
  const failedRead = await resolveDownloadTask(reference, api);
  assert.ok(failedRead.queryError); assert.equal(downloadTaskFailed(failedRead), false);
  const recovered = await resolveDownloadTask(failedRead.operationReference, api);
  assert.equal(downloadTaskReady(recovered), true);
});

test('operation转job后查询失败仍持有job，明确后台失败才标为打包失败', async () => {
  const result = await resolveDownloadTask({ operationId: 'op' }, { operations: { get: async () => ({ status: 'completed', result: { job_id: 'job' } }) }, downloads: { get: async () => { throw new Error('network'); } } });
  assert.equal(result.jobId, 'job'); assert.deepEqual(result.operationReference, { jobId: 'job' });
  const failed = await resolveDownloadTask({ jobId: 'job' }, { downloads: { get: async () => ({ status: 'failed', error: { message: '读取源文件失败' } }) } });
  assert.equal(downloadTaskFailed(failed), true); assert.equal(failed.queryError, undefined);
});
