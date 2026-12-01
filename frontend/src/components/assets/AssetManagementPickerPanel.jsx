import { useCallback, useEffect, useRef, useState } from 'react';
import Button from '../ui/Button';
import { assetManagementApi } from '../../api/assetManagement';
import { getErrorMessage } from '../../api/error';

const typeOf = (item) => String(item.media_type || item.media?.content_type || item.asset_type || '').toLowerCase().split('/')[0];
const urlOf = (item) => item.media?.preview_url || item.media?.thumbnail_url || item.media?.original_url || item.preview_url || item.url;

function normalize(item, source) {
  const assetType = typeOf(item);
  const resourceType = source === 'history' ? 'generation_history' : item.node_type === 'folder' ? 'library_folder' : 'library_item';
  return {
    ...item,
    id: `${resourceType}:${item.id}`,
    pickerId: `${resourceType}:${item.id}`,
    resource_id: item.id,
    resource_type: resourceType,
    media_id: item.media?.id || item.media_id || null,
    asset_type: assetType,
    url: urlOf(item),
    fullUrl: item.media?.original_url || urlOf(item),
    name: item.name || '未命名素材',
  };
}

export default function AssetManagementPickerPanel({ source, accept, search, selected, onToggle, onAssetsLoaded, assetFilter }) {
  const [folderId, setFolderId] = useState(null);
  const [breadcrumb, setBreadcrumb] = useState([]);
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);

  const load = useCallback(async ({ append = false } = {}) => {
    const id = ++requestId.current; setLoading(true); setError('');
    try {
      const page = source === 'history'
        ? await assetManagementApi.history.list({ type: ['image', 'video', 'audio'].includes(accept) ? accept : 'all', cursor: append ? cursor : undefined })
        : search.trim() ? await assetManagementApi.library.search({ q: search.trim(), cursor: append ? cursor : undefined })
          : await assetManagementApi.library.nodes({ folderId, cursor: append ? cursor : undefined });
      if (id !== requestId.current) return;
      const normalized = (page?.items || []).filter((item) => item.node_type !== 'folder').map((item) => normalize(item, source));
      setItems((current) => append ? [...current, ...normalized] : normalized);
      setCursor(page?.next_cursor || null);
      if (source === 'library' && !search.trim()) setBreadcrumb(page?.breadcrumb || []);
      onAssetsLoaded?.(normalized);
    } catch (requestError) { if (id === requestId.current) setError(getErrorMessage(requestError, '素材加载失败')); }
    finally { if (id === requestId.current) setLoading(false); }
  }, [accept, cursor, folderId, onAssetsLoaded, search, source]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 来源、目录或筛选变化后读取对应服务端范围。
    load();
    return () => { requestId.current += 1; };
  }, [source, folderId, search, accept]); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = items.filter((item) => {
    const type = typeOf(item);
    if (accept === 'media' && !['image', 'video'].includes(type)) return false;
    if (!['all', 'media'].includes(accept) && type !== accept) return false;
    if (source === 'history' && search && !item.name.includes(search)) return false;
    return !assetFilter || assetFilter(item);
  });

  if (loading && !items.length) return <div className="flex flex-1 items-center justify-center text-sm text-white/45">正在加载素材…</div>;
  if (error && !items.length) return <div className="flex flex-1 items-center justify-center gap-3 text-sm text-red-200"><span>{error}</span><Button variant="link" onClick={() => load()}>重试</Button></div>;
  return <div className="flex min-h-0 flex-1 flex-col">{source === 'library' && !search.trim() && <nav className="mb-2 flex gap-2 text-sm text-white/55"><button onClick={() => setFolderId(null)}>我的资产</button>{breadcrumb.map((folder) => <button key={folder.id} onClick={() => setFolderId(folder.id)}>/ {folder.name}</button>)}</nav>}<div className="grid grid-cols-3 gap-4">{visible.map((item) => <button key={item.id} type="button" className={`overflow-hidden rounded-lg border text-left ${selected.has(item.id) ? 'border-[#2DC3E1]' : 'border-white/10'}`} onClick={() => onToggle(item)}><div className="flex h-32 items-center justify-center bg-black/25">{item.url && item.asset_type === 'video' ? <video className="h-full w-full object-cover" src={item.url} muted preload="metadata" /> : item.url && item.asset_type === 'audio' ? <span className="text-sm text-white/50">音频素材</span> : item.url ? <img className="h-full w-full object-cover" src={item.url} alt="" /> : <span className="text-sm text-white/35">暂无预览</span>}</div><div className="truncate p-3 text-sm">{item.name}</div></button>)}</div>{!visible.length && <div className="py-16 text-center text-sm text-white/35">暂无可选素材</div>}{cursor && <div className="py-4 text-center"><Button variant="secondary" disabled={loading} onClick={() => load({ append: true })}>加载更多</Button></div>}</div>;
}
