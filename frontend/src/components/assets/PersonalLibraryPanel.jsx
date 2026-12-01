import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Button from '../ui/Button';
import { assetManagementApi } from '../../api/assetManagement';
import { getErrorMessage } from '../../api/error';
import { AssetPanelStatus, ConfirmDialog, InlineNotice, LoadMore, SelectionBar, contentShell, panelShell, selectedItems, stableKey, toggleSelected, toolbarShell } from './AssetManagementShared';
import AssetFolderPickerDialog from './AssetFolderPickerDialog';
import { waitForAssetOperation } from '../../utils/assetOperations';
import AssetDownloadTasks from './AssetDownloadTasks';
import { rememberDownloadTask } from '../../utils/assetDownloadTasks';
import { publishAssetChange, subscribeAssetChanges } from '../../utils/assetManagementEvents';

const ACCEPTED = '.jpg,.jpeg,.png,.webp,.mp4,.mp3';
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const resource = (item) => ({ resource_type: item.node_type === 'folder' ? 'library_folder' : 'library_item', resource_id: item.id, version: item.version });
const previewUrl = (item) => item.media?.thumbnail_url || item.media?.preview_url || item.media?.original_url;

function LibraryPreview({ item }) {
  if (item.node_type === 'folder') return <div className="flex h-full items-center justify-center text-5xl text-white/35">◇</div>;
  const url = previewUrl(item);
  if (item.media?.content_type?.startsWith('image/') && url) return <img className="h-full w-full object-cover" src={url} alt="" />;
  if (item.media?.content_type?.startsWith('video/') && url) return <video className="h-full w-full object-cover" src={url} muted preload="metadata" />;
  if (item.media?.content_type?.startsWith('audio/')) return <div className="flex h-full items-center justify-center text-sm text-white/45">音频文件</div>;
  return <div className="flex h-full items-center justify-center text-sm text-white/35">文件</div>;
}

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

