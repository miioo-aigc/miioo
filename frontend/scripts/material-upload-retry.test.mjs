import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement as element, Fragment } from 'react';
import { liveMaterialsApi } from '../src/api/liveMaterials.js';
import { readProjectWrite, runProjectWrite } from '../src/api/projectWriteJournal.js';
import { getAuthSessionUserId, setAuthSession } from '../src/api/request.js';
import { createAssetAsyncScope } from '../src/utils/assetAsyncScope.js';
import { resolvePublicErrorMessage } from '../src/utils/ProviderModelMessages.js';
import { runSeedanceUploadQueue } from '../src/components/assets/SeedanceUploadQueue.js';
import { flush, hookFixture } from './lib/workbench-hook-harness.mjs';

globalThis.window = new EventTarget();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { length: 0, getItem: () => null } });
globalThis.createImageBitmap = async () => ({ close() {} });
const journal = new Map();
Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
  getItem: key => journal.get(key) ?? null,
  setItem: (key, value) => journal.set(key, value),
  removeItem: key => journal.delete(key),
} });
const photo = name => new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], name,
  { type: 'image/png', lastModified: 123 });
const busy = Object.assign(new Error('MATERIAL_BUSY'), { code: 'MATERIAL_BUSY', status: 409 });
const busyMessage = '素材正在处理中，请稍后重试';
const guidance = '该素材没有本地原件，请重新上传原文件提交审核';

function uploads(t, initial) {
  const groupId = crypto.randomUUID();
  setAuthSession({ userId: groupId, sessionId: 'fixture' });
  journal.clear();
  const counts = { tickets: 0, puts: 0, completed: 0, registrations: [], polls: 0 };
  const success = { operationId: 'op', state: 'succeeded', resultLocalId: 'item' };
  const root = '/api/v1/materials';
  let assetId;
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    if (path === '/api/v1/assets/uploads') {
      counts.tickets++;
      assetId = counts.tickets === 1 ? 'source' : 'replacement';
      return Response.json({ assetId, uploadUrl: 'https://cos.invalid/' + assetId, uploadHeaders: {} });
    }
    if (path === 'https://cos.invalid/' + assetId && options.method === 'PUT') {
      counts.puts++;
      return new Response();
    }
    if (path === '/api/v1/assets/' + assetId + '/complete') {
      counts.completed++;
      return Response.json({ assetId, status: 'ready' });
    }
    if (path === root + '/groups/' + groupId + '/materials' && options.method === 'POST') {
      counts.registrations.push(JSON.parse(options.body).assetId);
      if (counts.registrations.length === 1) return initial;
      return Response.json({ operation: success });
    }
    if (path === root + '/operations/op') {
      counts.polls++;
      return Response.json(success);
    }
    if (path === root + '/items/item') return Response.json({ materialId: 'item', groupId, state: 'processing', assetType: 'image' });
    throw new Error('Unexpected request ' + path);
  });
  return { counts, groupId };
}

test('写入日志只按可选回调保留明确拒绝的进度，不依赖业务前缀', async () => {
  setAuthSession({ userId: crypto.randomUUID(), sessionId: 'fixture' });
  const fail = async (record, save) => {
    record.assetId = 'source';
    save();
    throw busy;
  };
  await assert.rejects(runProjectWrite('material-upload:default', {}, fail), busy);
  assert.equal(readProjectWrite('material-upload:default'), null);
  await assert.rejects(runProjectWrite('custom', {}, fail, {
    keepOnError: (record, error) => record.assetId === 'source' && error === busy,
  }), busy);
  assert.equal(readProjectWrite('custom').assetId, 'source');
  await runProjectWrite('custom', {}, async () => 'done');
  assert.equal(readProjectWrite('custom'), null);
});

