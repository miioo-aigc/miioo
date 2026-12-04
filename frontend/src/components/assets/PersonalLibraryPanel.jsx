import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Copy, Download, FolderPlus, Move, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import Checkbox from '../Checkbox';
import Button from '../ui/Button';
import { CreateCard, DropdownMenu, TextField } from '../ui';
import { assetManagementApi as defaultAssetManagementApi } from '../../api/assetManagement';
import { getErrorMessage } from '../../api/error';
import { AssetBatchActions, AssetPanelStatus, BatchTextAction, InlineNotice, LoadMore, contentShell, panelShell, selectedItems, stableKey, toggleSelected, toolbarShell } from './AssetManagementShared';
import ConfirmDialog from '../ConfirmDialog';
import AssetFolderGrid from './AssetFolderGrid';
import { ASSET_CARD_ASPECT_RATIO } from './AssetFolderGridSizing';
import AssetFolderPickerDialog from './AssetFolderPickerDialog';
import { AssetsProjectRenameModal } from './AssetsProjectModals';
import SeedanceFolderCard from './SeedanceFolderCard';
import HistoryResultCard from './HistoryResultCard';
import { useAssetSelectionAnchor } from './AssetFloatingToolbar';
import { waitForAssetOperation } from '../../utils/assetOperations';
import AssetDownloadTasks from './AssetDownloadTasks';
import { rememberDownloadTask } from '../../utils/assetDownloadTasks';
import { publishAssetChange, subscribeAssetChanges } from '../../utils/assetManagementEvents';
import { importAssetsToNewCanvas } from '../../utils/assetCanvasImport';
import { assetBatchResults, batchResultNotice } from '../../utils/assetBatchResults';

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

function UploadQueue({ uploads, onCancel, onRemove }) {
  if (!uploads.length) return null;
  return (
    <div className="border-b border-white/10 px-6 py-3">
      <div className="mb-2 text-sm text-white/65">上传任务</div>
      <div className="space-y-2">
        {uploads.map((upload) => <div key={upload.clientId} className="flex items-center gap-3 rounded-lg bg-white/[0.04] px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 truncate">{upload.name}</span>
          <div className="w-36 shrink-0">
            <div className={upload.status === 'failed' ? 'truncate text-red-200' : 'text-white/45'}>{upload.status === 'uploading' ? `正在上传 ${upload.progress || 0}%` : upload.status === 'failed' ? upload.error : '等待上传'}</div>
            {upload.status === 'uploading' && <div className="mt-1 h-1 overflow-hidden rounded bg-white/10"><div className="h-full bg-[#24E0C0] transition-[width]" style={{ width: `${upload.progress || 0}%` }} /></div>}
          </div>
          {upload.status === 'uploading' && <Button variant="link" onClick={() => onCancel(upload)}>取消</Button>}
          {upload.status === 'failed' && <Button variant="link" onClick={() => onRemove(upload.clientId)}>移除</Button>}
        </div>)}
      </div>
    </div>
  );
}

