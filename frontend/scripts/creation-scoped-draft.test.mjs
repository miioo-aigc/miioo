import test from 'node:test';
import assert from 'node:assert/strict';
import {
  creationDraftKey, createScopedCreationDraftStorage, readCreationDraft,
  readCreationDraftFromMemory, clearCreationDrafts,
} from '../src/components/creation/CreationDraftStorage.js';

const scope = (ownerId, sessionKey) => ({ ownerId, sessionKey });
test('账号、会话、生成类型和旧草稿互相隔离；键不因分隔符发生碰撞', async () => {
  await clearCreationDrafts();
  const a = createScopedCreationDraftStorage(scope('甲', 'A'));
  const b = createScopedCreationDraftStorage(scope('甲', 'B'));
  const other = createScopedCreationDraftStorage(scope('乙', 'A'));
  const file = new Blob(['reference'], { type: 'image/png' });
  await a.save('image', { prompt: '甲A图', model: 'model-A', ratio: '16:9', files: [file] });
  await a.save('video', { prompt: '甲A视频', model: 'model-V', videoDuration: 8 });
  await b.save('image', { prompt: '甲B图', model: 'model-B' });
  assert.equal((await a.read('image')).prompt, '甲A图');
  assert.equal((await a.read('video')).videoDuration, 8);
  assert.equal((await b.read('image')).model, 'model-B');
  assert.equal(await other.read('image'), null);
  assert.equal(await readCreationDraft('image'), null);
  assert.equal(await (await a.read('image')).files[0].text(), 'reference');
  assert.notEqual(creationDraftKey('image', scope('a:b', 'c')), creationDraftKey('image', scope('a', 'b:c')));
  assert.equal(creationDraftKey('image', scope(null, 'A')), null);
});

test('清理、账号代际改变和卸载都使旧回调失效', async () => {
  const currentScope = scope('甲', 'session');
  let current = true;
  const storage = createScopedCreationDraftStorage(currentScope, () => current);
  await storage.save('dubbing', { prompt: '正文', dubbingSpeed: 1.4, dubbingPitch: 3, dubbingVolume: 0.7 });
  current = false;
  await storage.save('dubbing', { prompt: '迟到覆盖' });
  assert.equal(await storage.read('dubbing'), null);
  assert.equal(readCreationDraftFromMemory('dubbing', currentScope).prompt, '正文');
  current = true;
  storage.dispose();
  await storage.save('dubbing', { prompt: '卸载后覆盖' });
  assert.equal(readCreationDraftFromMemory('dubbing', currentScope).prompt, '正文');
  const cleared = createScopedCreationDraftStorage(currentScope);
  await clearCreationDrafts();
  await cleared.save('dubbing', { prompt: '退出后覆盖' });
  assert.equal(readCreationDraftFromMemory('dubbing', currentScope), null);
});

test('IndexedDB冷恢复完整Blob和配置，提示词兜底不会遮蔽完整草稿', async () => {
  const records = new Map();
  globalThis.indexedDB = { open() {
    const request = {};
    queueMicrotask(() => {
      request.result = {
        close() {},
        transaction() { return { objectStore() { return {
          get(key) { const req = {}; queueMicrotask(() => { req.result = structuredClone(records.get(key)); req.onsuccess(); }); return req; },
          put(value, key) { const req = {}; records.set(key, structuredClone(value)); queueMicrotask(() => req.onsuccess()); return req; },
          clear() { const req = {}; records.clear(); queueMicrotask(() => req.onsuccess()); return req; },
        }; } }; },
      };
      request.onsuccess();
    });
    return request;
  } };
  const currentScope = scope('冷恢复', 'session');
  try {
    const storage = createScopedCreationDraftStorage(currentScope);
    await storage.save('image', { prompt: '完整草稿', model: 'image-model', count: 3, files: [new Blob(['local-file'])] });
    globalThis.__miiooCreationDrafts__.delete(creationDraftKey('image', currentScope));
    const restored = await readCreationDraft('image', currentScope);
    assert.equal(restored.model, 'image-model');
    assert.equal(restored.count, 3);
    assert.equal(await restored.files[0].text(), 'local-file');
    assert.equal(await readCreationDraft('image', scope('另一个账号', 'session')), null);
  } finally {
    await clearCreationDrafts();
    delete globalThis.indexedDB;
  }
});
