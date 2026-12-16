import { rememberFolderCover } from '../../utils/RecycleFolderCovers';
import { getAuthSessionUserId } from '../../api/request';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAssetAsyncScope } from '../../hooks/useAssetAsyncScope';
import { Copy, Download, FolderPlus, Move, Pencil, Trash2, Upload, X } from 'lucide-react';
import Checkbox from '../Checkbox';
import { CanvasTabIcon } from '../ui/AssetShortcutIcons';
import { CreateCard, DropdownMenu, TextField } from '../ui';
import { assetManagementApi as defaultAssetManagementApi } from '../../api/assetManagement';
import { getErrorMessage } from '../../api/error';
import { downloadWithFeedback } from './AssetSingleDownload';
import { AssetBatchActions, AssetPanelStatus, BatchTextAction, notifyAssetNotice, AutoPage, contentShell, panelShell, selectedItems, stableKey, toggleSelected, toolbarShell } from './AssetManagementShared';
import ConfirmDialog from '../ConfirmDialog';
import AssetFolderGrid from './AssetFolderGrid';
import AssetUploadCard from './AssetUploadCard';
import { readLibraryFolderPreviews } from '../../utils/libraryFolderPreviews';
import { ASSET_CARD_ASPECT_RATIO } from './AssetFolderGridSizing';
import AssetFolderPickerDialog from './AssetFolderPickerDialog';
import { AssetsProjectRenameModal } from './AssetsProjectModals';
import SeedanceFolderCard from './SeedanceFolderCard';
import HistoryResultCard from './HistoryResultCard';
import { useAssetSelectionAnchor } from './AssetFloatingToolbar';
import { waitForAssetOperation } from '../../utils/assetOperations';
import { createAssetZipDownload } from './AssetZipDownload';
import { publishAssetChange, subscribeAssetChanges } from '../../utils/assetManagementEvents';
import { importAssetsToNewCanvas } from '../../utils/assetCanvasImport';
import { assetBatchResults, batchResultNotice } from '../../utils/assetBatchResults';

const FILE_EXTENSION = /\.(?:jpe?g|png|webp|gif|avif|bmp|tiff?|svg|mp4|mov|webm|mkv|avi|m4v|mp3|wav|m4a|aac|ogg|flac|aiff?)$/i;
const renameValue = (item) => item.node_type === 'folder' ? item.name : item.name.replace(FILE_EXTENSION, '');

const ACCEPTED = '.jpg,.jpeg,.png,.webp,.mp4,.mov,.mp3,.wav';
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const ACCEPTED_EXTENSIONS = new Set(ACCEPTED.split(',').map((extension) => extension.slice(1)));
function uploadValidationError(file) {
  const extension = file.name.split('.').pop()?.toLowerCase();
  const mediaType = file.type?.split('/')[0];
  if (!ACCEPTED_EXTENSIONS.has(extension) || (mediaType && !['image', 'video', 'audio'].includes(mediaType))) return '仅支持图片、视频、音频资产（JPG、JPEG、PNG、WebP、MP4、MOV、MP3、WAV）';
  if (!file.size) return '空文件不能上传';
  if (file.size > MAX_UPLOAD_BYTES) return '文件超过20MB';
  return '';
}
const resource = (item) => ({ resource_type: item.node_type === 'folder' ? 'library_folder' : 'library_item', resource_id: item.id, version: item.version });

