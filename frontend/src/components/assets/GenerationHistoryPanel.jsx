import { SaveToAssetIcon, CanvasTabIcon } from '../ui/AssetShortcutIcons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { useAssetAsyncScope } from '../../hooks/useAssetAsyncScope';
import { showGlobalToast } from '../../stores/toastStore';
import Tabs from '../ui/Tabs';
import { assetManagementApi as defaultAssetManagementApi } from '../../api/assetManagement';
import { getErrorMessage } from '../../api/error';
import { downloadWithFeedback } from './AssetSingleDownload';
import { AssetBatchActions, AssetPanelStatus, BatchTextAction, notifyAssetNotice, AutoPage, contentShell, panelShell, selectedItems, stableKey, toggleSelected } from './AssetManagementShared';
import ConfirmDialog from '../ConfirmDialog';
import AssetFolderPickerDialog from './AssetFolderPickerDialog';
import AssetFolderGrid from './AssetFolderGrid';
import HistoryResultCard from './HistoryResultCard';
import { useAssetSelectionAnchor } from './AssetFloatingToolbar';
import { createAssetZipDownload } from './AssetZipDownload';
import { publishAssetChange, subscribeAssetChanges } from '../../utils/assetManagementEvents';
import { groupHistoryItemsByCompletedDate } from '../../utils/historyTimeline';
import { importAssetsToNewCanvas } from '../../utils/assetCanvasImport';
import { assetBatchResults, batchResultNotice } from '../../utils/assetBatchResults';
import { waitForAssetOperation } from '../../utils/assetOperations';
import { rememberLibraryGeneration } from '../../utils/LibraryGeneration';
import { getAuthSessionGeneration } from '../../api/request';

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

