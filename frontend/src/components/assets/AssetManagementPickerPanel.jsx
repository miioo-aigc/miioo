import { useCallback, useEffect, useRef, useState } from 'react';
import Button from '../ui/Button';
import { assetManagementApi } from '../../api/assetManagement';
import { getErrorMessage } from '../../api/error';
import SeedanceFolderCard from './SeedanceFolderCard';
import AssetLibraryPlayer from './AssetLibraryPlayer';
import ListLoading from '../feedback/ListLoading';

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
      const normalized = (page?.items || []).map((item) => normalize(item, source));
      setItems((current) => append ? [...current, ...normalized] : normalized);
      setCursor(page?.next_cursor || null);
      if (source === 'library' && !search.trim()) setBreadcrumb(page?.breadcrumb || []);
      onAssetsLoaded?.(normalized.filter((item) => item.node_type !== 'folder'));
    } catch (requestError) { if (id === requestId.current) setError(getErrorMessage(requestError, '素材加载失败')); }
    finally { if (id === requestId.current) setLoading(false); }
  }, [accept, cursor, folderId, onAssetsLoaded, search, source]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 来源、目录或筛选变化后读取对应服务端范围。
    setItems([]); setCursor(null); load();
    return () => { requestId.current += 1; };
  }, [source, folderId, search, accept]); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = items.filter((item) => {
    if (item.node_type === 'folder') return source === 'library' && !search.trim();
    const type = typeOf(item);
    if (accept === 'media' && !['image', 'video'].includes(type)) return false;
    if (!['all', 'media'].includes(accept) && type !== accept) return false;
    if (source === 'history' && search && !item.name.includes(search)) return false;
    return !assetFilter || assetFilter(item);
  });

  if (loading && !items.length) return <ListLoading />;
  if (error && !items.length) return <div className="flex flex-1 items-center justify-center gap-3 text-sm text-red-200"><span>{error}</span><Button variant="link" onClick={() => load()}>重试</Button></div>;
  return <div className="flex min-h-0 flex-1 flex-col">
    {source === 'library' && !search.trim() && <nav className="mb-[8px] flex flex-wrap gap-[8px] text-sm text-text-secondary"><Button variant="link" onClick={() => setFolderId(null)}>我的资产</Button>{breadcrumb.map((folder) => <Button variant="link" key={folder.id} onClick={() => setFolderId(folder.id)}>/ {folder.name}</Button>)}</nav>}
    <div className="grid grid-cols-3 gap-[16px]">{visible.map((item) => item.node_type === 'folder'
      ? <SeedanceFolderCard key={item.id} name={item.name} count={item.child_count || 0} images={item.images || []} onOpen={() => setFolderId(item.resource_id)} />
      : <article key={item.id} className={'overflow-hidden rounded-lg border text-left ' + (selected.has(item.id) ? 'border-stroke-active' : 'border-stroke-normal')}>
        <div className="flex h-[128px] items-center justify-center bg-black/25">{item.url && ['video', 'audio'].includes(item.asset_type)
          ? <AssetLibraryPlayer src={item.fullUrl || item.url} type={item.asset_type} label={item.name} />
          : item.url ? <img className="h-full w-full object-cover" src={item.url} alt={item.name} /> : <span className="text-sm text-text-hint">暂无预览</span>}</div>
        <Button variant="link" aria-pressed={selected.has(item.id)} className="!h-auto w-full !justify-start p-[12px]" onClick={() => onToggle(item)}>{selected.has(item.id) ? '已选择：' : '选择：'}{item.name}</Button>
      </article>)}</div>
    {error && <p role="alert">{error}<Button variant="link" onClick={() => load({ append: Boolean(items.length) })}>重试</Button></p>}
    {!visible.length && <div className="py-[64px] text-center text-sm text-text-hint">暂无可选素材</div>}
    {cursor && <div className="py-[16px] text-center"><Button variant="secondary" disabled={loading} onClick={() => load({ append: true })}>加载更多</Button></div>}
  </div>;
}