for (const [status, code] of [
  [404, 'ASSET_NOT_FOUND'], [409, 'ASSET_NOT_READY'], [410, 'ASSET_EXPIRED'],
  [409, 'ASSET_SOURCE_CHANGED'], [409, 'ASSET_SIZE_MISMATCH'], [400, 'ASSET_INPUT_INVALID'],
  [400, 'MATERIAL_IMAGE_INVALID'], [400, 'MATERIAL_VIDEO_INVALID'], [404, 'MATERIAL_NOT_FOUND'],
  [400, 'BODY_INVALID'],
]) {
  test(`登记返回 ${status} ${code} 时清理失效原件，重选后重新上传 COS`, async t => {
    const { counts, groupId } = uploads(t, Response.json({ error: { code, message: code } }, { status }));
    const send = () => liveMaterialsApi.uploadAsset(groupId, photo('retry.png'), 'image');
    await assert.rejects(send(), { status, code });
    assert.equal(journal.size, 0);
    assert.deepEqual(counts, { tickets: 1, puts: 1, completed: 1, registrations: ['source'], polls: 0 });
    assert.equal((await send()).id, 'item');
    assert.deepEqual(counts, { tickets: 2, puts: 2, completed: 2, registrations: ['source', 'replacement'], polls: 0 });
    assert.equal(journal.size, 0);
  });
}

function props(node, type) {
  if (node?.type === type || node?.type?.name === type) return node.props;
  for (const child of [node?.props?.children].flat(Infinity)) {
    if (child && typeof child === 'object') {
      const match = props(child, type);
      if (match) return match;
    }
  }
}

for (const type of ['REAL', 'AIGC']) {
  test(type + ' 批量上传被拒绝时显示中文，重选原件只重试登记', async t => {
    const { counts, groupId } = uploads(t, Response.json({ error: { code: 'MATERIAL_BUSY', message: 'MATERIAL_BUSY' } }, { status: 409 }));
    const scope = createAssetAsyncScope();
    const messages = [];
    const api = { ...liveMaterialsApi, listGroups: async () => [{ id: groupId, group_type: type }], listAssets: async () => [] };
    const components = 'Tabs Button CreateCard AssetFolderGrid SeedanceFolderCard SeedanceFolderDetail AddVirtualGroupCard DotsLoading CreationLiveMaterialModal SeedanceResolutionDialog SeedanceAssetPreviewModal AssetPickerModal ConfirmDialog AssetReadFailure ASSET_CARD_ASPECT_RATIO'.split(' ');
    let load;
    const panel = await hookFixture('../../src/components/assets/SeedanceAssetLibraryPanel.jsx', 'SeedanceAssetLibraryPanel', {
      element, Fragment, getAuthSessionUserId, runSeedanceUploadQueue, resolvePublicErrorMessage,
      useAssetAsyncScope: () => scope.capture, validateSeedanceUpload: async () => ({ type: 'image' }),
      setTimeout: fn => { load = fn; }, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
      showGlobalToast: message => messages.push(message), console: { warn() {} },
      ...Object.fromEntries(components.map(name => [name, name])),
    });
    t.after(() => { panel.unmount(); scope.dispose(); });
    const render = kind => props(panel.render({ api, initialTab: type === 'REAL' ? 'real' : 'virtual' }), kind);
    render('Tabs');
    await load();
    await render('SeedanceFolderCard').onOpen();
    await render('SeedanceFolderDetail').onUpload([photo('face.png')]);
    const notice = render('ConfirmDialog');
    assert.equal(notice.description, '上传成功 0 个，失败 1 个。face.png：素材正在处理中，请稍后重试');
    assert.equal(journal.size, 1);
    assert.equal(JSON.parse([...journal.values()][0]).assetId, 'source');
    notice.onConfirm();
    await render('SeedanceFolderDetail').onUpload([photo('face.png')]);
    assert.equal(render('ConfirmDialog'), undefined);
    assert.deepEqual(counts, { tickets: 1, puts: 1, completed: 1, registrations: ['source', 'source'], polls: 0 });
    assert.equal(journal.size, 0);

    api.uploadAsset = async (_, file) => {
      if (file.name === 'invalid.png') throw new Error('图片尺寸不符');
      return { id: 'another' };
    };
    await render('SeedanceFolderDetail').onUpload([photo('ok.png'), photo('invalid.png')]);
    assert.equal(render('ConfirmDialog').description, '上传成功 1 个，失败 1 个。成功素材已提交认证审核。invalid.png：图片尺寸不符');

    const asset = { id: 'expired' };
    for (const [error, expected] of [[busy, busyMessage], [new Error(guidance), guidance]]) {
      api.reauthenticate = async () => { throw error; };
      const retry = render('SeedanceFolderDetail').onReauthenticate;
      assert.deepEqual(await retry(asset, { batch: true }), { error: expected });
      await retry(asset);
      assert.equal(messages.at(-1), expected);
      await flush();
    }
  });
}

