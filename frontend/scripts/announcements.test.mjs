import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

async function load(request) {
  const source = await readFile(new URL('../src/api/Announcements.js', import.meta.url), 'utf8');
  const code = source.replace("import { requestJson } from './request.js';", 'export let requestJson; export function bind(fn) { requestJson = fn; }');
  const api = await import('data:text/javascript,' + encodeURIComponent(code));
  api.bind(request);
  return api;
}

test('用户公告保留分页元数据、已读状态及正文，过滤无编号项', async () => {
  const api = await load(async (url) => {
    assert.equal(url, '/api/v1/announcements?page=2&pageSize=10');
    return { items: [{ id: '1', body: '内容', isRead: true }, {}, { id: '2', isRead: false }], page: 2, pageSize: 10, hasMore: true };
  });
  const result = await api.apiGetUserAnnouncements({ page: 2 });
  assert.deepEqual([result.page, result.pageSize, result.hasMore], [2, 10, true]);
  assert.deepEqual(result.list.map(item => item.unread), [false, true]);
  assert.equal(result.list[0].content, '内容');
});

test('公告已读使用本人接口，失败不伪造成功', async () => {
  const api = await load(async (url, options) => {
    assert.equal(url, '/api/v1/announcements/a%2Fb/read');
    assert.deepEqual(options, { method: 'POST', body: {} });
    throw new Error('标记失败');
  });
  await assert.rejects(api.apiMarkAnnouncementRead('a/b'), /标记失败/);
});

test('最新弹窗无候选时返回空', async () => {
  const api = await load(async url => {
    assert.equal(url, '/api/v1/announcements/latest-popup');
    return { announcement: null };
  });
  assert.equal(await api.apiGetLatestAnnouncementPopup(), null);
});
