import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeCanvasDocument, readCanvasDocument } from '../src/components/canvas/CanvasDocument.js';
import { createCanvasNode } from '../src/components/canvas/canvasNodeUtils.js';
import { resolveCanvasDocumentAssets } from '../src/components/canvas/CanvasAssetResolver.js';
import { createCanvasSaveSession } from '../src/components/canvas/CanvasSaveSession.js';
import { sanitizeCanvasPromptHtml, serializeCanvasPromptHtml } from '../src/components/canvas/CanvasPromptSnapshot.js';

const assetId = '12345678-1234-1234-1234-123456789abc';

test('刷新后下载原图优先于预览，并独立保留原图与缩略图', async () => {
  const nodes = [{ id: 'image', type: 'image', data: { asset: { asset_id: assetId } } }];
  const restored = await resolveCanvasDocumentAssets('canvas', nodes, async () => ({ items: [{
    asset_id: assetId, availability: 'ready', media_type: 'image',
    preview_url: '/preview.webp', thumbnail_url: '/thumb.webp', download_url: '/full.png',
  }] }));
  assert.equal(restored[0].data.asset.originalUrl, '/full.png');
  assert.equal(restored[0].data.asset.url, '/full.png');
  assert.equal(restored[0].data.asset.previewUrl, '/preview.webp');
  assert.equal(restored[0].data.asset.thumbnailUrl, '/thumb.webp');
});

test('四类节点、组合、完整业务参数和引用往返，媒体地址与运行态不持久化', () => {
  const nodes = ['text', 'image', 'video', 'audio'].map((type) => createCanvasNode(type, { x: 20, y: 30 }, type));
  nodes[1].parentId = 'group';
  nodes[1].data = { ...nodes[1].data, model: 'model', ratio: '16:9', referenceInputs: [{ sourceId: 'video', slot: 3 }],
    asset: { asset_id: assetId, url: 'https://private.test/file', source: 'upload' },
    settings: { file_url: 'https://private.test/file', enabled: true, nested: ['blob:secret', { previewUrl: 'secret', count: 2 }] } };
  nodes.push({ id: 'group', type: 'canvasGroup', position: { x: 50, y: 70 }, style: { width: 600, height: 400 }, data: { stacked: true, stackMembers: ['derived'] } });
  const before = JSON.stringify(nodes);
  const document = serializeCanvasDocument(nodes, [], { x: 1, y: 2, zoom: 0.5 });
  assert.equal(JSON.stringify(nodes), before);
  assert.ok(!JSON.stringify(document).includes('private.test'));
  assert.ok(!JSON.stringify(document).includes('blob:'));
  assert.ok(!JSON.stringify(document).includes('stackMembers'));
  const restored = readCanvasDocument({ document });
  const image = restored.nodes.find((node) => node.id === 'image');
  assert.equal(image.data.ratio, '16:9');
  assert.equal(image.data.asset.asset_id, assetId);
  assert.deepEqual(image.data.referenceInputs, [{ sourceId: 'video', slot: 3 }]);
  assert.equal(image.parentId, 'group');
  assert.equal(restored.nodes.find((node) => node.id === 'group').style.width, 600);
  assert.ok(restored.nodes.findIndex((node) => node.id === 'group') < restored.nodes.indexOf(image));
  assert.deepEqual(restored.viewport, { x: 1, y: 2, zoom: 0.5 });
});

test('非法素材、未知格式和错误引用拒绝处理，不静默丢内容', () => {
  const node = createCanvasNode('image');
  node.data.asset = { asset_id: 'temporary', url: 'blob:temp' };
  assert.throws(() => serializeCanvasDocument([node]), /永久编号/);
  assert.throws(() => readCanvasDocument({ document: { other: true } }), /文档格式/);
  node.data.asset = null;
  node.data.referenceInputs = {};
  assert.throws(() => serializeCanvasDocument([node]), /数组/);
});

