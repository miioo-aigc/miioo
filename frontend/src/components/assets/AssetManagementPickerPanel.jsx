import { VideoPlayIndicator } from './AssetMediaCardShell';
import RecoverableVideoPreview from '../creation/RecoverableVideoPreview';
import { readLibraryFolderPreviews } from '../../utils/libraryFolderPreviews';
import AssetLibraryBreadcrumb from './AssetLibraryBreadcrumb';
import Checkbox from '../Checkbox';
import { useCallback, useEffect, useRef, useState } from 'react';
import Button from '../ui/Button';
import { apiReadPickerPage } from '../../api/PickerMedia';
import { getErrorMessage } from '../../api/error';
import SeedanceFolderCard from './SeedanceFolderCard';
import CreationAudioResultCard from '../creation/CreationAudioResultCard';
import ListLoading from '../feedback/ListLoading';

const PICKER_CARD_RATIO = '16 / 9';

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

import { renderDubbingPrompt } from '../creation/CreationDubbingPromptPreview';

function PickerAudioCaption({ item }) {
  const text = item.transcript || item.media?.transcript || item.prompt || item.media?.prompt;
  return <span className="block pl-[18px]">{typeof text === 'string' && text ? renderDubbingPrompt(text, true) : item.name}</span>;
}

function PickerVideoPreview({ item }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div className="relative h-full w-full" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <RecoverableVideoPreview src={item.url} poster={item.media?.thumbnail_url} hovered={hovered} objectFit="cover" />
      {!hovered && <VideoPlayIndicator />}
    </div>
  );
}

function PickerFolderCard({ item, setFolderId }) {
  const [covers, setCovers] = useState(null);
  useEffect(() => {
    if (item.images?.length >= 2) return;
    const controller = new AbortController();
    const { signal } = controller;
    const nodes = (params) => apiReadPickerPage({ ...params, source: 'library', signal });
    const folder = { id: item.resource_id, images: item.images };
    readLibraryFolderPreviews({ library: { nodes } }, folder, () => !signal.aborted)
      .then(images => {
        if (!signal.aborted) setCovers(images.map(image => image.type === 'image' && image.posterUrl
          ? { ...image, url: image.posterUrl } : image));
      })
      .catch(() => { /* 封面不可用时仍允许进入文件夹。 */ });
    return () => controller.abort();
  }, [item.resource_id, item.images]);

  return <SeedanceFolderCard aspectRatio={PICKER_CARD_RATIO} name={item.name} count={item.child_count ?? item.childCount ?? item.count ?? ''}
    images={covers ?? item.images ?? []} onOpen={() => setFolderId(item.resource_id)} />;
}

