import { readCanvasDocument, serializeCanvasDocument } from './CanvasDocument.js';
import { parseCanvasFile, mergeCanvasFile } from './CanvasFile.js';
import { createCanvasArchive, readCanvasArchive, readCanvasFolder } from './CanvasArchive.js';
const MAX_RECORDS = 2400;
function getCanvasMediaIdentity(value) {
  const materialId = value.materialId || value.liveMaterialAssetId;
  return materialId ? { materialId } : { assetId: value.assetId };
}
const MEDIA = new Set(['image', 'video', 'audio']);
const DATA = /^data:((?:image|video|audio)\/[a-z\d.+-]+);base64,([a-z\d+/]+={0,2})$/i;
const UNSAFE = new Set(['__proto__', 'prototype', 'constructor']);

function fail() { throw new Error('画布文件格式无效或版本不受支持'); }

function checkTree(value, depth = 0) {
  if (depth > 80) fail();
  if (!value || typeof value !== 'object') return;
  for (const [key, item] of Object.entries(value)) {
    if (UNSAFE.has(key)) fail();
    checkTree(item, depth + 1);
  }
}

function separateInputs(value, path, consume) {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((entry, index) => separateInputs(entry, [...path, index], consume));
  const identity = getCanvasMediaIdentity(value);
  if (identity.assetId || identity.materialId) consume(path, identity);
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !['assetId', 'materialId', 'liveMaterialAssetId', 'nodeResults', 'resultAssetViews', 'outputVersion'].includes(key))
    .map(([key, entry]) => [key, separateInputs(entry, [...path, key], consume)]));
}

function separateDocument(document, consume) {
  return { ...document, records: document.records.map((record) => ({
    ...record, props: separateInputs(record.props, [], (path, identity) => consume(record.id, path, identity)),
  })) };
}

function legacyMedia(data) {
  const match = typeof data === 'string' && DATA.exec(data);
  return match ? { contentType: match[1].toLowerCase(), bytesBase64: match[2] } : null;
}

function mediaType(media) {
  if (typeof media?.contentType !== 'string' || !/^(image|video|audio)\/[a-z\d.+-]+$/.test(media.contentType)
    || typeof media.bytesBase64 !== 'string' || media.bytesBase64.length % 4 !== 0
    || !/^[a-z\d+/]+={0,2}$/i.test(media.bytesBase64)) return '';
  return media.contentType.split('/')[0];
}

function validSelection(selection, media, legacy) {
  const { assetId, materialId } = getCanvasMediaIdentity(selection);
  if (selection.mediaKey) return typeof selection.mediaKey === 'string' && media.has(selection.mediaKey) && !selection.materialId && !selection.assetId;
  return Boolean((materialId && !selection.assetId) || (legacy && assetId));
}

function validateFile(file, graph) {
  const records = new Map(file.document.records.map((record) => [record.id, record]));
  const byId = new Map(graph.nodes.map((node) => [node.id, node.type]));
  const media = new Map();
  for (const [key, data] of Object.entries(file.media)) {
    const type = file.version === 3 && /^(image|video|audio)\/[a-z\d.+-]+$/.test(data?.contentType)
      ? data.contentType.split('/')[0] : mediaType(data);
    if (!type || data.contentType === 'image/svg+xml') fail();
    media.set(key, type);
  }
  const knownPositions = new Set();
  for (const { nodeId, path, ...selection } of file.inputs) {
    if (!MEDIA.has(byId.get(nodeId)) || !Array.isArray(path) || !validSelection(selection, media, file.legacy)) fail();
    const key = JSON.stringify([nodeId, path]);
    if (knownPositions.has(key)) fail();
    knownPositions.add(key);
    let position = records.get(nodeId).props;
    for (const part of path) {
      if ((typeof part !== 'string' && !Number.isInteger(part)) || !Object.hasOwn(position ?? {}, part) || UNSAFE.has(part)) fail();
      position = position[part];
    }
    if (!position || typeof position !== 'object' || Array.isArray(position)) fail();
    if (!path.length && selection.mediaKey && media.get(selection.mediaKey) !== byId.get(nodeId)) fail();
  }
  const knownNodes = new Set();
  for (const { nodeId, current, batches } of file.results) {
    if (knownNodes.has(nodeId) || !byId.has(nodeId) || byId.get(nodeId) === 'canvasGroup' || !Array.isArray(batches)) fail();
    knownNodes.add(nodeId);
    if (current !== null && (!Array.isArray(current) || current.length !== 2
      || current.some((value) => !Number.isInteger(value) || value < 0)
      || !batches[current[0]]?.outputs?.[current[1]])) fail();
    for (const batch of batches) {
      if (!Array.isArray(batch?.outputs)) fail();
      const indices = new Set();
      for (const output of batch.outputs) {
        if (!Number.isInteger(output?.index) || output.index < 0 || indices.has(output.index)) fail();
        indices.add(output.index);
        const type = byId.get(nodeId);
        if (type === 'text') {
          if (typeof output.text !== 'string' || output.text.includes('\0') || output.mediaKey || output.materialId) fail();
        } else if (output.text !== undefined || !validSelection(output, media, file.legacy)
          || (output.mediaKey && media.get(output.mediaKey) !== type)) fail();
      }
    }
  }
}

