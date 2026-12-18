import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationEntry } from '../src/components/creation/CreationConversationEntry.js';
import { createScopedCreationDraftStorage, saveCreationDraft, readCreationDraft, acceptCreationDraftScope, clearCreationDrafts, expireCreationDraftScope } from '../src/components/creation/CreationDraftStorage.js';

const storage = () => { const map = new Map(); return { getItem: (key) => map.get(key) || null, setItem: (key, value) => map.set(key, value) }; };
const scope = (sessionKey) => ({ ownerId: '甲', sessionKey });
test('按账号隔离进入记录，同日恢复访问会话，上海跨日空白并默认图片', () => {
  const local = storage(); let date = new Date('2026-11-30T15:59:00Z'); let id = 0;
  const a = createConversationEntry('甲', local, () => date, () => String(++id));
  const first = a.enter();
  assert.equal(first.genType, 'image');
  a.remember({ ...first, sessionId: 'A', genType: 'video' });
  assert.equal(a.enter().sessionId, 'A');
  assert.equal(a.enter().genType, 'video');
  assert.equal(createConversationEntry('乙', local, () => date, () => 'other').enter().sessionId, null);
  date = new Date('2026-11-30T16:01:00Z');
  const next = a.enter();
  assert.equal(next.sessionId, null); assert.equal(next.genType, 'image');
  assert.notEqual(first.temporaryKey, next.temporaryKey);
  assert.equal(next.expiredTemporaryKey, first.temporaryKey);
});
test('受理迁移所有生成类型；保留提交版本内容，保留配置与Blob', async () => {
  await clearCreationDrafts();
  await saveCreationDraft('image', { prompt: '图', promptHTML: '<p>图</p>', files: [new Blob(['image'])], model: 'M', count: 4 }, scope('temp'));
  await saveCreationDraft('video', { prompt: '视频草稿', files: [new Blob(['video'])], videoDuration: 8 }, scope('temp'));
  const submitted = await readCreationDraft('image', scope('temp'));
  await acceptCreationDraftScope({ ownerId: '甲', fromKey: 'temp', toKey: 'formal', mediaType: 'image', submittedRevision: submitted.draftRevision });
  const image = await readCreationDraft('image', scope('formal'));
  assert.equal(image.prompt, '图'); assert.equal(await image.files[0].text(), 'image'); assert.equal(image.count, 4); assert.equal(image.model, 'M');
  const video = await readCreationDraft('video', scope('formal'));
  assert.equal(video.prompt, '视频草稿'); assert.equal(await video.files[0].text(), 'video');
  await saveCreationDraft('image', { prompt: '迟到的新输入' }, scope('temp'));
  assert.equal((await readCreationDraft('image', scope('formal'))).prompt, '迟到的新输入');
});
test('旧回执不清新草稿，重复迁移不覆盖正式会话新输入，账号失效不迁移', async () => {
  await clearCreationDrafts();
  await saveCreationDraft('image', { prompt: '提交内容' }, scope('temp'));
  const revision = (await readCreationDraft('image', scope('temp'))).draftRevision;
  await saveCreationDraft('image', { prompt: '新输入', count: 2 }, scope('temp'));
  const args = { ownerId: '甲', fromKey: 'temp', toKey: 'formal', mediaType: 'image', submittedRevision: revision };
  assert.equal(await acceptCreationDraftScope({ ...args, isCurrent: () => false }), false);
  assert.equal(await readCreationDraft('image', scope('formal')), null);
  await acceptCreationDraftScope(args);
  assert.equal((await readCreationDraft('image', scope('formal'))).prompt, '新输入');
  await saveCreationDraft('image', { prompt: '正式新输入' }, scope('formal'));
  await acceptCreationDraftScope(args);
  assert.equal((await readCreationDraft('image', scope('formal'))).prompt, '正式新输入');
});
test('临时草稿过期撤销迟到写入；正式会话草稿保留', async () => {
  await clearCreationDrafts();
  await saveCreationDraft('image', { prompt: '临时' }, scope('temp'));
  await saveCreationDraft('image', { prompt: '正式' }, scope('formal'));
  await expireCreationDraftScope(scope('temp'));
  await saveCreationDraft('image', { prompt: '迟到' }, scope('temp'));
  assert.equal(await readCreationDraft('image', scope('temp')), null);
  assert.equal((await readCreationDraft('image', scope('formal'))).prompt, '正式');
});

