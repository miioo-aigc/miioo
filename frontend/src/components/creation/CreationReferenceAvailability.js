/** Explicit source identity only. Media/asset/output IDs are never guessed to be history IDs. */
export function draftReferenceSource(file) {
  const source = file?.resource || file;
  return source?.resource_type && source?.resource_id
    ? { resource_type: source.resource_type, resource_id: source.resource_id } : null;
}

export function referenceUnavailable(file) {
  return file?.referenceUnavailable === true || file?.available === false || file?.status === 'deleted';
}

export function inputReferenceEntries(input) {
  return [
    ...(input.files || []).map((file, index) => ({ key: 'files:' + index, file })),
    ...['firstFrameFile', 'lastFrameFile'].filter(key => input[key]).map(key => ({ key, file: input[key] })),
  ];
}

export function isRemoteReference(file) {
  return Boolean(file && !(file instanceof Blob) && (file.isAsset || draftReferenceSource(file) || file.referenceBinding || file.url || file.previewUrl));
}

/** Injected frontend contract, not an HTTP endpoint. Failure never falls back to cached URLs. */
export async function checkDraftReferences(input, resolve) {
  const entries = inputReferenceEntries(input);
  const statuses = new Map();
  const remote = entries.filter(({ file }) => isRemoteReference(file));
  for (const { key, file } of entries) {
    if (referenceUnavailable(file)) statuses.set(key, { available: false, reason: '参考素材已不可用，请移除或替换' });
  }
  if (!remote.length) return statuses;
  if (typeof resolve !== 'function') throw new Error('参考素材校验服务尚未接入，请移除或替换为本地文件');
  const result = await resolve({ references: remote.map(({ key, file }) => ({ key,
    source: draftReferenceSource(file), referenceBinding: file.referenceBinding || null,
    assetId: file.assetId || null,
  })) });
  if (!Array.isArray(result?.items)) throw new Error('参考素材校验结果无效，请重试');
  for (const { key } of remote) {
    const rows = result.items.filter(item => item.key === key);
    if (rows.length !== 1 || typeof rows[0].available !== 'boolean') throw new Error('参考素材校验结果不完整，请重试');
    if (rows[0].available && (!rows[0].reference || typeof rows[0].reference !== 'object')) throw new Error('参考素材解析缺少有效引用，请重试');
    statuses.set(key, rows[0]);
  }
  return statuses;
}

export async function resolveDraftReferenceInput(input, resolve) {
  const statuses = await checkDraftReferences(input, resolve);
  const replace = (file, key) => {
    const status = statuses.get(key);
    if (status?.available === false || (!status && referenceUnavailable(file))) throw new Error(status?.reason || '参考素材已不可用，请移除或替换');
    // The resolved reference carries its authorized source/binding as well as fresh view URLs.
    return status?.reference ? { ...file, ...status.reference, referenceUnavailable: false, available: true } : file;
  };
  return { ...input, files: (input.files || []).map((file, index) => replace(file, 'files:' + index)),
    firstFrameFile: input.firstFrameFile ? replace(input.firstFrameFile, 'firstFrameFile') : input.firstFrameFile,
    lastFrameFile: input.lastFrameFile ? replace(input.lastFrameFile, 'lastFrameFile') : input.lastFrameFile };
}

export function hasSubmittedReferences(data) {
  return ['refImages', 'refVideos', 'refAudios'].some(key => data?.[key]?.length)
    || Boolean(data?.firstFrameUrl || data?.lastFrameUrl || data?.firstFrameFile || data?.lastFrameFile || data?.referenceBindings?.length);
}

/** Source-history deletion does not invalidate a task's protected bindings. */
export async function resolveSubmittedReferences(transport, destination) {
  if (typeof transport?.resolveTurnReferences !== 'function') throw new Error('本轮参考素材解析服务尚未接入，请稍后重试');
  const result = await transport.resolveTurnReferences({ sessionId: destination.sessionId, turnId: destination.turnId });
  if (!result || !['refImages', 'refVideos', 'refAudios'].every(key => Array.isArray(result[key]))) throw new Error('本轮参考素材解析结果无效');
  const references = [...result.refImages, ...result.refVideos, ...result.refAudios, result.firstFrameFile, result.lastFrameFile].filter(Boolean);
  if (references.some(referenceUnavailable)) throw new Error('本轮存在不可用的参考素材，请通过重新编辑替换');
  return result;
}
