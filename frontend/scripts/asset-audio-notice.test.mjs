import test from 'node:test';
import assert from 'node:assert/strict';
import { notifyMediaEditAccepted, viewMediaEdit } from '../src/stores/mediaEditNotice.js';
import { useToastStore } from '../src/stores/toastStore.js';
import { createConversationEntry } from '../src/components/creation/CreationConversationEntry.js';

test('资产库音频受理后提示，点击定位到配音会话', t => {
  const disk = new Map();
  const localStorage = { getItem: key => disk.get(key), setItem: (key, value) => disk.set(key, value) };
  let target;
  globalThis.window = { location: { pathname: '/workspace/assets' }, localStorage,
    history: { pushState: (_, title, url) => { target = url; } }, dispatchEvent() {} };
  globalThis.PopStateEvent = Event;
  t.after(() => { delete globalThis.window; delete globalThis.PopStateEvent; useToastStore.setState({ editNotices: [] }); });
  const receipt = { session: { id: 's' }, turn: { id: 't', sessionId: 's', state: 'running', mediaType: 'audio' } };
  const notices = () => useToastStore.getState().editNotices;
  notifyMediaEditAccepted(receipt, 'audio');
  assert.equal(notices().length, 1);
  viewMediaEdit(notices()[0], 'owner');
  assert.equal(target, '/workspace/create?view=conversation-live');
  const entry = createConversationEntry('owner', localStorage).enter();
  assert.equal(entry.genType, 'dubbing');
  assert.equal(entry.sessionId, 's');
  notifyMediaEditAccepted({ ...receipt, turn: { ...receipt.turn, state: 'failed' } }, 'audio');
  window.location.pathname = '/workspace/create';
  notifyMediaEditAccepted(receipt, 'audio');
  assert.equal(notices().length, 1);
});