export default function PersonalLibraryPanel({ accountKey, api = defaultAssetManagementApi }) {
  const selectionAnchor = useAssetSelectionAnchor();
  const [folderId, setFolderId] = useState(null);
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
  const [notice, setNotice] = useState('');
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
      const next = Array.isArray(page?.items) ? page.items : [];
      setItems((current) => append ? [...current, ...next] : next);
      setCursor(page?.next_cursor ?? null);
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
    setItems([]); setCursor(null); setSelected(new Set()); setNotice('');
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
    if (domain === 'library' || domain === 'focus') load();
  }), [load]);

  async function run(action, success) {
    setBusy(true); setNotice('');
    try { await action(); setNotice(success); setDialog(null); return true; }
    catch (actionError) { setNotice(getErrorMessage(actionError, '操作失败，请重试')); return false; }
    finally { setBusy(false); }
  }

  async function createFolder(name) {
    const ok = await run(() => api.library.createFolder({ name: name.trim(), parentId: folderId }), '文件夹已创建');
    if (ok) { load(); publishAssetChange('library'); }
  }

  async function renameSelected(item, name) {
    const action = item.node_type === 'folder' ? api.library.renameFolder : api.library.renameItem;
    const ok = await run(() => action({ id: item.id, name: name.trim(), version: item.version }), '名称已更新');
    if (ok) { setSelected(new Set()); load(); publishAssetChange('library'); }
  }

  async function transferSelected(mode, targetFolderId, targets) {
    const action = mode === 'move' ? api.library.move : api.library.copy;
    await applyBatch(() => action(targets.map(resource), targetFolderId), targets, mode === 'move' ? '移动' : '复制');
  }

  async function removeSelected(targets) {
    await applyBatch(() => api.library.remove(targets.map(resource)), targets, '删除');
  }

  async function applyBatch(action, targets, verb) {
    setBusy(true);
    try {
      const started = await action();
      const value = started?.operation_id ? await waitForAssetOperation(started.operation_id, api.operations.get) : started;
      const results = assetBatchResults(value, targets.map(resource));
      const successful = new Set(results.filter((entry) => entry.success).map((entry) => `${entry.input.resource_type}:${entry.input.resource_id}`));
      setSelected(new Set(targets.filter((item) => !successful.has(`${resource(item).resource_type}:${item.id}`)).map(stableKey)));
      setNotice(batchResultNotice(results, verb));
      setDialog(null);
      load(); publishAssetChange('library');
      if (verb === '删除') publishAssetChange('recycle');
    } catch (actionError) { setNotice(getErrorMessage(actionError, '操作失败，请重试')); }
    finally { setBusy(false); }
  }

  async function downloadItems(targets) {
    if (targets.length === 1 && targets[0].node_type === 'file') {
      await run(async () => {
        const result = await api.downloads.resolve(resource(targets[0]));
        const url = result?.download_url || result?.url;
        if (!url) throw new Error('服务端未返回下载地址');
        const anchor = document.createElement('a'); anchor.href = url; anchor.download = targets[0].name || ''; anchor.click();
      }, '下载已开始');
      return;
    }
    await run(async () => {
      const task = await api.downloads.create(targets.map(resource));
      rememberDownloadTask(accountKey, task);
    }, 'ZIP 打包任务已创建');
  }

  function downloadSelected() {
    return downloadItems(chosen);
  }

  async function importCanvas() {
    setBusy(true);
    setNotice('');
    try {
      await importAssetsToNewCanvas({
        api,
        resources: chosen.map(resource),
        openTab: () => window.open('about:blank', '_blank'),
      });
      setSelected(new Set());
      setNotice('已创建未命名项目，并在新标签页打开画布1');
    } catch (importError) {
      setNotice(`添加到新画布失败：${getErrorMessage(importError, '请重试')}`);
    } finally {
      setBusy(false);
    }
  }

  function updateUpload(clientId, changes) {
    setUploads((current) => current.map((item) => item.clientId === clientId ? { ...item, ...changes } : item));
  }

  async function uploadFiles(fileList) {
    const lifetime = uploadLifetime.current;
    const targetFolderId = folderId;
    const candidates = Array.from(fileList).map((file) => ({ file, clientId: crypto.randomUUID(), name: file.name, status: 'queued' }));
    const validated = candidates.map((item) => ({ ...item, error: uploadValidationError(item.file) }));
    const accepted = validated.filter((item) => !item.error);
    const rejected = validated.filter((item) => item.error).map((item) => ({ ...item, status: 'failed' }));
    setUploads((current) => [...current, ...accepted, ...rejected]);
    if (!accepted.length) return;
    try {
      const initialized = await api.library.initializeUploads(accepted.map(({ file, clientId }) => ({ client_file_id: clientId, name: file.name, extension: file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '', declared_content_type: file.type || null, size_bytes: file.size, target_folder_id: targetFolderId })));
      if (lifetime !== uploadLifetime.current) return;
      const results = initialized?.items || [];
      const uploadOne = async (candidate) => {
        if (lifetime !== uploadLifetime.current) return;
        const session = results.find((item) => item.client_file_id === candidate.clientId);
        if (!session?.upload_id || session.error) { updateUpload(candidate.clientId, { status: 'failed', error: session?.error?.message || '服务端未创建上传会话' }); return; }
        const controller = new AbortController(); uploadControllers.current.set(candidate.clientId, controller); updateUpload(candidate.clientId, { status: 'uploading', uploadId: session.upload_id, progress: 0 });
        try {
          await api.library.uploadContent({ uploadId: session.upload_id, uploadUrl: session.upload_url, method: session.method, headers: session.headers, file: candidate.file, signal: controller.signal, onProgress: ({ percent }) => updateUpload(candidate.clientId, { progress: percent }) });
          setUploads((current) => current.filter((item) => item.clientId !== candidate.clientId));
        }
        catch (uploadError) { if (uploadError.name !== 'AbortError') updateUpload(candidate.clientId, { status: 'failed', error: getErrorMessage(uploadError, '上传失败') }); }
        finally { uploadControllers.current.delete(candidate.clientId); }
      };
      const queue = [...accepted];
      const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
        while (queue.length) await uploadOne(queue.shift());
      });
      await Promise.all(workers);
      if (lifetime !== uploadLifetime.current) return;
      if (folderId === targetFolderId && !searchTerm) load();
      publishAssetChange('library');
    } catch (initializationError) {
      const message = getErrorMessage(initializationError, '上传初始化失败');
      accepted.forEach((item) => updateUpload(item.clientId, { status: 'failed', error: message }));
    }
  }

  async function cancelUpload(upload) {
    uploadControllers.current.get(upload.clientId)?.abort();
    if (upload.uploadId) { try { await api.library.cancelUpload(upload.uploadId); } catch (error) { updateUpload(upload.clientId, { status: 'failed', error: getErrorMessage(error, '取消失败，请刷新确认文件状态') }); return; } }
    setUploads((current) => current.filter((item) => item.clientId !== upload.clientId));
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
            className={breadcrumb.length === 0 ? 'text-white' : 'text-white/70 hover:text-white'}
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
                  className={`max-w-[180px] truncate ${isCurrent ? 'text-white' : 'text-white/70 hover:text-white'}`}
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
          aria-label="搜索我的资产文件名"
          wrapperClassName="ml-auto min-w-[180px]"
          wrapperStyle={{ width: '240px', maxWidth: '100%' }}
          value={search}
          placeholder="搜索我的资产文件名"
          onChange={(event) => setSearch(event.target.value)}
        />
      </nav>
          <AssetBatchActions anchor={selectionAnchor.anchor} count={chosen.length} busy={busy} onClear={() => setSelected(new Set())}>
            {chosen.length === 1 && <BatchTextAction icon={<Pencil size={16} />} disabled={busy} onClick={() => setDialog({ type: 'rename', target: chosen[0], name: chosen[0].name })}>重命名</BatchTextAction>}
            <BatchTextAction icon={<Move size={16} />} disabled={busy} onClick={() => setDialog({ type: 'move', items: [...chosen] })}>移动</BatchTextAction>
            <BatchTextAction icon={<Copy size={16} />} disabled={busy} onClick={() => setDialog({ type: 'copy', items: [...chosen] })}>复制</BatchTextAction>
            <BatchTextAction icon={<Download size={16} />} disabled={busy} onClick={downloadSelected}>下载</BatchTextAction>
            {chosen.every((item) => item.node_type === 'file') && <BatchTextAction icon={<Plus size={16} />} disabled={busy} onClick={importCanvas}>添加到新画布</BatchTextAction>}
            <BatchTextAction icon={<Trash2 size={16} />} disabled={busy} dangerOnHover onClick={() => setDialog({ type: 'delete', items: [...chosen] })}>删除</BatchTextAction>
          </AssetBatchActions>
      {searchTerm && <InlineNotice>正在全库搜索文件名“{searchTerm}”，结果不包含文件夹、历史、认证素材和回收站内容。</InlineNotice>}
      <UploadQueue uploads={uploads} onCancel={cancelUpload} onRemove={(id) => setUploads((current) => current.filter((item) => item.clientId !== id))} />
      {notice && <InlineNotice tone={notice.includes('失败') ? 'error' : 'neutral'}>{notice}</InlineNotice>}
      <AssetDownloadTasks accountKey={accountKey} api={api} />
      <AssetPanelStatus loading={loading} error={error} empty={!items.length && (!showUploadCard || loading || Boolean(error))} emptyText="没有匹配的文件" onRetry={() => load()}>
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
                      onOpen={() => openFolder(item)}
                      onEdit={() => setDialog({ type: 'rename', target: item, name: item.name })}
                      onMove={() => setDialog({ type: 'move', items: [item] })}
                      onDelete={() => setDialog({ type: 'delete', items: [item] })}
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
                  key={key}
                  item={item}
                  selected={isSelected}
                  onToggleSelect={() => setSelected((value) => toggleSelected(value, key))}
                  onDownload={() => downloadItems([item])}
                  onDelete={() => removeSelected([item])}
                  extraMenuActions={[
                    ...(searchTerm ? [{ label: '打开所在文件夹', icon: <Move size={16} />, onSelect: () => { focusTarget.current = item.id; setFolderId(item.parent_id ?? item.folder_id ?? null); setSearch(''); setSearchTerm(''); } }] : []),
                    { label: '重命名', icon: <Pencil size={16} />, onSelect: () => setDialog({ type: 'rename', target: item, name: item.name }) },
                    { label: '移动到', icon: <Move size={16} />, onSelect: () => setDialog({ type: 'move', items: [item] }) },
                    { label: '复制到', icon: <Copy size={16} />, onSelect: () => setDialog({ type: 'copy', items: [item] }) },
                  ]}
                  deleteTitle="确认删除文件"
                  deleteDescription="删除后，该文件将移入回收站并保留 30 天；生成历史和作品中的既有媒体引用不受影响。"
                  deleteConfirmText="移入回收站"
                />
                {searchTerm && <div className="mt-[4px] truncate text-[12px] text-text-secondary" title={item.parent_path || item.folder_path || item.path}>所在位置：{item.parent_path || item.folder_path || item.path || '我的资产'}</div>}
                </div>
              );
            })}
          </AssetFolderGrid>
          <LoadMore cursor={cursor} loading={moreLoading} error={moreError} onLoad={() => load({ append: true, pageCursor: cursor })} />
        </div>
      </AssetPanelStatus>
      {dialog?.type === 'folder' && <AssetsProjectRenameModal title="新建文件夹" nameLabel="文件夹名称" value={dialog.name} onChange={(name) => setDialog({ ...dialog, name })} confirming={busy} confirmingText="创建中…" onClose={() => setDialog(null)} onConfirm={() => createFolder(dialog.name)} />}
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
      {['move', 'copy'].includes(dialog?.type) && <AssetFolderPickerDialog title={dialog.type === 'move' ? '移动到' : '复制到'} busy={busy} api={api} excludedIds={dialog.items.filter((item) => item.node_type === 'folder').map((item) => item.id)} onCancel={() => setDialog(null)} onConfirm={(targetId) => transferSelected(dialog.type, targetId, dialog.items)} />}
      {dialog?.type === 'delete' && <ConfirmDialog title="删除所选内容" manageFocus busy={busy} confirmText="移入回收站" description="所选文件或文件夹将作为独立逻辑条目移入回收站；生成历史和作品中的既有媒体引用不受影响。" onCancel={() => setDialog(null)} onConfirm={() => removeSelected(dialog.items)} />}
    </section>
  );
}
