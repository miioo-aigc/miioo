import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Button from '../ui/Button';
import Tabs from '../ui/Tabs';
import { assetManagementApi } from '../../api/assetManagement';
import { getErrorMessage } from '../../api/error';
import { AssetPanelStatus, ConfirmDialog, InlineNotice, LoadMore, SelectionBar, contentShell, panelShell, selectedItems, stableKey, toggleSelected } from './AssetManagementShared';
import AssetFolderPickerDialog from './AssetFolderPickerDialog';
import { waitForAssetOperation } from '../../utils/assetOperations';
import AssetDownloadTasks from './AssetDownloadTasks';
import { rememberDownloadTask } from '../../utils/assetDownloadTasks';
import { publishAssetChange, subscribeAssetChanges } from '../../utils/assetManagementEvents';

const TYPES = [
  { value: 'all', label: '全部' },
  { value: 'image', label: '图片' },
  { value: 'video', label: '视频' },
  { value: 'audio', label: '音频' },
];
const typeLabel = { image: '图片', video: '视频', audio: '音频' };
const mediaUrl = (item) => item.media?.preview_url || item.media?.thumbnail_url || item.media?.original_url || null;
const resource = (item) => ({ resource_type: 'generation_history', resource_id: item.id });

function HistoryPreview({ item }) {
  const url = mediaUrl(item);
  if (!url) return <div className="flex h-full items-center justify-center text-xs text-white/35">暂无预览</div>;
  if (item.media_type === 'video') return <video className="h-full w-full object-cover" src={url} muted controls preload="metadata" />;
  if (item.media_type === 'audio') return <div className="flex h-full items-center px-4"><audio className="w-full" src={url} controls preload="metadata" /></div>;
  if (item.media_type === 'image') return <img className="h-full w-full object-cover" src={url} alt="" />;
  return <div className="flex h-full items-center justify-center text-xs text-white/35">未知媒体类型</div>;
}

