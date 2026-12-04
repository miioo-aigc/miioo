import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Plus, Save, Trash2 } from 'lucide-react';
import Tabs from '../ui/Tabs';
import { assetManagementApi as defaultAssetManagementApi } from '../../api/assetManagement';
import { getErrorMessage } from '../../api/error';
import { AssetBatchActions, AssetPanelStatus, BatchTextAction, InlineNotice, LoadMore, contentShell, panelShell, selectedItems, stableKey, toggleSelected } from './AssetManagementShared';
import ConfirmDialog from '../ConfirmDialog';
import AssetFolderPickerDialog from './AssetFolderPickerDialog';
import AssetFolderGrid from './AssetFolderGrid';
import AssetDownloadTasks from './AssetDownloadTasks';
import HistoryResultCard from './HistoryResultCard';
import { useAssetSelectionAnchor } from './AssetFloatingToolbar';
import { rememberDownloadTask } from '../../utils/assetDownloadTasks';
import { publishAssetChange, subscribeAssetChanges } from '../../utils/assetManagementEvents';
import { groupHistoryItemsByCompletedDate } from '../../utils/historyTimeline';
import { importAssetsToNewCanvas } from '../../utils/assetCanvasImport';
import { assetBatchResults, batchResultNotice } from '../../utils/assetBatchResults';
import { waitForAssetOperation } from '../../utils/assetOperations';

const TYPES = [
  { value: 'all', label: '全部' },
  { value: 'image', label: '图片' },
  { value: 'video', label: '视频' },
  { value: 'audio', label: '音频' },
];
const resource = (item) => ({ resource_type: 'generation_history', resource_id: item.id });
const SECONDARY_TABS_STYLE = {
  gap: '24px',
  alignSelf: 'auto',
  height: 'auto',
  paddingTop: '12px',
  paddingBottom: '12px',
};