export default function GenerationHistoryPanel({ accountKey, ownerId, api = defaultAssetManagementApi }) {
  const selectionAnchor = useAssetSelectionAnchor();
  const [type, setType] = useState('all');
  const captureAction = useAssetAsyncScope(JSON.stringify([accountKey, type]));
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [moreLoading, setMoreLoading] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(null);
  const requestId = useRef(0);
  const mutationPending = useRef(false);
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
      setCursor(append && page?.next_cursor === pageCursor ? null : page?.next_cursor ?? null);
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
    setItems([]); setCursor(null); setSelected(new Set()); notifyAssetNotice(''); setBusy(false); setDialog(null);
    load();
    return () => { requestId.current += 1; };
  }, [type, accountKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => subscribeAssetChanges(({ domain }) => {
    if (domain === 'history') load();
  }), [load]);

  async function run(action, success) {
    const ticket = captureAction();
    setBusy(true); notifyAssetNotice('');
    try { await action(ticket); if (!ticket.isCurrent()) return false; if (success) notifyAssetNotice(success); setDialog(null); return true; }
    catch (actionError) { if (ticket.isCurrent()) notifyAssetNotice(getErrorMessage(actionError, '操作失败，请重试')); return false; }
    finally { if (ticket.isCurrent()) setBusy(false); ticket.release(); }
  }

  async function saveSelected(targetFolderId) {
    const targets = dialog?.item ? [dialog.item] : chosen;
    await applyBatch((ticket) => api.library.save(targets.map(resource), targetFolderId, { signal: ticket.signal }), targets, '保存', false);
  }

  async function applyBatch(action, targets, verb, remove) {
    if (mutationPending.current) return;
    mutationPending.current = true;
    const ticket = captureAction();
    setBusy(true);
    notifyAssetNotice('');
    try {
      const started = await action(ticket);
      if (!ticket.isCurrent()) return;
      const value = started?.operation_id ? await waitForAssetOperation(started.operation_id, api.operations.get, { signal: ticket.signal }) : started;
      if (!ticket.isCurrent()) return;
      const results = assetBatchResults(value, targets.map(resource));
      if (!remove) rememberLibraryGeneration(getAuthSessionGeneration(), targets, results);
      const succeeded = new Set(results.filter((entry) => entry.success).map((entry) => entry.input.resource_id));
      showGlobalToast(batchResultNotice(results, verb), succeeded.size === targets.length ? 'success' : 'error');
      if (!dialog?.item) setSelected(new Set(targets.filter((item) => !succeeded.has(item.id)).map(stableKey)));
      if (remove) setItems((current) => current.filter((item) => !succeeded.has(item.id)));
      if (succeeded.size === targets.length) setDialog(null);
      if (succeeded.size) { publishAssetChange(remove ? 'history' : 'library', remove ? { action: 'delete', historyIds: [...succeeded] } : {}); if (remove) publishAssetChange('recycle'); }
    } catch (actionError) { if (ticket.isCurrent()) {
      const message = getErrorMessage(actionError, '操作失败，请重试');
      showGlobalToast(message, 'error');
    } }
    finally { mutationPending.current = false; if (ticket.isCurrent()) setBusy(false); ticket.release(); }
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

  async function downloadSelected() {
    if (chosen.length === 1) {
      await run(async (ticket) => {
        await downloadWithFeedback(() => api.downloads.resolve(resource(chosen[0])), { filename: chosen[0].name || '生成结果', signal: ticket.signal });
      });
    } else await run(async (ticket) => {
      await createAssetZipDownload(api, chosen.map(resource), ticket);
    });
  }

  async function downloadItem(item) {
    await run(async (ticket) => {
      await downloadWithFeedback(() => api.downloads.resolve(resource(item)), { filename: item.name || '生成结果', signal: ticket.signal });
    });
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
          <BatchTextAction icon={<SaveToAssetIcon />} disabled={busy} onClick={() => setDialog({ type: 'save' })}>保存到资产</BatchTextAction>
          <BatchTextAction icon={<CanvasTabIcon />} disabled={busy} onClick={() => importCanvas()}>添加到画布</BatchTextAction>
          <BatchTextAction iconOnly icon={<Download size={16} />} disabled={busy} onClick={downloadSelected}>下载</BatchTextAction>
          <BatchTextAction iconOnly icon={<Trash2 size={16} />} disabled={busy} dangerOnHover onClick={() => setDialog({ type: 'delete' })}>删除</BatchTextAction>
        </AssetBatchActions>
      </div>
      <AssetPanelStatus loading={loading} error={error} empty={!items.length && !cursor} emptyText="暂无生成历史" onRetry={() => load()}>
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
                        showVideoPlayIcon
                        item={item}
                        enableEditing
                        ownerId={ownerId}
                        api={api}
                        selected={selected.has(key)}
                        selectionMode={selected.size > 0}
                        onToggleSelect={() => setSelected((value) => toggleSelected(value, key))}
                        onDownload={() => downloadItem(item)}
                        onAddToCanvas={() => importCanvas([item], false)}
                        onSaveToAsset={() => !busy && setDialog({ type: 'save', item })}
                        onDelete={() => removeItem(item)}
                      />
                    );
                  })}
                </AssetFolderGrid>
              </section>
            ))}
          </div>
          <AutoPage cursor={cursor} loading={loading || moreLoading} error={moreError} onLoad={() => load({ append: true, pageCursor: cursor })} />
        </div>
      </AssetPanelStatus>
      {dialog?.type === 'delete' && <ConfirmDialog title="删除生成历史" manageFocus busy={busy} confirmText="移入回收站" description="所选生成历史将移入回收站，保留 30 天。角色定稿、分镜已选素材、画布节点和已保存到我的资产的副本不受影响。" onCancel={() => setDialog(null)} onConfirm={removeSelected} />}
      {dialog?.type === 'save' && <AssetFolderPickerDialog title="保存到我的资产" busy={busy} api={api} onCancel={() => !busy && setDialog(null)} onConfirm={saveSelected} />}
    </section>
  );
}