export default function AssetManagementPickerPanel({ source, accept, search, selected, onToggle, onAssetsLoaded, assetFilter, isDisabled, isPreSelected }) {
  const [category, setCategory] = useState('all');
  const categories = [['all', '全部'], ['image', '图片'], ['video', '视频'], ['audio', '音频']]
    .filter(([key]) => accept === 'all' || (accept === 'media' && key !== 'audio'));
  const showTypes = source === 'history' && categories.length > 1;
  const filterType = showTypes && categories.some(([key]) => key === category) ? category : 'all';
  const [folderId, setFolderId] = useState(null);
  const [breadcrumb, setBreadcrumb] = useState([]);
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const pendingRequest = useRef(null);

  const load = useCallback(async ({ append = false } = {}) => {
    pendingRequest.current?.abort();
    const controller = new AbortController();
    pendingRequest.current = controller;
    const id = ++requestId.current; setLoading(true); setError('');
    try {
      const page = await apiReadPickerPage({ source, type: ['image', 'video', 'audio'].includes(accept) ? accept : filterType, search, folderId, cursor: append ? cursor : undefined, signal: controller.signal });
      if (id !== requestId.current) return;
      const normalized = (page?.items || []).map((item) => normalize(item, source));
      setItems((current) => append ? [...current, ...normalized] : normalized);
      setCursor(page?.next_cursor || null);
      if (source === 'library' && !search.trim()) setBreadcrumb(page?.breadcrumb || []);
      onAssetsLoaded?.(normalized.filter((item) => item.node_type !== 'folder'));
    } catch (requestError) { if (id === requestId.current) setError(getErrorMessage(requestError, '素材加载失败')); }
    finally { if (id === requestId.current) setLoading(false); }
  }, [accept, cursor, folderId, onAssetsLoaded, search, source, filterType]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 来源、目录或筛选变化后读取对应服务端范围。
    setItems([]); setCursor(null); load();
    return () => { requestId.current += 1; pendingRequest.current?.abort(); };
  }, [source, folderId, search, accept, filterType]); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = items.filter((item) => {
    if (item.node_type === 'folder') return source === 'library' && !search.trim();
    const type = typeOf(item);
    if (accept === 'media' && !['image', 'video'].includes(type)) return false;
    if (!['all', 'media'].includes(accept) && type !== accept) return false;
    return !assetFilter || assetFilter(item);
  });

  const groups = new Map();
  for (const item of visible) {
    const date = new Date(item.generatedAt || item.createdAt || item.created_at || item.completedAt || '');
    const day = source !== 'history' ? '' : Number.isNaN(date.getTime()) ? '时间未知' : date.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(item);
  }
  if (loading && !items.length && !showTypes) return <ListLoading />;
  if (error && !items.length) return <div className="flex flex-1 items-center justify-center gap-3 text-sm text-red-200"><span>{error}</span><Button variant="link" onClick={() => load()}>重试</Button></div>;
  return <div className={`flex min-h-0 flex-1 flex-col${source === 'library' ? ' gap-[16px]' : ''}`}>
    {source === 'library' && !search.trim() && <nav className="flex flex-wrap items-center gap-[8px] text-sm"><AssetLibraryBreadcrumb breadcrumb={breadcrumb} setFolderId={setFolderId} /></nav>}
    {showTypes && <div className="mb-4 flex gap-6" role="group" aria-label="生成类型">
      {categories.map(([key, label]) => <button type="button" key={key} aria-pressed={filterType === key}
        className={filterType === key ? 'text-sm text-white' : 'text-sm text-text-secondary hover:text-white'}
        onClick={() => setCategory(key)}>{label}</button>)}
    </div>}
    {loading && !items.length && <ListLoading />}
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
    {Array.from(groups, ([day, rows]) => <section key={day} className="mb-4">
      {day && <h3 className="mb-2 text-xs text-text-secondary">{day}</h3>}
      <div className="grid grid-cols-3 items-start gap-[16px]">{rows.map(item => {
        if (item.node_type === 'folder') return <PickerFolderCard key={item.id} item={item} setFolderId={setFolderId} />;
        const locked = isPreSelected?.(item);
        const checked = selected.has(item.id) || Boolean(locked);
        const disabled = locked || isDisabled?.(item) || item.available === false;
        const player = ['video', 'audio'].includes(item.asset_type);
        return <article key={item.id} style={{ aspectRatio: PICKER_CARD_RATIO }} className={'relative flex w-full min-w-0 min-h-0 items-center justify-center overflow-hidden rounded-lg border bg-black/25 ' + (checked ? 'border-stroke-active' : 'border-stroke-normal')}>
          {item.url && item.asset_type === 'video' ? <PickerVideoPreview item={item} />
            : item.url && item.asset_type === 'audio' ? (
              <CreationAudioResultCard
                id={item.id}
                playbackKey={`picker-${item.id}`}
                status="done"
                audioUrl={item.fullUrl || item.url}
                assetCaption={<PickerAudioCaption item={item} />}
                height="100%"
                showSelection={false}
                showSaveToAsset={false}
                actions={null}
              />
            )
            : item.url ? <img className="absolute inset-0 h-full w-full object-cover" src={item.url} alt="" /> : <span className="text-sm text-text-hint">暂无预览</span>}
          <div className="absolute left-2 top-2 z-10">
            <Checkbox aria-label={item.name} checked={checked} disabled={Boolean(disabled)}
              onChange={() => { if (!disabled) onToggle(item); }} />
          </div>
          {!player && <button type="button" aria-label={item.name} tabIndex={-1} disabled={Boolean(disabled)}
            className="absolute inset-0 cursor-pointer disabled:cursor-not-allowed" onClick={() => onToggle(item)} />}
        </article>;
      })}</div>
    </section>)}
    {error && <p role="alert">{error}<Button variant="link" onClick={() => load({ append: Boolean(items.length) })}>重试</Button></p>}
    {!loading && !visible.length && <div className="py-[64px] text-center text-sm text-text-hint">暂无可选素材</div>}
    {cursor && <div className="py-[16px] text-center"><Button variant="secondary" disabled={loading} onClick={() => load({ append: true })}>加载更多</Button></div>}
    </div>
  </div>;
}