function parsePortable(text, archived = false) {
  let file;
  try { file = JSON.parse(text); } catch { fail(); }
  if (file?.format !== 'miioo-canvas') fail();
  if (!archived && file.version === 3) throw new Error('请选择“导入文件夹”，导入包含 canvas.json 的完整文件夹');
  checkTree(file);
  if (!archived && file.version === 1) return { legacyNodes: parseCanvasFile(text) };
  if (file.version !== (archived ? 3 : 2) || !Array.isArray(file.document?.records) || file.document.records.length > MAX_RECORDS
    || !Array.isArray(file.results) || !Array.isArray(file.inputs) || !file.media || Array.isArray(file.media)
    || typeof file.media !== 'object') fail();
  const graph = readCanvasDocument(file);
  validateFile({ ...file, legacy: false }, graph);
  return { ...file, document: separateDocument(file.document, () => {}) };
}

async function dataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(legacyMedia(reader.result));
    reader.onerror = () => reject(new Error('读取媒体文件失败'));
    reader.readAsDataURL(blob);
  });
}


function resultSnapshot(node) {
  const state = node.data.nodeResults;
  const batches = (state?.batches || []).map(batch => ({ outputs: batch.results
    .filter(result => result.id && (result.assetId || typeof result.content === 'string'))
    .map(result => ({ resultId: result.id, index: result.index, assetId: result.assetId, text: result.content })) }));
  return { batches, currentResultId: state?.currentResultId };
}
export async function exportPortableCanvas(nodes, name, { viewport, fetchMedia = fetch, encode = dataUrl, signal,
  signAsset, canExportAsset, onOmitted = () => {}, archive = false, onProgress = () => {}, onLarge,
} = {}) {
  const zip = archive && createCanvasArchive(signal, onLarge);
  signal?.throwIfAborted();
  const positions = [];
  const document = separateDocument(serializeCanvasDocument(nodes, [], viewport), (nodeId, path, identity) => positions.push({ nodeId, path, identity }));
  const runtime = new Map();
  for (const node of nodes) {
    for (const entry of [node.data.asset, ...Object.values(node.data.resultAssetViews ?? {}), ...(node.data.canvasPendingResult ?? []).map((intent) => intent.asset)]) {
      const assetId = entry?.assetId ?? entry?.asset_id;
      const url = entry?.originalUrl ?? entry?.url;
      if (assetId && url) runtime.set(assetId, url);
    }
  }

  const media = {};
  const keys = new Map();
  const snapshots = nodes.filter(node => node.type !== 'canvasGroup').map(node => [node, resultSnapshot(node)]);
  const ids = new Set(positions.map(item => item.identity.assetId).filter(Boolean));
  for (const [, snapshot] of snapshots) for (const batch of snapshot.batches) for (const output of batch.outputs) {
    if (output.assetId && typeof output.text !== 'string') ids.add(output.assetId);
  }
  const report = () => onProgress('处理素材', 5 + Math.floor(85 * keys.size / ids.size), `${keys.size}/${ids.size}`);
  if (ids.size) report();
  async function download(assetId, signal) {
    signal.throwIfAborted();
    if (canExportAsset && !await canExportAsset(assetId, signal)) {
      return null;
    }
    let url = runtime.get(assetId);
    if (!url?.startsWith('blob:') && signAsset) url = await signAsset(assetId, signal) ?? url;
    if (!url) throw new Error('部分媒体当前无法读取，请更新预览后再导出');
    let response = await fetchMedia(url, { credentials: 'omit', signal });
    if (response.status === 403 && signAsset) {
      const refreshed = await signAsset(assetId, signal);
      if (refreshed) response = await fetchMedia(refreshed, { credentials: 'omit', signal });
    }
    if (!response.ok) throw new Error('媒体读取失败，请重新签发预览后重试');
    return response.blob();
  }
  async function store(assetId, blob) {
    if (!blob) {
      keys.set(assetId, null);
      onOmitted(assetId);
      report();
      return;
    }
    const mediaKey = `media-${keys.size + 1}`;
    const encoded = zip ? { contentType: blob.type } : await encode(blob);
    if (zip) {
      if (!/^(image|video|audio)\/[a-z\d.+-]+$/.test(blob.type)) throw new Error('媒体文件格式无法导出');
      await zip.addMedia(mediaKey, blob);
    } else if (!mediaType(encoded)) throw new Error('媒体文件格式无法导出');
    keys.set(assetId, mediaKey);
    media[mediaKey] = encoded;
    report();
  }

  // 限制同时下载和等待写入的原件数量，压缩包始终按清单顺序写入。
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.throwIfAborted();
  signal?.addEventListener('abort', cancel, { once: true });
  const pending = [];
  async function writeNext() {
    const { id, blob, error } = await pending.shift();
    if (error) throw error;
    controller.signal.throwIfAborted();
    await store(id, blob);
  }
  try {
    for (const id of ids) {
      controller.signal.throwIfAborted();
      pending.push(download(id, controller.signal).then(blob => ({ id, blob }), error => ({ error })));
      if (pending.length === 4) await writeNext();
    }
    while (pending.length) await writeNext();
  } finally {
    signal?.removeEventListener('abort', cancel);
    controller.abort();
  }

  function transferable(value) {
    const { assetId, materialId } = getCanvasMediaIdentity(value);
    if (materialId) return { materialId };
    const mediaKey = keys.get(assetId);
    return mediaKey ? { mediaKey } : null;
  }

  const inputs = [];
  for (const { nodeId, path, identity } of positions) {
    signal?.throwIfAborted();
    const selection = transferable(identity);
    if (selection) inputs.push({ nodeId, path, ...selection });
  }
  const results = [];
  for (const [node, snapshot] of snapshots) {
    signal?.throwIfAborted();
    const batches = [];
    let current = null;
    for (const source of snapshot.batches) {
      const outputs = [];
      for (const output of source.outputs) {
        const value = typeof output.text === 'string' ? { text: output.text } : transferable(output);
        if (!value) continue;
        if (output.resultId === snapshot.currentResultId) current = [batches.length, outputs.length];
        outputs.push({ index: output.index, ...value });
      }
      if (outputs.length) batches.push({ outputs, ...(source.usedInputs?.length ? { usedInputs: source.usedInputs } : {}) });
    }
    if (batches.length) results.push({ nodeId: node.id, current, batches });
  }
  signal?.throwIfAborted();
  onProgress('生成画布文件', 92);
  const file = { format: 'miioo-canvas', version: archive ? 3 : 2, name, document, results, inputs, media };
  const json = JSON.stringify(file);
  onProgress('校验画布数据', 96);
  parsePortable(json, archive);
  return zip ? zip.finish(json) : json;
}