test('恢复后移除素材或解散组合，再保存不复活旧协议身份', () => {
  const node = createCanvasNode('image', undefined, 'image');
  node.data.asset = { asset_id: assetId, asset_type: 'image' };
  node.parentId = 'group';
  const group = { id: 'group', type: 'canvasGroup', position: { x: 0, y: 0 }, data: {}, style: { width: 400, height: 300 } };
  const restored = readCanvasDocument({ document: serializeCanvasDocument([group, node]) }).nodes.find((item) => item.id === 'image');
  restored.data.asset = null;
  delete restored.parentId;
  const props = serializeCanvasDocument([restored]).records[0].props;
  assert.equal(props.assetId, undefined);
  assert.equal(props.assetType, undefined);
  assert.equal(props.parentId, undefined);
});

test('旧绑定恢复媒体引用，显式空引用不从绑定复活', () => {
  const document = serializeCanvasDocument([createCanvasNode('image', undefined, 'a'), createCanvasNode('video', undefined, 'b')]);
  document.businessBindings = [{ fromId: 'a', toId: 'b', order: 0 }];
  assert.deepEqual(readCanvasDocument({ document }).nodes[1].data.referenceInputs, [{ sourceId: 'a', slot: 0 }]);
  document.records[1].props.referenceInputs = [];
  assert.deepEqual(readCanvasDocument({ document }).nodes[1].data.referenceInputs, []);
  document.records[0].props.parentId = 'unknown';
  assert.throws(() => readCanvasDocument({ document }), /组合关系/);
});

test('素材按200个分批恢复，失效状态不泄露地址，缺项不静默成功', async () => {
  const nodes = Array.from({ length: 201 }, (_, index) => ({ id: String(index), data: { asset: { asset_id: String(index), asset_type: 'image' } } }));
  const batches = [];
  const restored = await resolveCanvasDocumentAssets('canvas', nodes, async (_, ids) => {
    batches.push(ids.length);
    return { items: ids.map((id) => ({ asset_id: id, availability: ['ready', 'trashed', 'forbidden', 'missing'][Number(id) % 4], original_url: 'https://private.test', title: 'private' })) };
  });
  assert.deepEqual(batches, [200, 1]);
  assert.equal(restored[0].data.asset.url, 'https://private.test');
  assert.equal(restored[1].data.asset.availability, 'trashed');
  assert.equal(restored[2].data.asset.url, undefined);
  assert.equal(restored[3].data.asset.name, undefined);
  await assert.rejects(resolveCanvasDocumentAssets('canvas', nodes, async () => ({ items: [] })), /可用状态/);
});

test('图片视频保存刷新后恢复相对媒体地址，保留永久编号且地址不写回文档', async () => {
  const nodes = ['image', 'video'].map((type) => {
    const node = createCanvasNode(type, undefined, type);
    node.data.asset = { asset_id: assetId, asset_type: type, source: 'upload', url: '/uploads/old' };
    return node;
  });
  const document = serializeCanvasDocument(nodes);
  const before = JSON.stringify(document);
  const restored = await resolveCanvasDocumentAssets('canvas', readCanvasDocument({ document }).nodes, async () => ({
    items: [{ asset_id: assetId, availability: 'ready', original_url: '/uploads/original.mp4?token=signed',
      preview_url: 'uploads/preview.mp4', poster_url: '/uploads/poster.jpg' }],
  }), { normalizeMediaUrl: (value) => `https://media.test${value}` });
  for (const node of restored) {
    assert.equal(node.data.asset.url, 'https://media.test/uploads/original.mp4?token=signed');
    assert.equal(node.data.asset.previewUrl, 'https://media.test/uploads/preview.mp4');
    assert.equal(node.data.asset.posterUrl, 'https://media.test/uploads/poster.jpg');
    assert.equal(node.data.asset.asset_id, assetId);
    assert.equal(node.data.asset.asset_type, node.type);
    assert.equal(node.data.asset.source, 'upload');
  }
  const saved = serializeCanvasDocument(restored);
  assert.equal(JSON.stringify(document), before);
  assert.ok(!JSON.stringify(saved).includes('media.test'));
  assert.ok(!JSON.stringify(saved).includes('/uploads/'));
  assert.equal(readCanvasDocument({ document: saved }).nodes[1].data.asset.asset_id, assetId);
});