export default function PersonalLibraryPanel({ accountKey }) {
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
  const requestId = useRef(0);
  const uploadControllers = useRef(new Map());
  const chosen = useMemo(() => selectedItems(items, selected), [items, selected]);

  useEffect(() => {
    const timer = setTimeout(() => setSearchTerm(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async ({ append = false, pageCursor } = {}) => {
    const id = ++requestId.current;
    append ? setMoreLoading(true) : setLoading(true);
    append ? setMoreError('') : setError('');
    try {
      const page = searchTerm
        ? await assetManagementApi.library.search({ q: searchTerm, cursor: append ? pageCursor : undefined })
        : await assetManagementApi.library.nodes({ folderId, cursor: append ? pageCursor : undefined });
      if (id !== requestId.current) return;
      const next = Array.isArray(page?.items) ? page.items : [];
      setItems((current) => append ? [...current, ...next] : next);
      setCursor(page?.next_cursor ?? null);
      if (!searchTerm) setBreadcrumb(Array.isArray(page?.breadcrumb) ? page.breadcrumb : folderId ? breadcrumb : []);
    } catch (requestError) {
      if (id !== requestId.current) return;
      const message = getErrorMessage(requestError, '我的资产加载失败');
      append ? setMoreError(message) : setError(message);
    } finally { if (id === requestId.current) { setLoading(false); setMoreLoading(false); } }
  }, [breadcrumb, folderId, searchTerm]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 目录、搜索或账号变化时必须先移除旧范围结果。
    setItems([]); setCursor(null); setSelected(new Set()); setNotice('');
    load();
    return () => { requestId.current += 1; };
  }, [folderId, searchTerm, accountKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { uploadControllers.current.forEach((controller) => controller.abort()); }, []);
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
    const ok = await run(() => assetManagementApi.library.createFolder({ name: name.trim(), parentId: folderId }), '文件夹已创建');
    if (ok) { load(); publishAssetChange('library'); }
  }

  async function renameSelected(name) {
    const item = chosen[0];
    const action = item.node_type === 'folder' ? assetManagementApi.library.renameFolder : assetManagementApi.library.renameItem;
    const ok = await run(() => action({ id: item.id, name: name.trim(), version: item.version }), '名称已更新');
    if (ok) { setSelected(new Set()); load(); publishAssetChange('library'); }
  }

  async function transferSelected(mode, targetFolderId) {
    const action = mode === 'move' ? assetManagementApi.library.move : assetManagementApi.library.copy;
    const ok = await run(async () => {
      const response = await action(chosen.map(resource), targetFolderId);
      if (response?.operation_id) await waitForAssetOperation(response.operation_id, assetManagementApi.operations.get);
    }, mode === 'move' ? '所选内容已移动' : '所选内容已复制');
    if (ok) { setSelected(new Set()); load(); publishAssetChange('library'); }
  }

  async function removeSelected() {
    const keys = new Set(chosen.map(stableKey));
    const ok = await run(() => assetManagementApi.library.remove(chosen.map(resource)), '所选文件或文件夹已移入回收站');
    if (ok) { setItems((current) => current.filter((item) => !keys.has(stableKey(item)))); setSelected(new Set()); publishAssetChange('library'); publishAssetChange('recycle'); }
  }

  async function downloadSelected() {
    if (chosen.length === 1 && chosen[0].node_type === 'file') {
      await run(async () => {
        const result = await assetManagementApi.downloads.resolve(resource(chosen[0]));
        const url = result?.download_url || result?.url;
        if (!url) throw new Error('服务端未返回下载地址');
        const anchor = document.createElement('a'); anchor.href = url; anchor.download = chosen[0].name || ''; anchor.click();
      }, '下载已开始');
      return;
    }
    await run(async () => {
      const task = await assetManagementApi.downloads.create(chosen.map(resource));
      rememberDownloadTask(accountKey, task);
    }, 'ZIP 打包任务已创建');
  }

  async function importCanvas(name) {
    const ok = await run(async () => {
      const result = await assetManagementApi.canvas.importProject({ projectName: name.trim(), items: chosen.map(resource) });
      const completed = result?.operation_id ? await waitForAssetOperation(result.operation_id, assetManagementApi.operations.get) : result;
      const projectId = completed?.project_id || completed?.result?.project_id;
      const canvasId = completed?.canvas_id || completed?.result?.canvas_id;
      if (projectId && canvasId) window.location.assign(`/workspace/canvas/${encodeURIComponent(canvasId)}?project_id=${encodeURIComponent(projectId)}`);
    }, '画布项目创建请求已完成');
    if (ok) setSelected(new Set());
  }

  function updateUpload(clientId, changes) {
    setUploads((current) => current.map((item) => item.clientId === clientId ? { ...item, ...changes } : item));
  }

  async function uploadFiles(fileList) {
    const targetFolderId = folderId;
    const candidates = Array.from(fileList).map((file) => ({ file, clientId: crypto.randomUUID(), name: file.name, status: 'queued' }));
    const accepted = candidates.filter(({ file }) => file.size > 0 && file.size <= MAX_UPLOAD_BYTES);
    const rejected = candidates.filter(({ file }) => !file.size || file.size > MAX_UPLOAD_BYTES).map((item) => ({ ...item, status: 'failed', error: !item.file.size ? '空文件不能上传' : '文件超过20MB' }));
    setUploads((current) => [...current, ...accepted, ...rejected]);
    if (!accepted.length) return;
    try {
      const initialized = await assetManagementApi.library.initializeUploads(accepted.map(({ file, clientId }) => ({ client_file_id: clientId, name: file.name, extension: file.name.includes('.') ? file.name.split('.').pop().toLowerCase() : '', declared_content_type: file.type || null, size_bytes: file.size, target_folder_id: targetFolderId })));
      const results = initialized?.items || [];
      const uploadOne = async (candidate) => {
        const session = results.find((item) => item.client_file_id === candidate.clientId);
        if (!session?.upload_id || session.error) { updateUpload(candidate.clientId, { status: 'failed', error: session?.error?.message || '服务端未创建上传会话' }); return; }
        const controller = new AbortController(); uploadControllers.current.set(candidate.clientId, controller); updateUpload(candidate.clientId, { status: 'uploading', uploadId: session.upload_id, progress: 0 });
        try {
          await assetManagementApi.library.uploadContent({ uploadId: session.upload_id, uploadUrl: session.upload_url, method: session.method, headers: session.headers, file: candidate.file, signal: controller.signal, onProgress: ({ percent }) => updateUpload(candidate.clientId, { progress: percent }) });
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
      if (folderId === targetFolderId && !searchTerm) load();
      publishAssetChange('library');
    } catch (initializationError) {
      const message = getErrorMessage(initializationError, '上传初始化失败');
      accepted.forEach((item) => updateUpload(item.clientId, { status: 'failed', error: message }));
    }
  }

  async function cancelUpload(upload) {
    uploadControllers.current.get(upload.clientId)?.abort();
    if (upload.uploadId) { try { await assetManagementApi.library.cancelUpload(upload.uploadId); } catch (error) { updateUpload(upload.clientId, { status: 'failed', error: getErrorMessage(error, '取消失败，请刷新确认文件状态') }); return; } }
    setUploads((current) => current.filter((item) => item.clientId !== upload.clientId));
  }

  function openFolder(item) {
    if (item.node_type !== 'folder') return;
    setFolderId(item.id); setSearch(''); setSearchTerm('');
  }

  return (
    <section className={panelShell} aria-label="我的资产">
      <div className={toolbarShell}>
        <label><span className="sr-only">上传文件</span><input className="hidden" type="file" accept={ACCEPTED} multiple onChange={(event) => { uploadFiles(event.target.files); event.target.value = ''; }} /><span className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-white/15 bg-white/[0.04] px-4 text-sm hover:bg-white/[0.08]">上传</span></label>
        <Button variant="secondary" onClick={() => setDialog({ type: 'folder', name: '' })}>新建文件夹</Button>
        <input className="ml-auto h-9 min-w-[260px] rounded-lg border border-white/15 bg-black/20 px-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#24E0C0]" value={search} placeholder="搜索我的资产文件名" onChange={(event) => setSearch(event.target.value)} />
      </div>
      {!searchTerm && <nav className="flex min-h-11 items-center gap-2 border-b border-white/10 px-6 text-sm" aria-label="文件夹路径"><button className="text-white/70 hover:text-white" onClick={() => setFolderId(null)}>我的资产</button>{breadcrumb.map((folder) => <span key={folder.id} className="contents"><span className="text-white/25">/</span><button className="max-w-[180px] truncate text-white/70 hover:text-white" onClick={() => setFolderId(folder.id)}>{folder.name}</button></span>)}</nav>}
      {searchTerm && <InlineNotice>正在全库搜索文件名“{searchTerm}”，结果不包含文件夹、历史、认证素材和回收站内容。</InlineNotice>}
      <SelectionBar count={chosen.length} busy={busy} onClear={() => setSelected(new Set())}>
        {chosen.length === 1 && <Button variant="secondary" disabled={busy} onClick={() => setDialog({ type: 'rename', name: chosen[0].name })}>重命名</Button>}
        <Button variant="secondary" disabled={busy} onClick={() => setDialog({ type: 'move' })}>移动</Button>
        <Button variant="secondary" disabled={busy} onClick={() => setDialog({ type: 'copy' })}>复制</Button>
        <Button variant="secondary" disabled={busy} onClick={downloadSelected}>下载</Button>
        {chosen.every((item) => item.node_type === 'file') && <Button variant="secondary" disabled={busy} onClick={() => setDialog({ type: 'canvas', name: `画布项目 ${new Date().toLocaleDateString('zh-CN')}` })}>添加到新画布</Button>}
        <Button variant="danger" disabled={busy} onClick={() => setDialog({ type: 'delete' })}>删除</Button>
      </SelectionBar>
      <UploadQueue uploads={uploads} onCancel={cancelUpload} onRemove={(id) => setUploads((current) => current.filter((item) => item.clientId !== id))} />
      {notice && <InlineNotice tone={notice.includes('失败') ? 'error' : 'neutral'}>{notice}</InlineNotice>}
      <AssetDownloadTasks accountKey={accountKey} />
      <AssetPanelStatus loading={loading} error={error} empty={!items.length} emptyText={searchTerm ? '没有匹配的文件' : '当前文件夹为空'} onRetry={() => load()}>
        <div className={contentShell}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-4">
            {items.map((item) => { const key = stableKey(item); return <article key={key} className={`overflow-hidden rounded-xl border bg-[#202020] ${selected.has(key) ? 'border-[#24E0C0]' : 'border-white/10'}`}>
              <div className="relative h-32 bg-black/20"><button className="h-full w-full" onDoubleClick={() => openFolder(item)} onClick={() => setSelected((value) => toggleSelected(value, key))}><LibraryPreview item={item} /></button></div>
              <div className="space-y-2 p-4"><div className="flex items-center justify-between gap-2"><h3 className="truncate text-sm">{item.name}</h3><span className="text-xs text-white/35">{item.node_type === 'folder' ? '文件夹' : '文件'}</span></div>{searchTerm && <p className="truncate text-xs text-white/40">{item.folder_path || '我的资产'}</p>}{item.node_type === 'folder' && <Button variant="link" onClick={() => openFolder(item)}>打开</Button>}</div>
            </article>; })}
          </div>
          <LoadMore cursor={cursor} loading={moreLoading} error={moreError} onLoad={() => load({ append: true, pageCursor: cursor })} />
        </div>
      </AssetPanelStatus>
      {dialog?.type === 'folder' && <ConfirmDialog title="新建文件夹" busy={busy} confirmText="创建" onCancel={() => setDialog(null)} onConfirm={() => createFolder(dialog.name)}><label className="mt-4 block text-sm text-white/65">文件夹名称<input autoFocus className="mt-2 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-white outline-none focus:border-[#24E0C0]" value={dialog.name} onChange={(event) => setDialog({ ...dialog, name: event.target.value })} /></label></ConfirmDialog>}
      {dialog?.type === 'rename' && <ConfirmDialog title="重命名" busy={busy} confirmText="保存" onCancel={() => setDialog(null)} onConfirm={() => renameSelected(dialog.name)}><label className="mt-4 block text-sm text-white/65">名称<input autoFocus className="mt-2 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-white outline-none focus:border-[#24E0C0]" value={dialog.name} onChange={(event) => setDialog({ ...dialog, name: event.target.value })} /></label></ConfirmDialog>}
      {['move', 'copy'].includes(dialog?.type) && <AssetFolderPickerDialog title={dialog.type === 'move' ? '移动到' : '复制到'} busy={busy} excludedIds={chosen.filter((item) => item.node_type === 'folder').map((item) => item.id)} onCancel={() => setDialog(null)} onConfirm={(targetId) => transferSelected(dialog.type, targetId)} />}
      {dialog?.type === 'delete' && <ConfirmDialog title="删除所选内容" danger busy={busy} confirmText="移入回收站" description="所选文件或文件夹将作为独立逻辑条目移入回收站；生成历史和作品中的既有媒体引用不受影响。" onCancel={() => setDialog(null)} onConfirm={removeSelected} />}
      {dialog?.type === 'canvas' && <ConfirmDialog title="添加到新画布" busy={busy} confirmText="创建并打开" description="将新建一个画布项目，并把所选素材放入画布1，每个素材一个节点。" onCancel={() => setDialog(null)} onConfirm={() => importCanvas(dialog.name)}><label className="mt-4 block text-sm text-white/65">项目名称<input className="mt-2 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-white outline-none focus:border-[#24E0C0]" value={dialog.name} onChange={(event) => setDialog({ ...dialog, name: event.target.value })} /></label></ConfirmDialog>}
    </section>
  );
}
