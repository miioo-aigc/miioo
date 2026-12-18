import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationAdapter } from '../src/api/CreationConversationAdapter.js';
import { conversationCapacityReason } from '../src/components/creation/CreationConversationCapacity.js';
import { createCreationConversationStore } from '../src/stores/creationConversationStore.js';
import { createCreationConversationController } from '../src/components/creation/CreationConversationController.js';
import { overviewCategoryPage, mergeOverviewItems } from '../src/utils/projectOverviewPagination.js';

test('server total controls new sessions only, never loaded page size', () => {
  assert.equal(conversationCapacityReason(undefined, null), '');
  assert.equal(conversationCapacityReason(99, null), '');
  assert.match(conversationCapacityReason(100, null), /100/);
  assert.equal(conversationCapacityReason(100, 'existing'), '');
  const store = createCreationConversationStore('u');
  store.completeRead(store.beginRead(), { items: [{ id: 's' }], nextCursor: 'next', total: 100 });
  assert.equal(store.getState().sessionPage.total, 100);
  assert.equal(store.getState().sessionPage.ids.length, 1);
  store.removeSession('s');
  assert.equal(store.getState().sessionPage.total, undefined);
});

test('capacity race is definitive rejection, clears original journal without unknown retry', async () => {
  const store = createCreationConversationStore('u'); const removed = [];
  const api = createConversationAdapter({ submit: async () => { throw Object.assign(new Error('limit'), { status: 409, code: 'SESSION_LIMIT_REACHED' }); } });
  const controller = createCreationConversationController(store, api, { journal: { save() {}, remove: id => removed.push(id) } });
  await controller.submit({ requestId: 'r', sessionKey: 'tmp', mediaType: 'image', input: {} });
  assert.equal(store.getState().submissions.r.state, 'rejected');
  assert.equal(store.getState().sessionPage.total, 100);
  assert.deepEqual(removed, ['r']);
});

test('overview accepts category envelopes and keeps per-category cursor and cards', () => {
  const page = overviewCategoryPage({ categories: [{ category: 'audio', items: [{ id: '1' }], next_cursor: 'audio-next' }] }, 'audio');
  assert.equal(page.cursor, 'audio-next');
  assert.deepEqual(overviewCategoryPage({ items: [], next_cursor: null }, 'exports'), { items: [], cursor: null });
  assert.throws(() => overviewCategoryPage({ items: [], next_cursor: 42 }, 'exports'));
  const merged = mergeOverviewItems([{ id: '1', name: 'old' }], [{ id: '1', name: 'new' }, { id: '2' }]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].name, 'new');
});