test('素材恢复支持预览及受控下载相对地址，同时拒绝危险或缺失的可用地址', async () => {
  const nodes = [{ id: 'image', data: { asset: { asset_id: assetId } } }];
  const restore = (fields, availability = 'ready') => resolveCanvasDocumentAssets('canvas', nodes, async () => ({
    items: [{ asset_id: assetId, availability, ...fields }],
  }));
  for (const fields of [
    { original_url: 'javascript:alert(1)', preview_url: '/uploads/preview.jpg' },
    { download_url: '/api/media/downloads/token?expires=10' },
    { original_url: 'https://cdn.test/image.jpg?signed=1' },
  ]) {
    const [node] = await restore(fields);
    assert.equal(node.data.asset.url, fields.preview_url || fields.download_url || fields.original_url);
  }
  for (const original_url of [undefined, '', '  ', 'javascript:alert(1)', 'data:image/png;base64,abc', 'blob:temp', '//external.test/a', 'http://[invalid']) {
    await assert.rejects(restore({ original_url }), /缺少有效媒体地址/);
    await assert.rejects(restore({ original_url }, 'trashed'), /缺少有效媒体地址/);
  }
  const [hidden] = await restore({ original_url: '/uploads/private.jpg', poster_url: '/uploads/private.jpg' }, 'forbidden');
  assert.equal(hidden.data.asset.asset_id, assetId);
  assert.equal(hidden.data.asset.url, undefined);
  assert.equal(hidden.data.asset.posterUrl, undefined);
  assert.equal(nodes[0].data.asset.url, undefined);
});

test('丢响应后先重放原请求，新编辑在确认版本后以新幂等键提交', async () => {
  const calls = [];
  let fail = true;
  let counter = 0;
  const session = createCanvasSaveSession(async (_, body) => {
    calls.push(body);
    if (fail) { fail = false; throw new Error('network'); }
    return { revision: calls.length };
  }, () => `save-${++counter}`);
  await assert.rejects(session.save('c', 0, { content: 'a' }), /network/);
  await session.save('c', 0, { content: 'b' });
  assert.deepEqual(calls[0], calls[1]);
  assert.equal(calls[2].clientSaveId, 'save-2');
  assert.equal(calls[2].baseRevision, 2);
  await Promise.all([session.save('c', 0, { content: 'c' }), session.save('c', 0, { content: 'd' })]);
  assert.equal(calls[3].baseRevision, 3);
  assert.equal(calls[4].baseRevision, 4);
});

test('版本冲突不改用服务器版本覆盖原文档', async () => {
  const calls = [];
  let counter = 0;
  const session = createCanvasSaveSession(async (_, body) => {
    calls.push(body);
    if (calls.length === 1) throw Object.assign(new Error('冲突'), { status: 409 });
    return { revision: body.baseRevision + 1 };
  }, () => `save-${++counter}`);
  await assert.rejects(session.save('c', 2, { value: 1 }), /冲突/);
  await session.save('c', 9, { value: 2 });
  assert.notEqual(calls[0].clientSaveId, calls[1].clientSaveId);
  assert.equal(calls[1].clientSaveId, 'save-2');
  assert.equal(calls[1].baseRevision, 9);
});

test('失效素材永久失败不重放，下一次编辑提交新的幂等请求', async () => {
  const calls = [];
  let counter = 0;
  const session = createCanvasSaveSession(async (_, body) => {
    calls.push(body);
    if (calls.length === 1) throw Object.assign(new Error('画布引用了不可用的素材'), {
      status: 404,
      code: 'ASSET_UNAVAILABLE',
      detail: { asset_ids: [assetId] },
    });
    return { revision: body.baseRevision + 1 };
  }, () => `save-${++counter}`);
  await assert.rejects(session.save('c', 7, { value: 'bad' }), /不可用的素材/);
  await session.save('c', 7, { value: 'cleaned' });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].clientSaveId, 'save-2');
  assert.notDeepEqual(calls[1].document, calls[0].document);
});