export default function GenerationHistoryPanel({ accountKey }) {
  const [type, setType] = useState('all');
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [moreLoading, setMoreLoading] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null);
  const requestId = useRef(0);
  const chosen = useMemo(() => selectedItems(items, selected), [items, selected]);

  const load = useCallback(async ({ append = false, pageCursor } = {}) => {
    const id = ++requestId.current;
    const controller = new AbortController();
    append ? setMoreLoading(true) : setLoading(true);
    append ? setMoreError('') : setError('');
    try {
      const page = await assetManagementApi.history.list({ type, cursor: append ? pageCursor : undefined, signal: controller.signal });
      if (id !== requestId.current) return;
      const nextItems = Array.isArray(page?.items) ? page.items : [];
      setItems((current) => append ? [...current, ...nextItems] : nextItems);
      setCursor(page?.next_cursor ?? null);
    } catch (requestError) {
      if (requestError.name === 'AbortError' || id !== requestId.current) return;
      const message = getErrorMessage(requestError, '生成历史加载失败');
      append ? setMoreError(message) : setError(message);
    } finally {
      if (id === requestId.current) { setLoading(false); setMoreLoading(false); }
    }
    return () => controller.abort();
  }, [type]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 查询维度变化必须立即清空旧账号或旧类型的可见结果。
    setItems([]); setCursor(null); setSelected(new Set()); setNotice('');
    load();
    return () => { requestId.current += 1; };
  }, [type, accountKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => subscribeAssetChanges(({ domain }) => {
    if (domain === 'history' || domain === 'focus') load();
  }), [load]);

  async function run(action, success) {
    setBusy(true); setNotice('');
    try { await action(); setNotice(success); setDialog(null); return true; }
    catch (actionError) { setNotice(getErrorMessage(actionError, '操作失败，请重试')); return false; }
    finally { setBusy(false); }
  }

  async function saveSelected(targetFolderId) {
    const ok = await run(() => assetManagementApi.library.save(chosen.map(resource), targetFolderId), `已保存 ${chosen.length} 项到我的资产`);
    if (ok) { setSelected(new Set()); publishAssetChange('library'); }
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

  async function downloadSelected() {
    if (chosen.length === 1) {
      await run(async () => {
        const result = await assetManagementApi.downloads.resolve(resource(chosen[0]));
        const url = result?.download_url || result?.url;
        if (!url) throw new Error('服务端未返回下载地址');
        const anchor = document.createElement('a'); anchor.href = url; anchor.download = chosen[0].name || ''; anchor.click();
      }, '下载已开始');
    } else await run(async () => {
      const task = await assetManagementApi.downloads.create(chosen.map(resource));
      rememberDownloadTask(accountKey, task);
    }, 'ZIP 打包任务已创建，可稍后从任务状态继续下载');
  }

  async function removeSelected() {
    const ids = chosen.map((item) => item.id);
    const ok = await run(() => assetManagementApi.history.remove(ids), '所选生成历史已移入回收站');
    if (ok) { setItems((current) => current.filter((item) => !ids.includes(item.id))); setSelected(new Set()); publishAssetChange('history'); publishAssetChange('recycle'); }
  }

  return (
    <section className={panelShell} aria-label="生成历史">
      <div className="flex h-[48px] shrink-0 items-center border-b border-white/5 px-6">
        <Tabs options={TYPES} value={type} onChange={setType} variant="plain-ghost" gap="24px" />
      </div>
      <SelectionBar count={chosen.length} busy={busy} onClear={() => setSelected(new Set())}>
        <Button variant="secondary" disabled={busy} onClick={() => setDialog({ type: 'save' })}>保存</Button>
        <Button variant="secondary" disabled={busy} onClick={() => setDialog({ type: 'canvas', name: `画布项目 ${new Date().toLocaleDateString('zh-CN')}` })}>添加到新画布</Button>
        <Button variant="secondary" disabled={busy} onClick={downloadSelected}>下载</Button>
        <Button variant="danger" disabled={busy} onClick={() => setDialog({ type: 'delete' })}>删除</Button>
      </SelectionBar>
      {notice && <InlineNotice tone={notice.includes('失败') ? 'error' : 'neutral'}>{notice}</InlineNotice>}
      <AssetDownloadTasks accountKey={accountKey} />
      <AssetPanelStatus loading={loading} error={error} empty={!items.length} emptyText="暂无生成历史" onRetry={() => load()}>
        <div className={contentShell}>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
            {items.map((item) => {
              const key = stableKey(item);
              return (
                <article key={item.id} className={`overflow-hidden rounded-xl border bg-[#202020] ${selected.has(key) ? 'border-[#24E0C0]' : 'border-white/10'}`}>
                  <button className="block h-36 w-full bg-black/25 text-left" onClick={() => setSelected((value) => toggleSelected(value, key))}><HistoryPreview item={item} /></button>
                  <div className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-3"><h3 className="truncate text-sm font-medium">{item.name || '未命名结果'}</h3><span className="shrink-0 text-xs text-white/40">{typeLabel[item.media_type] || '其他'}</span></div>
                    <p className="truncate text-xs text-white/45">{item.source?.source_deleted ? `${item.source?.project_name_snapshot || '来源'}（已删除）` : item.source?.project_name_snapshot || item.source?.context_name_snapshot || '生成结果'}</p>
                    <time className="block text-xs text-white/35">{item.completed_at ? new Date(item.completed_at).toLocaleString('zh-CN') : '完成时间未知'}</time>
                  </div>
                </article>
              );
            })}
          </div>
          <LoadMore cursor={cursor} loading={moreLoading} error={moreError} onLoad={() => load({ append: true, pageCursor: cursor })} />
        </div>
      </AssetPanelStatus>
      {dialog?.type === 'delete' && <ConfirmDialog title="删除生成历史" danger busy={busy} confirmText="移入回收站" description="所选生成历史将移入回收站，保留 30 天。角色定稿、分镜已选素材、画布节点和已保存到我的资产的副本不受影响。" onCancel={() => setDialog(null)} onConfirm={removeSelected} />}
      {dialog?.type === 'canvas' && <ConfirmDialog title="添加到新画布" busy={busy} confirmText="创建并打开" description="将新建一个画布项目，并把所选素材放入画布1，每个素材一个节点。" onCancel={() => setDialog(null)} onConfirm={() => importCanvas(dialog.name)}>
        <label className="mt-4 block text-sm text-white/65">项目名称<input className="mt-2 w-full rounded-lg border border-white/15 bg-black/20 px-3 py-2 text-white outline-none focus:border-[#24E0C0]" value={dialog.name} onChange={(event) => setDialog({ ...dialog, name: event.target.value })} /></label>
      </ConfirmDialog>}
      {dialog?.type === 'save' && <AssetFolderPickerDialog title="保存到我的资产" busy={busy} onCancel={() => setDialog(null)} onConfirm={saveSelected} />}
    </section>
  );
}
