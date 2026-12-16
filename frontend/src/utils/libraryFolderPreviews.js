/** 按目录层级读取最多两份媒体预览，不改变文件夹的直属条目数量。 */
export async function readLibraryFolderPreviews(api, folder, isCurrent = () => true) {
  if ((folder.images || []).length >= 2) return folder.images.slice(0, 2);
  const previews = [];
  const visited = new Set();
  const queue = [folder.id];
  while (queue.length && previews.length < 2 && isCurrent()) {
    const folderId = queue.shift();
    if (visited.has(folderId)) continue;
    visited.add(folderId);
    let cursor;
    const cursors = new Set();
    do {
      const page = await api.library.nodes({ folderId, cursor, limit: 100 });
      if (!isCurrent()) return [];
      for (const item of page?.items || []) {
        if (item.node_type === 'folder') { queue.push(item.id); continue; }
        const media = item.media || {};
        const type = String(item.media_type || media.content_type?.split('/')[0] || '').toLowerCase();
        const url = media.preview_url || media.original_url;
        if (!['image', 'video', 'audio'].includes(type) || (!url && type !== 'audio')) continue;
        previews.push({ assetId: item.asset_id || item.assetId || media.asset_id, type, url, posterUrl: media.thumbnail_url, label: item.name });
        if (previews.length === 2) return previews;
      }
      cursor = page?.next_cursor;
      if (cursors.has(cursor)) break;
      cursors.add(cursor);
    } while (cursor && isCurrent());
  }
  return previews.length ? previews : (folder.images || []).slice(0, 2);
}