test('四类节点提示词及编辑快照保存后恢复，主动清空不恢复旧草稿', () => {
  for (const type of ['text', 'image', 'video', 'audio']) {
    const node = createCanvasNode(type, { x: 0, y: 0 }, type);
    node.data.prompt = '第一行提示词\n第二行';
    node.data.promptSnapshot = { requestText: node.data.prompt, html: '第一行提示词<div>第二行</div>' };
    node.data.creationPanelOpen = true;
    const restored = readCanvasDocument(JSON.parse(JSON.stringify(serializeCanvasDocument([node])))).nodes[0];
    assert.equal(restored.data.prompt, node.data.prompt);
    assert.deepEqual(restored.data.promptSnapshot, node.data.promptSnapshot);
    assert.equal(restored.data.creationPanelOpen, false);
    restored.data.prompt = '';
    restored.data.promptSnapshot = { requestText: '', html: '' };
    const cleared = readCanvasDocument(serializeCanvasDocument([restored])).nodes[0];
    assert.equal(cleared.data.prompt, '');
    assert.equal(cleared.data.promptSnapshot.html, '');
  }
});

test('文本自定义尺寸保存与读取保持一致，旧文本保持默认尺寸', () => {
  const node = { ...createCanvasNode('text', undefined, 'resized-text'), width: 420, height: 384 };
  const restored = readCanvasDocument(serializeCanvasDocument([node])).nodes[0];
  assert.equal(restored.width, 420);
  assert.equal(restored.height, 384);
  const legacy = readCanvasDocument(serializeCanvasDocument([createCanvasNode('text', undefined, 'legacy-text')])).nodes[0];
  assert.equal(legacy.width, 240);
  assert.equal(legacy.height, 264);
});

test('连续调整文本尺寸只生成一条历史，撤销和重做恢复宽高', async () => {
  const { createCanvasHistory } = await import('../src/components/canvas/CanvasHistory.js');
  const history = createCanvasHistory([createCanvasNode('text', undefined, 'text')]);
  history.begin();
  for (const width of [300, 360, 420]) history.setNodes(nodes => nodes.map(node => ({ ...node, width, height: 384, resizing: true })));
  history.setNodes(nodes => nodes.map(node => ({ ...node, resizing: false })));
  history.end();
  history.undo();
  assert.equal(history.getSnapshot().nodes[0].width, 240);
  assert.equal(history.getSnapshot().nodes[0].height, 264);
  assert.equal(history.getSnapshot().canUndo, false);
  history.redo();
  assert.equal(history.getSnapshot().nodes[0].width, 420);
  assert.equal(history.getSnapshot().nodes[0].height, 384);
});


test('多条连线保存时编号合法且唯一，重开后保留文本引用顺序和媒体槽位', () => {
  const nodes = ['text', 'text', 'image', 'video'].map(type => createCanvasNode(type, { x: 12, y: 36 }));
  const refs = [nodes[1].id, nodes[0].id];
  const slots = [{ sourceId: nodes[2].id, slot: 1 }];
  Object.assign(nodes[3].data, { textSourceIds: refs, referenceInputs: slots });
  const document = serializeCanvasDocument(nodes);
  const bindings = document.businessBindings;
  assert.equal(new Set(bindings.map(item => item.id)).size, 3);
  for (const item of bindings) assert.match(item.id, /^[a-zA-Z0-9_-]{1,64}$/);
  assert.deepEqual(bindings.filter(item => item.role === 'prompt').map(item => [item.fromId, item.order]), [[refs[0], 0], [refs[1], 1]]);
  const restored = readCanvasDocument({ document }).nodes.find(node => node.id === nodes[3].id);
  assert.deepEqual(restored.data.textSourceIds, refs);
  assert.deepEqual(restored.data.referenceInputs, slots);
  assert.deepEqual(serializeCanvasDocument(nodes).businessBindings, bindings);
});


test('文本连图片保存时按上游类型分组，重开后仍能断开文本并保留图片', () => {
  const text = createCanvasNode('text', {x:669,y:555}, 'canvas-text-1797408720041-q1vrh2');
  text.data.content = '你';
  const image = createCanvasNode('image', {x:993,y:560}, 'canvas-image-1797408722841-soealt');
  image.data.imageSourceIds = [text.id];
  const first = serializeCanvasDocument([text, image]);
  assert.deepEqual(first.records[1].props.textSourceIds, [text.id]);
  assert.deepEqual(first.records[1].props.imageSourceIds, []);
  assert.equal(first.businessBindings[0].role, 'prompt');
  assert.deepEqual(readCanvasDocument({document:first}).nodes[1].data.imageSourceIds, [text.id]);
  const ref = createCanvasNode('image', {x:0,y:0}, 'ref');
  image.data.imageSourceIds.push(ref.id);
  const mixed = serializeCanvasDocument([text, image, ref]);
  assert.deepEqual(mixed.businessBindings.map(b => b.order), [0,0]);
  assert.deepEqual(mixed.records[1].props.imageSourceIds, [ref.id]);
  const {nodes} = readCanvasDocument({document:mixed});
  nodes[1].data.imageSourceIds = nodes[1].data.imageSourceIds.filter(id => id !== text.id);
  assert.deepEqual(serializeCanvasDocument(nodes).businessBindings.map(b => b.fromId), [ref.id]);
});

