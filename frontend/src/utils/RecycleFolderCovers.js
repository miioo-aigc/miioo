// 只保留原件身份，临时媒体地址由当前账号重新取得。
const key = (owner, id) => 'miioo:recycle-cover:v1:' + JSON.stringify([owner, id]);
export function rememberFolderCover(owner, folder, images) {
  if (!owner || !folder) return;
  const refs = images.filter(x => x.assetId && ['image', 'video'].includes(x.type))
    .slice(0, 2).map(({ assetId, type }) => ({ assetId, type }));
  try {
    if (refs.length) sessionStorage.setItem(key(owner, folder), JSON.stringify(refs));
    else sessionStorage.removeItem(key(owner, folder));
  } catch { /* 不能写缓存时仍允许删除。 */ }
}

export function folderRefs(row, owner) {
  if (row.kind !== 'folder') return [];
  const direct = row.folderPreviews ?? row.snapshot?.folderPreviews ?? row.snapshot?.folder_previews;
  if (Array.isArray(direct)) return direct.slice(0, 2).map(x => ({ assetId: x.assetId || x.asset_id, type: x.mediaType || x.media_type || x.type, url: x.url || x.preview?.originalUrl || x.originalUrl || x.thumbnailUrl, posterUrl: x.posterUrl || x.preview?.posterUrl }));
  if (row.images?.length || row.folder_previews?.length || row.snapshot?.images?.length || !owner || !row.rootId) return [];
  try {
    const saved = JSON.parse(sessionStorage.getItem(key(owner, row.rootId)) || '[]');
    return Array.isArray(saved) ? saved.slice(0, 2).filter(x => typeof x?.assetId === 'string').map(({ assetId, type }) => ({ assetId, type })) : [];
  } catch { return []; }
}
