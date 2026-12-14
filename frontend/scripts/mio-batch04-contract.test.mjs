import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
function load(result) {
  const calls = [], events = [];
  const file = read('src/api/user.js');
  const source = file.slice(file.indexOf('export async function apiGetNotifications')).replaceAll('export ', '');
  const env = {
    URLSearchParams, NOTIFICATIONS_URL: '/api/v1/notifications', NOTIFICATION_TYPE: 'creation_log',
    STORAGE_USAGE_URL: '/api/v1/me/storage-usage', CREATION_NOTIFICATIONS_CHANGED: 'changed',
    requestJson: async (url, options = {}) => { calls.push({ url, options }); return result; },
    getAuthSessionGeneration: () => 1, getAuthSessionUserId: () => 'u', assertAuthSessionGeneration() {},
    window: { dispatchEvent: event => events.push(event) },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init.detail; } },
  };
  const api = new Function(...Object.keys(env), source + ';return { apiGetNotifications, apiMarkNotificationRead, apiMarkAllNotificationsRead, apiDeleteNotification, apiGetStorageUsage, apiAcknowledgeStorageReminder };')(...Object.values(env));
  return { api, calls, events };
}
test('通知投影保留游标和卡片字段，续页必须带游标', async () => {
  const h = load({ items: [{ id: 'n', summary: '正文', occurredAt: 'time', isRead: false }], nextCursor: 'opaque', hasMore: true });
  const data = await h.api.apiGetNotifications();
  assert.equal(data.list[0].content, '正文');
  assert.equal(data.list[0].unread, true);
  assert.equal(data.nextCursor, 'opaque');
  await assert.rejects(h.api.apiGetNotifications({ page: 2 }), /游标/);
  await h.api.apiGetNotifications({ page: 2, cursor: 'opaque' });
  assert.equal(new URL(h.calls[1].url, 'https://test').searchParams.get('cursor'), 'opaque');
});
test('单条已读、全部已读及删除遵循新方法与正文', async () => {
  const h = load({ ok: true });
  await h.api.apiMarkNotificationRead('id');
  await h.api.apiMarkAllNotificationsRead();
  await h.api.apiDeleteNotification('id');
  assert.equal(h.calls[0].options.method, 'PATCH');
  assert.deepEqual(h.calls[0].options.body, {});
  assert.deepEqual(h.calls[1].options.body, { type: 'creation_log' });
  assert.equal(h.calls[2].options.method, 'DELETE');
  assert.equal(h.calls[2].options.body, undefined);
  assert.equal(h.events.length, 3);
});
test('容量读取与确认仅提交后端提醒版本，支持空响应', async () => {
  const h = load(undefined);
  await h.api.apiGetStorageUsage();
  await h.api.apiAcknowledgeStorageReminder('storage:v1:warning:1:2');
  assert.equal(h.calls[0].url, '/api/v1/me/storage-usage');
  assert.deepEqual(h.calls[1].options.body, { reminderVersion: 'storage:v1:warning:1:2' });
});