export default function PersonalLibraryPanel({ accountKey, ownerId, api = defaultAssetManagementApi }) {
  const selectionAnchor = useAssetSelectionAnchor();
  const [folderId, setFolderId] = useState(null);
  const folderCache = useRef(new Map());
  const [breadcrumb, setBreadcrumb] = useState([]);
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [search, setSearch] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [moreLoading, setMoreLoading] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [uploads, setUploads] = useState([]);
  const [uploadMenuPosition, setUploadMenuPosition] = useState(null);
  const requestId = useRef(0);
  const focusTarget = useRef(null);
  const contentRef = useRef(null);
  const uploadInputRef = useRef(null);
  const uploadControllers = useRef(new Map());
  const uploadLifetime = useRef(0);
  const captureAction = useAssetAsyncScope(JSON.stringify([accountKey, folderId, searchTerm]));
  const captureUpload = useAssetAsyncScope(accountKey);
  const chosen = useMemo(() => selectedItems(items, selected), [items, selected]);
  const showUploadCard = !searchTerm;

  useEffect(() => {
    const timer = setTimeout(() => setSearchTerm(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async function loadPage({ append = false, pageCursor } = {}) {
    const id = ++requestId.current;
    append ? setMoreLoading(true) : setLoading(true);
    append ? setMoreError('') : setError('');
    try {
      const page = searchTerm
        ? await api.library.search({ q: searchTerm, cursor: append ? pageCursor : undefined })
        : await api.library.nodes({ folderId, cursor: append ? pageCursor : undefined });
      if (id !== requestId.current) return;
      const rows = Array.isArray(page?.items) ? page.items : [];
      const next = [...rows];
      if (!searchTerm) {
        if (!append) folderCache.current.delete(folderId);
        const folders = folderCache.current.get(folderId) || new Map();
        for (const row of rows) if (row.node_type === 'folder') folders.set(row.id, row);
        folderCache.current.set(folderId, folders);
      } else if (!append) {
        const ids = new Set(rows.filter(row => row.node_type === 'folder').map(row => row.id));
        const matches = [...(folderCache.current.get(folderId)?.values() || [])].filter(row =>
          !ids.has(row.id) && row.name.toLowerCase().includes(searchTerm.toLowerCase()));
        next.unshift(...matches);
      }
      setItems((current) => append ? [...current, ...next] : next);
      setCursor(append && page?.next_cursor === pageCursor ? null : page?.next_cursor ?? null);
      // 预览独立补齐，不阻塞列表；目录或账号变化后丢弃旧请求结果。
      void (async () => {
        for (const folder of next.filter((item) => item.node_type === 'folder' && (item.images || []).length < 2)) {
          if (id !== requestId.current) return;
          try {
            const images = await readLibraryFolderPreviews(api, folder, () => id === requestId.current);
            if (id !== requestId.current) return;
            setItems((current) => current.map((item) => item.node_type === 'folder' && item.id === folder.id ? { ...item, images } : item));
          } catch { /* 预览失败保留原卡片，列表和文件夹操作仍可使用。 */ }
        }
      })();
      if (!searchTerm && focusTarget.current && !next.some((item) => item.id === focusTarget.current) && page?.next_cursor) {
        await loadPage({ append: true, pageCursor: page.next_cursor });
      }
      if (!searchTerm) setBreadcrumb(Array.isArray(page?.breadcrumb) ? page.breadcrumb : folderId ? breadcrumb : []);
    } catch (requestError) {
      if (id !== requestId.current) return;
      const message = getErrorMessage(requestError, '我的资产加载失败');
      append ? setMoreError(message) : setError(message);
    } finally { if (id === requestId.current) { setLoading(false); setMoreLoading(false); } }
  }, [api, breadcrumb, folderId, searchTerm]);

  useEffect(() => {
    setItems([]); setCursor(null); setSelected(new Set()); notifyAssetNotice(''); setBusy(false);
    load();
    return () => { requestId.current += 1; };
  }, [folderId, searchTerm, accountKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { uploadLifetime.current += 1; uploadControllers.current.forEach((controller) => controller.abort()); }, []);
  useEffect(() => {
    if (!focusTarget.current || loading || searchTerm) return;
    const card = Array.from(contentRef.current?.querySelectorAll('[data-library-id]') || []).find((element) => element.dataset.libraryId === String(focusTarget.current));
    if (card) { card.scrollIntoView({ block: 'center' }); card.focus(); focusTarget.current = null; }
  }, [items, loading, searchTerm]);
  useEffect(() => subscribeAssetChanges(({ domain }) => {
    if (domain === 'library') load();
  }), [load]);

  async function run(action, success) {
    const ticket = captureAction();
    setBusy(true); notifyAssetNotice('');
    try { await action(ticket); if (!ticket.isCurrent()) return false; if (success) notifyAssetNotice(success); setDialog(null); return true; }
    catch (actionError) { if (ticket.isCurrent()) notifyAssetNotice(getErrorMessage(actionError, '操作失败，请重试')); return false; }
    finally { if (ticket.isCurrent()) setBusy(false); ticket.release(); }
  }

  async function createFolder(name, parentId = folderId) {
    let createdFolder;
    const ok = await run(async (ticket) => {
      createdFolder = await api.library.createFolder({ name: name.trim(), parentId }, { signal: ticket.signal });
    }, '文件夹已创建');
    if (ok) {
      if (dialog?.parentId && createdFolder?.id) {
        setSearch('');
        setSearchTerm('');
        setFolderId(createdFolder.id);
      } else {
        load();
      }
      publishAssetChange('library');
    }
  }

  async function renameSelected(item, name) {
    const action = item.node_type === 'folder' ? api.library.renameFolder : api.library.renameItem;
    const extension = item.node_type === 'folder' ? '' : item.name.match(FILE_EXTENSION)?.[0] || '';
    const nextName = name.trim() + extension;
    const ok = await run(() => action({ id: item.id, name: nextName, version: item.version }), '名称已更新');
    if (ok) { setSelected(new Set()); load(); publishAssetChange('library'); }
  }

  async function transferSelected(mode, targetFolderId, targets) {
    const action = mode === 'move' ? api.library.move : api.library.copy;
    await applyBatch((ticket) => action(targets.map(resource), targetFolderId, { signal: ticket.signal }), targets, mode === 'move' ? '移动' : '复制');
  }

  async function removeSelected(targets) {
    await applyBatch(async ticket => {
      const owner = getAuthSessionUserId();
      const covers = [];
      for (const folder of targets.filter(x => x.node_type === 'folder')) {
        if (!ticket.isCurrent()) return;
        let images = items.find(x => x.id === folder.id)?.images || folder.images;
        if (!images?.some(x => x.assetId)) {
          try { images = await readLibraryFolderPreviews(api, folder, () => ticket.isCurrent()); }
          catch { images = []; }
        }
        covers.push([folder.id, images || []]);
      }
      if (!ticket.isCurrent()) return;
      const result = await api.library.remove(targets.map(resource), { signal: ticket.signal });
      if (ticket.isCurrent()) for (const [id, images] of covers) rememberFolderCover(owner, id, images);
      return result;
    }, targets, '删除');
  }

  async function applyBatch(action, targets, verb) {
    const ticket = captureAction();
    setBusy(true);
    try {
      const started = await action(ticket);
      if (!ticket.isCurrent()) return;
      const value = started?.operation_id ? await waitForAssetOperation(started.operation_id, api.operations.get, { signal: ticket.signal }) : started;
      if (!ticket.isCurrent()) return;
      const results = assetBatchResults(value, targets.map(resource));
      const successful = new Set(results.filter((entry) => entry.success).map((entry) => `${entry.input.resource_type}:${entry.input.resource_id}`));
      setSelected(new Set(targets.filter((item) => !successful.has(`${resource(item).resource_type}:${item.id}`)).map(stableKey)));
      notifyAssetNotice(batchResultNotice(results, verb));
      setDialog(null);
      load(); publishAssetChange('library');
      if (verb === '删除') publishAssetChange('recycle');
    } catch (actionError) { if (ticket.isCurrent()) notifyAssetNotice(getErrorMessage(actionError, '操作失败，请重试')); }
    finally { if (ticket.isCurrent()) setBusy(false); ticket.release(); }
  }

  async function downloadItems(targets) {
    if (targets.length === 1 && targets[0].node_type !== 'folder') {
      await run(async (ticket) => {
        await downloadWithFeedback(() => api.downloads.resolve(resource(targets[0])), { filename: targets[0].name || '资产文件', signal: ticket.signal });
      });
      return;
    }
    await run(async (ticket) => {
      await createAssetZipDownload(api, targets.map(resource), ticket);
    });
  }

  function downloadSelected() {
    return downloadItems(chosen);
  }

  async function importCanvas(targets = chosen, clearSelection = true) {
    if (busy) return;
    const ticket = captureAction();
    setBusy(true);
    notifyAssetNotice('');
    try {
      await importAssetsToNewCanvas({
        api,
        signal: ticket.signal, isCurrent: ticket.isCurrent,
        resources: targets.map(resource),
        openTab: () => window.open('about:blank', '_blank'),
      });
      if (!ticket.isCurrent()) return;
      if (clearSelection) setSelected(new Set());
      notifyAssetNotice('已创建未命名项目，并在新标签页打开画布1');
    } catch (importError) {
      if (ticket.isCurrent()) notifyAssetNotice(`添加到新画布失败：${getErrorMessage(importError, '请重试')}`);
    } finally {
      if (ticket.isCurrent()) setBusy(false); ticket.release();
    }
  }

  function updateUpload(clientId, changes) {
    setUploads((current) => current.map((item) => item.clientId === clientId ? { ...item, ...changes } : item));
  }

  async function uploadFiles(fileList) {
    const ticket = captureUpload();
    const isCurrent = () => ticket.isCurrent() && lifetime === uploadLifetime.current;
    const lifetime = uploadLifetime.current;
    const targetFolderId = folderId;
    const candidates = Array.from(fileList).map((file) => ({ file, clientId: crypto.randomUUID(), name: file.name, targetFolderId, status: 'queued' }));
    const validated = candidates.map((item) => ({ ...item, error: uploadValidationError(item.file) }));
    const accepted = validated.filter((item) => !item.error);
    const rejected = validated.filter((item) => item.error).map((item) => ({ ...item, status: 'failed' }));
    setUploads((current) => [...current, ...accepted, ...rejected]);
    if (!accepted.length) { ticket.release(); return; }
    try {
      const uploadOne = async (candidate) => {
        if (!isCurrent()) return;
        const { file, clientId } = candidate;
        const { items: results } = await api.library.initializeUploads([{ client_file_id: clientId, name: file.name,
          extension: file.name.split('.').pop().toLowerCase(), declared_content_type: file.type || null,
          size_bytes: file.size, target_folder_id: targetFolderId }], { signal: ticket.signal });
        if (!isCurrent()) return;
        const session = results.find((item) => item.client_file_id === candidate.clientId);
        if (!session?.upload_id || session.error) { updateUpload(candidate.clientId, { status: 'failed', error: session?.error?.message || '服务端未创建上传会话' }); return; }
        const controller = new AbortController(); uploadControllers.current.set(candidate.clientId, controller); updateUpload(candidate.clientId, { status: 'uploading', uploadId: session.upload_id, progress: 0 });
        try {
          await api.library.uploadContent({ uploadId: session.upload_id, uploadUrl: session.upload_url, method: session.method, headers: session.headers, file: candidate.file, signal: controller.signal, onProgress: ({ percent }) => { if (isCurrent()) updateUpload(candidate.clientId, { progress: percent }); } });
          if (isCurrent()) setUploads((current) => current.filter((item) => item.clientId !== candidate.clientId));
        }
        catch (uploadError) { if (isCurrent() && uploadError.name !== 'AbortError') updateUpload(candidate.clientId, { status: 'failed', error: getErrorMessage(uploadError, '上传失败') }); }
        finally { uploadControllers.current.delete(candidate.clientId); }
      };
      const queue = [...accepted];
      const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
        while (queue.length) await uploadOne(queue.shift());
      });
      await Promise.all(workers);
      if (!isCurrent()) return;
      publishAssetChange('library');
    } catch (initializationError) {
      if (!isCurrent()) return;
      const message = getErrorMessage(initializationError, '上传初始化失败');
      accepted.forEach((item) => updateUpload(item.clientId, { status: 'failed', error: message }));
    } finally { ticket.release(); }
  }

  async function cancelUpload(upload) {
    const ticket = captureUpload();
    uploadControllers.current.get(upload.clientId)?.abort();
    try {
      if (upload.uploadId) await api.library.cancelUpload(upload.uploadId);
      if (ticket.isCurrent()) setUploads((current) => current.filter((item) => item.clientId !== upload.clientId));
    } catch (error) { if (ticket.isCurrent()) updateUpload(upload.clientId, { status: 'failed', error: getErrorMessage(error, '取消失败，请刷新确认文件状态') }); }
    finally { ticket.release(); }
  }

  function openFolder(item) {
    if (item.node_type !== 'folder') return;
    setFolderId(item.id); setSearch(''); setSearchTerm('');
  }

  function toggleUploadMenu(event) {
    if (uploadMenuPosition) {
      setUploadMenuPosition(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const menuWidth = 160;
    const menuHeight = 78;
    const gap = 8;
    const hasPointerPosition = event.clientX > 0 || event.clientY > 0;
    const anchorX = hasPointerPosition ? event.clientX : rect.left;
    const anchorY = hasPointerPosition ? event.clientY : rect.bottom;
    setUploadMenuPosition({
      left: Math.max(gap, Math.min(anchorX, window.innerWidth - menuWidth - gap)),
      top: Math.max(gap, Math.min(anchorY + gap, window.innerHeight - menuHeight - gap)),
    });
  }

  const uploadMenuItems = [
    { key: 'upload-file', label: '上传资产', icon: <Upload size={16} />, onClick: () => uploadInputRef.current?.click() },
    { key: 'new-folder', label: '新建文件夹', icon: <FolderPlus size={16} />, onClick: () => setDialog({ type: 'folder', name: '' }) },
  ];

  return (
    <section className={panelShell} aria-label="我的资产" onClickCapture={selectionAnchor.onClickCapture} onKeyDownCapture={selectionAnchor.onKeyDownCapture}>
      <input ref={uploadInputRef} className="hidden" type="file" accept={ACCEPTED} multiple onChange={(event) => { uploadFiles(event.target.files); event.target.value = ''; }} />
      {uploadMenuPosition && createPortal(
        <DropdownMenu
          width="max-content"
          items={uploadMenuItems}
          onClose={() => setUploadMenuPosition(null)}
          style={{
            position: 'fixed',
            top: uploadMenuPosition.top,
            left: uploadMenuPosition.left,
            right: 'auto',
            bottom: 'auto',
            margin: 0,
            zIndex: 1202,
          }}
        />,
        document.body,
      )}
      <nav
        className={`${toolbarShell} text-sm`}
        style={{
          borderBottomWidth: 0,
          alignItems: 'flex-start',
          boxSizing: 'border-box',
          display: 'flex',
          flex: '0 1 auto',
          flexDirection: 'row',
          height: 48,
          justifyContent: 'flex-start',
          minHeight: 0,
          paddingTop: 12,
          paddingBottom: 12,
        }}
        aria-label="我的资产路径与搜索"
      >
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-[8px]">
          <button
            className={breadcrumb.length === 0 ? 'cursor-pointer text-white' : 'cursor-pointer text-white/70 hover:text-white'}
            aria-current={breadcrumb.length === 0 ? 'page' : undefined}
            onClick={() => setFolderId(null)}
          >
            我的资产
          </button>
          {breadcrumb.map((folder, index) => {
            const isCurrent = index === breadcrumb.length - 1;
            return (
              <span key={folder.id} className="contents">
                <span className="text-white/25">/</span>
                <button
                  className={`cursor-pointer max-w-[180px] truncate ${isCurrent ? 'text-white' : 'text-white/70 hover:text-white'}`}
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={() => setFolderId(folder.id)}
                >
                  {folder.name}
                </button>
              </span>
            );
          })}
        </div>
        <TextField
          aria-label="搜索文件或文件夹名称"
          wrapperClassName="ml-auto min-w-[180px]"
          wrapperStyle={{ width: '240px', maxWidth: '100%' }}
          value={search}
          placeholder="搜索文件或文件夹名称"
          onChange={(event) => setSearch(event.target.value)}
          suffix={search || searchTerm ? (
            <button
              type="button"
              aria-label="取消搜索"
              className="ml-[8px] flex h-[24px] w-[24px] shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-[0px] text-white/60 hover:text-white"
              onClick={() => { setSearch(''); setSearchTerm(''); }}
            >
              <X size={16} />
            </button>
          ) : undefined}
        />
      </nav>
          <AssetBatchActions anchor={selectionAnchor.anchor} count={chosen.length} busy={busy} onClear={() => setSelected(new Set())}>
            <BatchTextAction icon={<Move size={16} />} disabled={busy} onClick={() => setDialog({ type: 'move', items: [...chosen] })}>移动到</BatchTextAction>
            <BatchTextAction icon={<Copy size={16} />} disabled={busy} onClick={() => setDialog({ type: 'copy', items: [...chosen] })}>复制到</BatchTextAction>
            <BatchTextAction icon={<CanvasTabIcon />} disabled={busy || chosen.some((item) => item.node_type !== 'file')} onClick={() => importCanvas()}>添加到画布</BatchTextAction>
            <BatchTextAction iconOnly icon={<Download size={16} />} disabled={busy} onClick={downloadSelected}>下载</BatchTextAction>
            <BatchTextAction iconOnly icon={<Trash2 size={16} />} disabled={busy} dangerOnHover onClick={() => setDialog({ type: 'delete', items: [...chosen] })}>删除</BatchTextAction>
          </AssetBatchActions>
      <AssetPanelStatus loading={loading} error={error} empty={!items.length && (!showUploadCard || loading || Boolean(error))} emptyText="没有匹配的文件或文件夹" onRetry={() => load()}>
        <div ref={contentRef} className={contentShell} style={{ paddingTop: 12 }}>
          <AssetFolderGrid className="content-start">
            {showUploadCard && <CreateCard
              label=""
              aria-label="添加文件或文件夹"
              aria-haspopup="menu"
              aria-expanded={Boolean(uploadMenuPosition)}
              onClick={toggleUploadMenu}
              style={{ aspectRatio: ASSET_CARD_ASPECT_RATIO }}
            />}
            {uploads.filter((upload) => upload.targetFolderId === folderId && (!searchTerm || upload.name.includes(searchTerm))).map((upload) => (
              <AssetUploadCard key={upload.clientId} upload={upload} onCancel={() => cancelUpload(upload)} onRemove={() => setUploads((current) => current.filter((item) => item.clientId !== upload.clientId))} />
            ))}
            {items.map((item) => {
              const key = stableKey(item);
              const isSelected = selected.has(key);
              if (item.node_type === 'folder') {
                return (
                  <div
                    key={key}
                    data-asset-card=""
                    className="group/library-folder relative min-w-0 self-start"
                  >
                    <SeedanceFolderCard
                      name={item.name}
                      count={item.child_count ?? item.count ?? ''}
                      images={item.images || []}
                      disabled={busy}
                      maxWidth="none"
                      aspectRatio={ASSET_CARD_ASPECT_RATIO}
                      onOpen={() => selected.size > 0 ? setSelected((value) => toggleSelected(value, key)) : openFolder(item)}
                      menuActions={[
                        { label: '重命名', icon: <Pencil size={16} />, onSelect: () => setDialog({ type: 'rename', target: item, name: renameValue(item) }) },
                        { label: '移动到', icon: <Move size={16} />, onSelect: () => setDialog({ type: 'move', items: [item] }) },
                        { label: '复制到', icon: <Copy size={16} />, onSelect: () => setDialog({ type: 'copy', items: [item] }) },
                        { label: '新建子文件夹', icon: <FolderPlus size={16} />, onSelect: () => setDialog({ type: 'folder', name: '', parentId: item.id }) },
                      ]}
                      onDownload={() => downloadItems([item])}
                      onDelete={() => removeSelected([item])}
                    />
                    <span
                      className={`absolute left-[24px] top-[12px] z-[4] transition-opacity ${isSelected ? 'opacity-100' : 'opacity-0'} group-hover/library-folder:opacity-100 group-focus-within/library-folder:opacity-100`}
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                    >
                      <Checkbox
                        checked={isSelected}
                        disabled={busy}
                        aria-label={isSelected ? `取消选择${item.name}` : `选择${item.name}`}
                        onChange={(event) => {
                          event.stopPropagation();
                          setSelected((value) => toggleSelected(value, key));
                        }}
                      />
                    </span>
                  </div>
                );
              }
              return (
                <div key={key} data-library-id={item.id} tabIndex={-1} className="min-w-0 rounded-medium focus:outline focus:outline-1 focus:outline-brand-main">
                <HistoryResultCard
                  showVideoPlayIcon
                  key={key}
                  item={item}
                  enableEditing
                  resourceType="library_item"
                  ownerId={ownerId}
                  api={api}
                  selected={isSelected}
                  selectionMode={selected.size > 0}
                  onToggleSelect={() => setSelected((value) => toggleSelected(value, key))}
                  onDownload={() => downloadItems([item])}
                  onDelete={() => removeSelected([item])}
                  extraMenuActions={[
                    { label: '重命名', icon: <Pencil size={16} />, onSelect: () => setDialog({ type: 'rename', target: item, name: renameValue(item) }) },
                    { label: '移动到', icon: <Move size={16} />, onSelect: () => setDialog({ type: 'move', items: [item] }) },
                    { label: '复制到', icon: <Copy size={16} />, onSelect: () => setDialog({ type: 'copy', items: [item] }) },
                    { label: '添加到画布', icon: <CanvasTabIcon />, onSelect: () => importCanvas([item], false) },
                  ]}
                  deleteTitle="确认删除文件"
                  deleteDescription="删除后，该文件将移入回收站并保留 30 天；生成历史和作品中的既有媒体引用不受影响。"
                  deleteConfirmText="移入回收站"
                />
                </div>
              );
            })}
          </AssetFolderGrid>
          <AutoPage cursor={cursor} loading={loading || moreLoading} error={moreError} onLoad={() => load({ append: true, pageCursor: cursor })} />
        </div>
      </AssetPanelStatus>
      {dialog?.type === 'folder' && <AssetsProjectRenameModal title={dialog.parentId ? '新建子文件夹' : '新建文件夹'} nameLabel="文件夹名称" value={dialog.name} onChange={(name) => setDialog({ ...dialog, name })} confirming={busy} confirmingText="创建中…" onClose={() => setDialog(null)} onConfirm={() => createFolder(dialog.name, dialog.parentId)} />}
      {dialog?.type === 'rename' && <AssetsProjectRenameModal
        title="重命名"
        nameLabel="名称"
        value={dialog.name}
        onChange={(name) => setDialog({ ...dialog, name })}
        confirming={busy}
        confirmingText="保存中…"
        onClose={() => setDialog(null)}
        onConfirm={() => renameSelected(dialog.target, dialog.name)}
      />}
      {['move', 'copy'].includes(dialog?.type) && <AssetFolderPickerDialog title={dialog.type === 'move' ? '移动到' : '复制到'} busy={busy} api={api} originalFolderIds={dialog.type === 'move' ? [...new Set(dialog.items.map((item) => item.node_type === 'folder' ? ('parent_id' in item ? item.parent_id : folderId) : ('folder_id' in item ? item.folder_id : folderId)))] : []} excludedIds={dialog.items.filter((item) => item.node_type === 'folder').map((item) => item.id)} onCancel={() => setDialog(null)} onConfirm={(targetId) => transferSelected(dialog.type, targetId, dialog.items)} />}
      {dialog?.type === 'delete' && <ConfirmDialog title="删除所选内容" manageFocus busy={busy} confirmText="移入回收站" description="所选文件或文件夹将作为独立逻辑条目移入回收站；生成历史和作品中的既有媒体引用不受影响。" onCancel={() => setDialog(null)} onConfirm={() => removeSelected(dialog.items)} />}
    </section>
  );
}