test('创作弹窗上传显示占用原因，过期请求不弹提示', async t => {
  const scope = createAssetAsyncScope();
  const messages = [];
  const api = {
    listGroups: async () => [{ id: 'group' }],
    listAssets: async () => [],
    uploadAsset: async () => { throw busy; },
  };
  const modal = await hookFixture('../../src/components/creation/CreationLiveMaterialModal.jsx', 'CreationLiveMaterialModal', {
    element, Fragment, resolvePublicErrorMessage, document: { body: {} }, createPortal: node => node,
    useAssetAsyncScope: () => scope.capture, validateSeedanceUpload: async () => ({ type: 'image' }),
    showGlobalToast: message => messages.push(message), ListLoading: 'ListLoading', Button: 'Button',
  });
  t.after(() => { modal.unmount(); scope.dispose(); });
  const render = kind => props(modal.render({ api, open: true }), kind);
  render('GroupCard');
  await flush();
  await render('GroupCard').onClick();
  const upload = () => render('input').onChange({ target: { files: [photo('face.png')] } });
  await upload();
  api.uploadAsset = async () => { throw new Error(guidance); };
  await upload();
  assert.deepEqual(messages, [busyMessage, guidance]);
  const delayed = Promise.withResolvers();
  api.uploadAsset = () => delayed.promise;
  const pending = upload();
  await flush();
  scope.dispose();
  delayed.reject(busy);
  await pending;
  assert.deepEqual(messages, [busyMessage, guidance]);
});

test('主体定稿认证显示占用中文、原始指引或提交失败兜底', async t => {
  const messages = [];
  const errors = [busy, new Error('请先设置角色定稿图'), new Error()];
  const page = await hookFixture('../../src/pages/SubjectPage.jsx', 'SubjectPage', {
    element, useEffect() {}, getSubjectGenerationScope: () => ({}),
    resolvePublicErrorMessage, getAuthSessionGeneration: () => 1,
    showGlobalToast: message => messages.push(message),
    apiBindSubjectFinalAsset: async () => { throw errors.shift(); },
    SubjectWorkspace: 'SubjectWorkspace', SubjectEmptyIcons: 'SubjectEmptyIcons',
    SubjectEditorSlot: 'SubjectEditorSlot', BatchGenerateModal: 'BatchGenerateModal',
  });
  t.after(() => page.unmount());
  const subject = { id: 'character', primaryAssetId: 'primary' };
  const view = page.render({ projectId: 'project', chars: [subject] });
  for (let i = 0; i < 3; i++) await view.props.gridProps.onCertificationClick(subject, { id: 'group' });
  assert.deepEqual(messages, [busyMessage, '请先设置角色定稿图', '真人认证提交失败，请重试']);
});

for (const state of ['failed', 'unknown']) {
  test('登记 ' + state + ' 保留原件，未知结果只查询原操作', async t => {
    const { counts, groupId } = uploads(t, Response.json({ operation: { operationId: 'op', state } }, { status: 202 }));
    const send = () => liveMaterialsApi.uploadAsset(groupId, photo('retry.png'), 'image');
    await assert.rejects(send(), error => state === 'unknown' ? error.operation?.state === state : error.operationTerminal);
    assert.equal((await send()).id, 'item');
    assert.deepEqual(counts, { tickets: 1, puts: 1, completed: 1,
      registrations: state === 'unknown' ? ['source'] : ['source', 'source'], polls: state === 'unknown' ? 1 : 0 });
    assert.equal(journal.size, 0);
  });
}