export default function GenerationHistoryPanel({ accountKey, api = defaultAssetManagementApi }) {
  const selectionAnchor = useAssetSelectionAnchor();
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
  const timeline = useMemo(() => groupHistoryItemsByCompletedDate(items), [items]);

  const load = useCallback(async ({ append = false, pageCursor } = {}) => {
    const id = ++requestId.current;
    const controller = new AbortController();
    append ? setMoreLoading(true) : setLoading(true);
    append ? setMoreError('') : setError('');
    try {
      const page = await api.history.list({ type, cursor: append ? pageCursor : undefined, signal: controller.signal });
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
  }, [api, type]);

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
    await applyBatch(() => api.library.save(chosen.map(resource), targetFolderId), chosen, '保存', false);
  }

  async function applyBatch(action, targets, verb, remove) {
    setBusy(true);
    try {
      const started = await action();
      const value = started?.operation_id ? await waitForAssetOperation(started.operation_id, api.operations.get) : started;
      const results = assetBatchResults(value, targets.map(resource));
      const succeeded = new Set(results.filter((entry) => entry.success).map((entry) => entry.input.resource_id));
      setNotice(batchResultNotice(results, verb));
      setSelected(new Set(targets.filter((item) => !succeeded.has(item.id)).map(stableKey)));
      if (remove) setItems((current) => current.filter((item) => !succeeded.has(item.id)));
      setDialog(null);
      if (succeeded.size) { publishAssetChange(remove ? 'history' : 'library'); if (remove) publishAssetChange('recycle'); }
    } catch (actionError) { setNotice(getErrorMessage(actionError, '操作失败，请重试')); }
    finally { setBusy(false); }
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

  async function downloadSelected() {
    if (chosen.length === 1) {
      await run(async () => {
        const result = await api.downloads.resolve(resource(chosen[0]));
        const url = result?.download_url || result?.url;
        if (!url) throw new Error('服务端未返回下载地址');
        const anchor = document.createElement('a'); anchor.href = url; anchor.download = chosen[0].name || ''; anchor.click();
      }, '下载已开始');
    } else await run(async () => {
      const task = await api.downloads.create(chosen.map(resource));
      rememberDownloadTask(accountKey, task);
    }, 'ZIP 打包任务已创建，可稍后从任务状态继续下载');
  }

  async function downloadItem(item) {
    await run(async () => {
      const result = await api.downloads.resolve(resource(item));
      const url = result?.download_url || result?.url;
      if (!url) throw new Error('服务端未返回下载地址');
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = item.name || '';
      anchor.click();
    }, `已开始下载“${item.name || '生成结果'}”`);
  }

  async function removeSelected() {
    await applyBatch(() => api.history.remove(chosen.map((item) => item.id)), chosen, '删除', true);
  }

  async function removeItem(item) {
    await applyBatch(() => api.history.remove([item.id]), [item], '删除', true);
  }

  return (
    <section className={panelShell} aria-label="生成历史" onClickCapture={selectionAnchor.onClickCapture} onKeyDownCapture={selectionAnchor.onKeyDownCapture}>
      <div className="flex min-h-[48px] flex-wrap items-center gap-3 px-6" style={{ flex: '0 1 auto', height: 'auto' }}>
        <div className="shrink-0">
          <Tabs options={TYPES} value={type} onChange={setType} variant="plain-ghost" gap="24px" containerStyle={SECONDARY_TABS_STYLE} />
        </div>
        <AssetBatchActions anchor={selectionAnchor.anchor} count={chosen.length} busy={busy} onClear={() => setSelected(new Set())}>
          <BatchTextAction icon={<Save size={16} />} disabled={busy} onClick={() => setDialog({ type: 'save' })}>保存到资产</BatchTextAction>
          <BatchTextAction icon={<Plus size={16} />} disabled={busy} onClick={importCanvas}>添加到新画布</BatchTextAction>
          <BatchTextAction icon={<Download size={16} />} disabled={busy} onClick={downloadSelected}>下载</BatchTextAction>
          <BatchTextAction icon={<Trash2 size={16} />} disabled={busy} dangerOnHover onClick={() => setDialog({ type: 'delete' })}>删除</BatchTextAction>
        </AssetBatchActions>
      </div>
      {notice && <InlineNotice tone={notice.includes('失败') ? 'error' : 'neutral'}>{notice}</InlineNotice>}
      <AssetDownloadTasks accountKey={accountKey} api={api} />
      <AssetPanelStatus loading={loading} error={error} empty={!items.length} emptyText="暂无生成历史" onRetry={() => load()}>
        <div className={contentShell} style={{ paddingTop: '12px', paddingBottom: '16px' }}>
          <div className="flex flex-col gap-[16px]">
            {timeline.map((group) => (
              <section key={group.date} aria-label={group.date}>
                <h2 className="mb-2 text-[14px] font-normal leading-5 text-white/60">{group.date}</h2>
                <AssetFolderGrid>
                  {group.items.map((item) => {
                    const key = stableKey(item);
                    return (
                      <HistoryResultCard
                        key={item.id}
                        item={item}
                        selected={selected.has(key)}
                        onToggleSelect={() => setSelected((value) => toggleSelected(value, key))}
                        onDownload={() => downloadItem(item)}
                        onDelete={() => removeItem(item)}
                      />
                    );
                  })}
                </AssetFolderGrid>
              </section>
            ))}
          </div>
          <LoadMore cursor={cursor} loading={moreLoading} error={moreError} onLoad={() => load({ append: true, pageCursor: cursor })} />
        </div>
      </AssetPanelStatus>
      {dialog?.type === 'delete' && <ConfirmDialog title="删除生成历史" manageFocus busy={busy} confirmText="移入回收站" description="所选生成历史将移入回收站，保留 30 天。角色定稿、分镜已选素材、画布节点和已保存到我的资产的副本不受影响。" onCancel={() => setDialog(null)} onConfirm={removeSelected} />}
      {dialog?.type === 'save' && <AssetFolderPickerDialog title="保存到我的资产" busy={busy} api={api} onCancel={() => setDialog(null)} onConfirm={saveSelected} />}
    </section>
  );
}