test('提示词素材标签只序列化引用身份，不把交互按钮、SVG 和内联样式写入画布', () => {
  const dirtyHtml = '<div><span data-file-ref="asset-node" data-file-name="主角.png" data-remove-visible="true" style="color:#2DC3E1">主角.png<span data-file-remove="true"><svg xmlns="http://www.w3.org/2000/svg"><path d="M1 1L7 7"/></svg></span></span><br style="display:none">第二行</div>';
  const sanitized = sanitizeCanvasPromptHtml(dirtyHtml);
  assert.equal(
    sanitized,
    '<div><span class="creation-prompt-reference-tag" contenteditable="false" data-file-ref="asset-node" data-file-name="主角.png">主角.png</span><br>第二行</div>',
  );
  assert.doesNotMatch(sanitized, /svg|https?:|data:|style=|data-file-remove|data-remove-visible/i);

  const textNode = (value) => ({ nodeType: 3, nodeValue: value });
  const elementNode = (tagName, dataset, childNodes, textContent = '') => ({
    nodeType: 1, tagName, dataset, childNodes, textContent,
  });
  const removeButton = elementNode('SPAN', { fileRemove: 'true' }, [], '');
  const fileTag = elementNode('SPAN', { fileRef: 'asset-node', fileName: '主角.png', removeVisible: 'true' }, [
    elementNode('SPAN', {}, [textNode('主角.png')], '主角.png'),
    removeButton,
  ], '主角.png');
  const editor = elementNode('DIV', {}, [
    fileTag,
    elementNode('SPAN', { dubbingInlineTag: 'pause', dubbingInlineValue: '1s' }, [textNode('1s')], '1s'),
  ], '主角.png1s');
  assert.equal(
    serializeCanvasPromptHtml(editor),
    '<span class="creation-prompt-reference-tag" contenteditable="false" data-file-ref="asset-node" data-file-name="主角.png">主角.png</span><span class="creation-prompt-inline-tag creation-prompt-inline-tag--pause" contenteditable="false" data-dubbing-inline-tag="pause" data-dubbing-inline-value="1s">1s</span>',
  );
});

test('画布保存主动清理旧提示词快照中的协议地址，读取后仍保留素材引用和清空结果', () => {
  const node = createCanvasNode('video', { x: 0, y: 0 }, 'video-node');
  node.data.prompt = '参考 @主角.png 生成';
  node.data.promptSnapshot = {
    requestText: '参考 主角.png 生成',
    html: '<div>参考 <span data-file-ref="image-node" data-file-name="主角.png" style="color:#2DC3E1">主角.png<span data-file-remove="true"><svg xmlns="http://www.w3.org/2000/svg"></svg></span></span></div>',
  };
  const document = serializeCanvasDocument([node]);
  const serializedJson = JSON.stringify(document);
  assert.doesNotMatch(serializedJson, /(?:https?|blob|data):|<svg|style=|data-file-remove|data-remove-visible/i);
  assert.match(serializedJson, /creation-prompt-reference-tag/);
  assert.match(serializedJson, /data-file-ref/);

  const restored = readCanvasDocument(JSON.parse(serializedJson)).nodes[0];
  assert.match(restored.data.promptSnapshot.html, /data-file-ref="image-node"/);
  restored.data.prompt = '';
  restored.data.promptSnapshot = { requestText: '', html: '' };
  const cleared = readCanvasDocument(serializeCanvasDocument([restored])).nodes[0];
  assert.equal(cleared.data.prompt, '');
  assert.equal(cleared.data.promptSnapshot.html, '');
});