test('控制器查回受理自动迁移草稿，本地草稿信息不发送到transport', async () => {
  const { createCreationConversationStore } = await import('../src/stores/creationConversationStore.js');
  const { createCreationConversationController } = await import('../src/components/creation/CreationConversationController.js');
  await clearCreationDrafts();
  await saveCreationDraft('image', { prompt: '提交', model: 'M' }, scope('temporary'));
  const revision = (await readCreationDraft('image', scope('temporary'))).draftRevision;
  const store = createCreationConversationStore('甲');
  let sent;
  const controller = createCreationConversationController(store, {
    submit: async (payload) => { sent = payload; throw new Error('丢回执'); },
    findSubmission: async () => ({ requestId: 'r', session: { id: 'formal' }, turn: { id: 't', sessionId: 'formal', sequence: 1 } }),
  });
  await controller.submit({ requestId: 'r', sessionKey: 'temporary', mediaType: 'image', input: { prompt: '提交' }, draftContext: { sessionKey: 'temporary', revision } });
  assert.equal(sent.draftContext, undefined);
  await controller.lookupSubmission('r');
  assert.equal((await readCreationDraft('image', scope('formal'))).prompt, '提交');
  assert.equal((await readCreationDraft('image', scope('formal'))).model, 'M');
  await expireCreationDraftScope(scope('temporary'));
  assert.equal((await readCreationDraft('image', scope('formal'))).model, 'M');
});

test('同一会话跨模式保留素材和提示词，提交后保留，参数与其他会话独立', async () => {
  await clearCreationDrafts();
  const input = createScopedCreationDraftStorage(scope('temp'), undefined, true);
  await input.save('image', { prompt: '创作', files: [new Blob(['图'])], model: '图片模型' });
  const audio = await input.read('dubbing');
  assert.equal(audio.prompt, '创作'); assert.equal(audio.model, undefined);
  await input.save('dubbing', { ...audio, prompt: '改写', model: '配音模型' });
  await acceptCreationDraftScope({ ownerId: '甲', fromKey: 'temp', toKey: 'formal' });
  const formal = createScopedCreationDraftStorage(scope('formal'), undefined, true);
  const image = await formal.read('image');
  assert.equal(image.prompt, '改写'); assert.equal(image.model, '图片模型');
  assert.equal(await image.files[0].text(), '图');
  assert.equal(await createScopedCreationDraftStorage(scope('other'), undefined, true).read('image'), null);
});

test('不支持的参考不参与提交，切回支持的模式后仍可用', async () => {
  const { conversationReferences } = await import('../src/components/creation/CreationFileUtils.js');
  const files = [{ type: 'image/jpeg' }, { type: 'video/mp4' }, { type: 'audio/mpeg' }];
  assert.deepEqual(conversationReferences(files, { genType: 'dubbing' }), []);
  assert.deepEqual(conversationReferences(files, { genType: 'image' }), [files[0]]);
  assert.deepEqual(conversationReferences(files, { genType: 'video', allowsVideoAudio: true }), files);
  assert.equal(files.length, 3);
});

test('新建对话未提交即可切换，重载后按账号恢复，首次受理仅替换对应草稿', async () => {
  const { localConversationIndex } = await import('../src/components/creation/LocalConversationIndex.js');
  const map = new Map();
  const storage = { getItem: key => map.get(key), setItem: (key, value) => map.set(key, value) };
  const index = localConversationIndex('甲', storage);
  index.create('draft:a');
  const draft = createScopedCreationDraftStorage(scope('draft:a'), undefined, true);
  await draft.save('image', { prompt: '晚霞', files: [new Blob(['参考图'])] });
  index.create('draft:b');
  const reloaded = localConversationIndex('甲', storage);
  assert.deepEqual(reloaded.read().map(row => row.id), ['draft:b', 'draft:a']);
  assert.deepEqual(localConversationIndex('乙', storage).read(), []);
  await acceptCreationDraftScope({ownerId:'甲', fromKey:'draft:a', toKey:'server-a'});
  reloaded.remove('draft:a');
  const saved = await createScopedCreationDraftStorage(scope('server-a'), undefined, true).read('video');
  assert.equal(saved.prompt, '晚霞');
  assert.equal(await saved.files[0].text(), '参考图');
  assert.deepEqual(index.read().map(row => row.id), ['draft:b']);
});