const CANVAS_IMPORT_UPLOAD_CONCURRENCY = 3;
export function decodeCanvasFileMedia(media, referencedKeys) {
  const files = new Map();
  for (const key of referencedKeys) {
    const { contentType, bytesBase64 } = media[key];
    const binary = atob(bytesBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const ext = contentType.split('/')[1].split('+')[0];
    files.set(key, new File([bytes], `canvas-${key}.${ext}`, { type: contentType }));
  }
  return files;
}

export async function uploadCanvasFileMedia(keys, upload, {
  files, signal, uploadedByKey, failedByKey, isLive, onProgress,
}) {
  const remaining = keys.values();
  async function worker() {
    for (const key of remaining) {
      signal?.throwIfAborted();
      if (isLive && !isLive(key)) continue;
      const file = files.get(key);
      try {
        const asset = await upload(file, file.type.split('/')[0], { signal });
        signal?.throwIfAborted();
        uploadedByKey.set(key, asset);
      } catch (error) {
        signal?.throwIfAborted();
        failedByKey.set(key, error);
      }
      onProgress?.();
    }
  }
  await Promise.all(Array.from({ length: CANVAS_IMPORT_UPLOAD_CONCURRENCY }, worker));
}


// 旧文件只有编号时由服务端校验本人是否仍持有；不读取文件内的远程地址。
export async function preparePortableCanvas(text, current, upload, signal, onUpload, confirmMissing) {
  const archive = Array.isArray(text) ? await readCanvasFolder(text)
    : typeof text !== 'string' && await readCanvasArchive(text, signal);
  const file = parsePortable(archive ? archive.text : text, !!archive);
  const { legacyNodes } = file;
  const source = legacyNodes || readCanvasDocument(file.document).nodes;
  if (!source.length || source.length + current.length > MAX_RECORDS) throw new Error('画布为空或合并后超过2400个节点');
  const uploadedByKey = new Map(), failedByKey = new Map();
  if (!legacyNodes) {
    const keys = [...new Set([...file.inputs, ...file.results.flatMap(row => row.batches.flatMap(batch => batch.outputs))]
      .map(item => item.mediaKey).filter(Boolean))];
    const files = archive ? new Map(keys.map(key => [key, archive.media(key, file.media[key].contentType)]))
      : decodeCanvasFileMedia(file.media, keys);
    const available = keys.filter(key => files.get(key));
    const missing = keys.length - available.length;
    if (missing) {
      signal?.throwIfAborted();
      if (!confirmMissing || !await confirmMissing(missing)) return null;
      signal?.throwIfAborted();
      const keep = entry => !entry.mediaKey || files.get(entry.mediaKey);
      file.inputs = file.inputs.filter(keep);
      for (const row of file.results) {
        const selected = row.current && row.batches[row.current[0]].outputs[row.current[1]];
        row.current = null;
        row.batches = row.batches.filter(batch => {
          batch.outputs = batch.outputs.filter(keep);
          return batch.outputs.length;
        });
        row.batches.forEach((batch, i) => {
          const j = batch.outputs.indexOf(selected);
          if (j >= 0) row.current = [i, j];
        });
      }
    }
    const onProgress = () => onUpload?.(uploadedByKey.size, available.length);
    if (available.length) onProgress();
    await uploadCanvasFileMedia(available, upload, { files, signal, uploadedByKey, failedByKey, onProgress });
    if (failedByKey.size) throw failedByKey.values().next().value;
  }
  signal?.throwIfAborted();
  const inputs = new Map(), results = new Map();
  for (const input of file.inputs || []) {
    if (!inputs.has(input.nodeId)) inputs.set(input.nodeId, []);
    inputs.get(input.nodeId).push(input);
  }
  for (const row of file.results || []) results.set(row.nodeId, row);
  const identity = item => item.mediaKey ? { assetId: uploadedByKey.get(item.mediaKey).asset_id }
    : item.materialId ? { materialId: item.materialId } : { assetId: item.assetId };
  const queues = [];
  const prepared = source.map(node => {
    const data = JSON.parse(JSON.stringify(node.data));
    const row = legacyNodes ? resultSnapshot(node) : results.get(node.id);
    let chosen = legacyNodes ? row.batches.flatMap(b => b.outputs).find(o => o.resultId === row.currentResultId)
      : row?.current && row.batches[row.current[0]].outputs[row.current[1]];
    const outputs = row?.batches.flatMap(batch => batch.outputs) || [];
    chosen ||= outputs.at(-1);
    delete data.nodeResults;
    delete data.outputVersion;
    delete data.resultAssetViews;
    const media = outputs.filter(o => o !== chosen);
    if (chosen) media.push(chosen);
    if (node.type === 'text' || node.type === 'canvasGroup') {
      if (chosen) data.content = chosen.text;
      queues.push([]);
      return { ...node, data };
    }
    let main = legacyNodes && data.asset ? { assetId: data.asset.asset_id, materialId: data.asset.liveMaterialAssetId } : null;
    for (const item of inputs.get(node.id) || []) {
      if (!item.path.length) main = item;
      else {
        let target = data;
        for (const part of item.path) {
          if (!Object.hasOwn(target ?? {}, part)) fail();
          target = target[part];
        }
        Object.assign(target, identity(item));
      }
    }
    main = chosen || main;
    if (main && !media.length) media.push(main);
    const id = main && identity(main);
    if (id && !id.assetId && !id.materialId) throw new Error('旧文件缺少素材编号，请从原画布重新导出');
    data.asset = !id ? null : uploadedByKey.get(main.mediaKey) || { asset_type: node.type,
      ...(id.assetId ? { asset_id: id.assetId } : { liveMaterialAssetId: id.materialId }) };
    queues.push(media.map(identity));
    return { ...node, data };
  });
  const nodes = mergeCanvasFile([], prepared);
  const document = serializeCanvasDocument([...current, ...nodes]);
  if (document.businessBindings.length > 4800 || new Blob([JSON.stringify({ document, requestId: crypto.randomUUID(), baseRevision: 2147483647 })]).size > 2097152) {
    throw new Error('合并后画布过大，请拆分后导入');
  }
  return { nodes, queues };
}

// 保存后已有结果的节点先核对历史；并发写入导致冲突时也执行相同校验。
export async function appendPortableHistory(queue, append, read, onProgress, savedVersion = 0, importNode, select) {
  let version = 0;
  let index = 0;
  let pending = queue.slice();
  let targetId;
  const key = value => value.assetId ? `asset:${value.assetId}` : value.materialId ? `material:${value.materialId}` : null;
  async function reconcile(error) {
    const state = await read();
    const outputs = state.batches.flatMap(batch => batch.outputs);
    function rejectHistory(reason, mismatch = null) {
      if (import.meta.env?.DEV) {
        const media = item => ({ 素材编号: item.assetId ?? null, 材料编号: item.materialId ?? null });
        console.warn('[画布导入诊断]', JSON.stringify({
          失败原因: reason, 不匹配序号: mismatch === null ? null : mismatch + 1,
          节点名称: importNode?.data?.label, 节点类型: importNode?.type, 节点编号: importNode?.id,
          后端节点编号: state.nodeId, 导入节点素材编号: importNode?.data?.asset?.asset_id ?? null,
          导入节点材料编号: importNode?.data?.asset?.liveMaterialAssetId ?? null,
          保存前本地版本: importNode?.data?.outputVersion ?? null, 保存后快照版本: savedVersion,
          已确认条数: index, 当前写入版本: version, 后端结果版本: state.outputVersion,
          当前结果编号: state.currentResultId, 待恢复队列: queue.map(media),
          后端结果按核对顺序: outputs.map(item => ({ 结果编号: item.resultId, ...media(item) })),
        }, null, 2));
      }
      throw error;
    }
    if (outputs.length <= index) rejectHistory('后端结果数未超过已确认条数');
    if (outputs.length > queue.length) rejectHistory('后端结果数超过导入队列长度');
    if (!Number.isInteger(state.outputVersion) || state.outputVersion < savedVersion || state.outputVersion <= version) rejectHistory('后端版本异常');
    if (importNode && state.nodeId !== importNode.id) rejectHistory('节点编号不一致');
    const current = outputs.find(o => o.resultId === state.currentResultId);
    if (!current?.resultId) rejectHistory('找不到当前结果');
    // 队尾是导出时选中的素材。优先复用已有选中项，同一编号每次只匹配一条记录。
    const remaining = queue.slice();
    const targetKey = key(queue.at(-1));
    const target = key(current) === targetKey ? current : outputs.find(o => key(o) === targetKey);
    if (target) remaining.pop();
    outputs.forEach((result, i) => {
      if (result === target) return;
      const match = remaining.findIndex(item => key(item) === key(result));
      if (match < 0 || !key(result)) rejectHistory('后端存在额外素材或记录', i);
      remaining.splice(match, 1);
    });
    if (remaining.some(item => !pending.includes(item) && !pending.some(p => key(p) === key(item)))) rejectHistory('已确认的素材发生变化');
    pending = remaining;
    targetId = target?.resultId;
    index = outputs.length;
    version = state.outputVersion;
    onProgress?.(index);
    return state;
  }
  if (savedVersion > 0) {
    const state = await reconcile(new Error('节点已有不同的历史结果，已停止导入以免覆盖'));
    if (index === queue.length && state.currentResultId === targetId) return state;
  }
  while (index < queue.length) {
    try {
      version = await append(pending[0], version);
      pending.shift();
      index++;
    } catch (error) {
      if ((error?.code ?? error?.data?.error?.code ?? error?.body?.error?.code) !== 'OUTPUT_VERSION_CONFLICT') throw error;
      const state = await reconcile(error);
      if (index === queue.length && state.currentResultId === targetId) return state;
      continue;
    }
    onProgress?.(index);
  }
  if (targetId) {
    const selected = await select(targetId, version);
    if (selected.currentResultId !== targetId || selected.outputVersion !== version + 1) throw new Error('未能恢复原选中结果');
    const final = await read();
    if (final.outputVersion !== selected.outputVersion || final.currentResultId !== targetId) throw new Error('节点结果已变化，请刷新画布');
    return final;
  }
}
