const root = '/v1/personal-library';
const history = '/v1/asset-history';
const crumbs = (path = []) => (path || []).filter(x => x.folderId).map(x => ({ ...x, id: x.folderId }));

function media(row, preview) {
  const data = preview || {};
  const seconds = data.durationSeconds ?? row.durationSeconds;
  return {
    id: row.assetId, asset_id: row.assetId, content_type: row.contentType || data.contentType,
    original_url: data.originalUrl, preview_url: data.previewVideoUrl || data.originalUrl,
    thumbnail_url: data.thumbnailUrl || data.posterUrl, width: data.width ?? row.width,
    height: data.height ?? row.height, duration_ms: seconds == null ? undefined : seconds * 1000,
    transcript: data.transcript ?? row.transcript,
  };
}

function node(row, preview) {
  const folder = row.kind === 'folder' || (!row.libraryItemId && row.folderId);
  return {
    ...row, id: folder ? row.folderId : row.libraryItemId, node_type: folder ? 'folder' : 'item',
    version: row.revision, parent_id: row.parentId, folder_id: row.folderId, display_depth: row.displayDepth,
    asset_id: row.assetId, media_type: row.mediaType, path: crumbs(row.path), size_bytes: row.size,
    ...(folder ? {} : { media: media(row, preview) }),
  };
}

export function personalAssets(request, query, write, upload, sessionSignal, outputs) {
  const post = (path, body, signal) => request(path, { method: 'POST', body, signal });
  async function page({ folderId, q, cursor, limit = 20, signal } = {}) {
    signal = sessionSignal(signal);
    const path = q == null ? '/nodes' : '/search';
    const result = await request(root + path + query({ folderId: q == null ? folderId : undefined, q, cursor, limit }), { signal });
    const assetIds = [...new Set(result.items.map(x => x.assetId).filter(Boolean))];
    const previews = new Map();
    if (assetIds.length) {
      try {
        signal?.throwIfAborted();
        const data = await post('/v1/assets/resolve', { assetIds }, signal);
        for (const asset of data.assets) if (asset.available) previews.set(asset.assetId, asset);
      } catch (error) {
        if (signal?.aborted || error.name === 'AbortError' || error.status === 401) throw error;
        // A preview failure must not hide files or prevent directory navigation.
      }
    }
    return { ...result, items: result.items.map(x => node(x, previews.get(x.assetId))),
      breadcrumb: crumbs(result.breadcrumbs), next_cursor: result.nextCursor };
  }
  const rename = kind => async ({ id, name, version }, { signal } = {}) => node(await request(
    root + '/' + kind + '/' + encodeURIComponent(id), { method: 'PATCH', body: { name, baseRevision: version }, signal }));
  const transfer = action => (items, targetFolderId, options) => write(root + '/' + action, { items, targetFolderId }, options);
  return {
    history: {
      async list({ type = 'all', cursor, limit = 20, signal } = {}) {
        const current = sessionSignal(signal);
        const result = await request(history + query({ mediaType: type === 'all' ? undefined : type, cursor, limit }), { signal });
        current.throwIfAborted();
        result.items.forEach(x => outputs?.remember(x));
        return { next_cursor: result.nextCursor, items: result.items.map(x => ({
          ...x, id: x.historyId, asset_id: x.assetId, media_type: x.mediaType, name: x.displayName,
          completed_at: x.completedAt, prompt: x.displayPrompt, source_snapshot: x.sourceSnapshot,
          source_deleted: x.sourceDeleted, task_id: x.taskId, output_index: x.outputIndex, media: media(x, x.preview),
        })) };
      },
      remove: (ids, options) => write(history + '/deletions', { items: ids.map(resource_id => ({ resource_id, resource_type: 'generation_history' })) }, options),
    },
    library: {
      nodes: page, search: page,
      folder: async (id, { signal } = {}) => node(await request(root + '/folders/' + encodeURIComponent(id), { signal })),
      createFolder: async ({ name, parentId }, { signal } = {}) => node(await post(root + '/folders', { name, parentId }, signal)),
      renameFolder: rename('folders'), renameItem: rename('items'),
      save: transfer('saves'), move: transfer('moves'), copy: transfer('copies'),
      remove: (items, options) => write(root + '/deletions', { items }, options),
      async initializeUploads(files, { signal } = {}) {
        const items = [];
        for (const file of files) {
          signal?.throwIfAborted();
          const contentType = file.declared_content_type || ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4', mp3: 'audio/mpeg' })[file.extension];
          try {
            const result = await post(root + '/uploads', { targetFolderId: file.target_folder_id,
              files: [{ filename: file.name, contentType, size: file.size_bytes }] }, signal);
            const ticket = result.items[0];
            if (!ticket?.assetId || !ticket.uploadUrl || !ticket.uploadHeaders) throw new Error('服务端未创建上传会话');
            items.push({ client_file_id: file.client_file_id, upload_id: ticket.assetId, upload_url: ticket.uploadUrl, method: 'PUT', headers: ticket.uploadHeaders });
          } catch (error) {
            if (signal?.aborted || error.name === 'AbortError') throw error;
            items.push({ client_file_id: file.client_file_id, error });
          }
        }
        return { items };
      },
      cancelUpload: (id, { signal } = {}) => request(root + '/uploads/' + encodeURIComponent(id), { method: 'DELETE', signal }),
      async uploadContent(options) {
        const { uploadId } = options;
        const signal = sessionSignal(options.signal);
        signal?.throwIfAborted();
        await upload({ ...options, signal });
        const path = root + '/uploads/' + encodeURIComponent(uploadId) + '/complete';
        for (let attempt = 0; ; attempt++) {
          signal?.throwIfAborted();
          try {
            const result = await post(path, {}, signal);
            if (result.status !== 'completed' || result.item?.assetId !== uploadId || !result.item.libraryItemId) throw new Error('上传结果未确认');
            return node(result.item);
          } catch (error) {
            if (attempt || error.name === 'AbortError' || error.status < 500) throw error;
          }
        }
      },
    },
  };
}

// V1 mutations are atomic. Keep input identities for the existing selection and retry journal.
export async function writePersonal(request, path, { items, targetFolderId }, requestId, signal) {
  const body = { requestId };
  if (path === history + '/deletions') body.historyIds = items.map(x => x.resource_id);
  else if (path === root + '/saves') {
    body.targetFolderId = targetFolderId;
    body.sources = items.map(x => {
      if (x.resource_type !== 'generation_history') throw new Error('缺少生成历史来源');
      return { kind: 'generation_history', historyId: x.resource_id };
    });
  } else {
    if (!path.endsWith('/deletions')) body.targetFolderId = targetFolderId;
    body.items = items.map(x => {
      if (x.resource_type === 'library_folder') {
        if (x.resource_id === targetFolderId) throw new Error('不能选择自身作为目标目录');
        return { kind: 'folder', folderId: x.resource_id, baseRevision: x.version };
      }
      return { kind: 'item', libraryItemId: x.resource_id, baseRevision: x.version };
    });
  }
  const result = await request(path, { method: 'POST', body, signal });
  if (!Array.isArray(result?.items) || ((body.sources || body.historyIds) && result.items.length !== items.length)
    || (body.items && !Array.isArray(result.folders))) throw new Error('服务端未确认该项成功，请重试');
  return { ...result, items: items.map((input, index) => ({ input, status: 'succeeded', result: result.items[index] })) };
}
