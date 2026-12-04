import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import Button from '../ui/Button';
import { assetManagementApi as defaultAssetManagementApi } from '../../api/assetManagement';
import { getErrorMessage } from '../../api/error';
import { AssetBatchActions, AssetPanelStatus, BatchTextAction, InlineNotice, LoadMore, contentShell, panelShell, selectedItems, stableKey, toggleSelected } from './AssetManagementShared';
import ConfirmDialog from '../ConfirmDialog';
import { waitForAssetOperation } from '../../utils/assetOperations';
import { publishAssetChange, subscribeAssetChanges } from '../../utils/assetManagementEvents';
import RecycleBinCard from './RecycleBinCard';
import AssetFolderGrid from './AssetFolderGrid';
import { useAssetSelectionAnchor } from './AssetFloatingToolbar';
import { groupAssetsByDate } from '../../utils/historyTimeline';
import { assetBatchResults, batchResultNotice } from '../../utils/assetBatchResults';

export default function RecycleBinPanel({ accountKey, api = defaultAssetManagementApi }) {
  const selectionAnchor = useAssetSelectionAnchor();
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [moreLoading, setMoreLoading] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(null);
  const requestId = useRef(0);
  const chosen = useMemo(() => selectedItems(items, selected), [items, selected]);
  const timeline = useMemo(() => groupAssetsByDate(items), [items]);

  const load = useCallback(async ({ append = false, pageCursor } = {}) => {
    const id = ++requestId.current;
    append ? setMoreLoading(true) : setLoading(true);
    append ? setMoreError('') : setError('');
    try {
      const page = await api.recycle.list({ cursor: append ? pageCursor : undefined });
      if (id !== requestId.current) return;
      const next = Array.isArray(page?.items) ? page.items : [];
      setItems((current) => append ? [...current, ...next] : next);
      setCursor(page?.next_cursor ?? null);
    } catch (requestError) {
      if (id !== requestId.current) return;
      const message = getErrorMessage(requestError, '回收站加载失败');
      append ? setMoreError(message) : setError(message);
    } finally {
      if (id === requestId.current) { setLoading(false); setMoreLoading(false); }
    }
  }, [api]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 账号变化时不能保留旧账号的回收站结果。
    setItems([]); setCursor(null); setSelected(new Set()); setNotice(''); load();
    return () => { requestId.current += 1; };
  }, [accountKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => subscribeAssetChanges(({ domain }) => {
    if (domain === 'recycle' || domain === 'focus') load();
  }), [load]);

  async function run(action, success) {
    setBusy(true); setNotice('');
    try {
      const response = await action();
      const result = response?.operation_id ? await waitForAssetOperation(response.operation_id, api.operations.get) : response;
      setNotice(success(result)); setDialog(null); return result;
    } catch (actionError) {
      setNotice(getErrorMessage(actionError, '操作失败，请重试')); return null;
    } finally { setBusy(false); }
  }

  async function restore() {
    await applyBatch('restore', '恢复');
  }

  async function purge() {
    await applyBatch('purge', '彻底删除');
  }

  async function applyBatch(action, verb) {
    const ids = chosen.map((item) => item.id);
    let results;
    const result = await run(() => api.recycle[action](ids), (response) => {
      results = assetBatchResults(response, ids.map((recycle_id) => ({ recycle_id })));
      const locations = action === 'restore' ? results.filter((entry) => entry.success).map(({ result: item }) => item ? `${item.actual_name || '资产'}：${item.actual_path || '生成历史'}${item.fallback_to_root ? '（原目录不可用，已恢复到根目录）' : ''}${item.renamed ? '（已自动改名）' : ''}` : '').filter(Boolean) : [];
      return [batchResultNotice(results, verb), ...locations].join('；');
    });
    if (result) {
      const successIds = new Set(results.filter((entry) => entry.success).map((entry) => entry.input.recycle_id));
      setItems((current) => current.filter((item) => !successIds.has(item.id)));
      setSelected(new Set(chosen.filter((item) => !successIds.has(item.id)).map(stableKey)));
      publishAssetChange('recycle');
      if (action === 'restore') { publishAssetChange('history'); publishAssetChange('library'); }
    }
  }

  async function empty() {
    const result = await run(() => api.recycle.empty(), (response) => response?.operation_id ? '清空任务已创建，正在由服务端处理' : '回收站已清空');
    if (result && !result.operation_id) { setItems([]); setSelected(new Set()); publishAssetChange('recycle'); }
  }

  return (
    <section className={panelShell} aria-label="回收站" onClickCapture={selectionAnchor.onClickCapture} onKeyDownCapture={selectionAnchor.onKeyDownCapture}>
      <div className="flex min-h-[48px] shrink-0 flex-wrap items-center gap-[24px] px-[24px] py-[8px]">
        <p className="text-[14px] leading-[24px] text-text-secondary">回收站为您保存最多近30天的已删除资产，超出时间范围的将自动清除，您可以现在直接<Button variant="link" disabled={!items.length || busy} onClick={() => setDialog({ type: 'empty' })} className="!inline-flex !h-auto align-baseline">清空回收站</Button>，来节省磁盘资源。</p>
          <AssetBatchActions anchor={selectionAnchor.anchor} count={chosen.length} busy={busy} onClear={() => setSelected(new Set())}>
            <BatchTextAction icon={<RotateCcw size={16} />} disabled={busy} onClick={restore}>恢复</BatchTextAction>
            <BatchTextAction icon={<Trash2 size={16} />} disabled={busy} dangerOnHover onClick={() => setDialog({ type: 'purge' })}>彻底删除</BatchTextAction>
          </AssetBatchActions>
      </div>
      {notice && <InlineNotice tone={notice.includes('失败') ? 'error' : 'neutral'}>{notice}</InlineNotice>}
      <AssetPanelStatus loading={loading} error={error} empty={!items.length} emptyText="回收站为空" onRetry={() => load()}>
        <div className={contentShell} style={{ paddingTop: 8 }}>
          <div className="flex flex-col gap-[16px]">
            {timeline.map((group) => (
              <section key={group.date} aria-label={group.date}>
                <h2 className="mb-[8px] text-[14px] font-normal leading-[20px] text-white/60">{group.date}</h2>
                <AssetFolderGrid>
            {group.items.map((item) => {
              const key = stableKey(item);
              return (
                <RecycleBinCard
                  key={key}
                  item={item}
                  selected={selected.has(key)}
                  onToggleSelect={() => setSelected((value) => toggleSelected(value, key))}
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
      {dialog?.type === 'purge' && <ConfirmDialog title="彻底删除" manageFocus busy={busy} confirmText="彻底删除" description="彻底删除后无法恢复。已被角色、分镜、画布等位置使用的内容不受影响。" onCancel={() => setDialog(null)} onConfirm={purge} />}
      {dialog?.type === 'empty' && <ConfirmDialog title="清空回收站" manageFocus busy={busy} confirmText="确认清空" description="清空后无法恢复。已被角色、分镜、画布等位置使用的内容不受影响。清空只冻结当前回收批次，新删除内容不会无提示加入本次任务。" onCancel={() => setDialog(null)} onConfirm={empty} />}
    </section>
  );
}
