import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Button from '../ui/Button';
import Tabs from '../ui/Tabs';
import { assetManagementApi } from '../../api/assetManagement';
import { getErrorMessage } from '../../api/error';
import { AssetPanelStatus, ConfirmDialog, InlineNotice, LoadMore, SelectionBar, contentShell, panelShell, selectedItems, stableKey, toggleSelected } from './AssetManagementShared';
import { waitForAssetOperation } from '../../utils/assetOperations';
import { publishAssetChange, subscribeAssetChanges } from '../../utils/assetManagementEvents';

const FILTERS = [
  { value: '', label: '全部' },
  { value: 'generation_history', label: '生成历史' },
  { value: 'file', label: '文件' },
  { value: 'folder', label: '文件夹' },
];
const TYPE_NAME = { generation_history: '生成历史', file: '文件', folder: '文件夹' };

export default function RecycleBinPanel({ accountKey }) {
  const [filter, setFilter] = useState('');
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

  const load = useCallback(async ({ append = false, pageCursor } = {}) => {
    const id = ++requestId.current;
    append ? setMoreLoading(true) : setLoading(true);
    append ? setMoreError('') : setError('');
    try {
      const page = await assetManagementApi.recycle.list({ type: filter || undefined, cursor: append ? pageCursor : undefined });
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
  }, [filter]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 回收对象类型或账号变化时不能保留旧范围结果。
    setItems([]); setCursor(null); setSelected(new Set()); setNotice(''); load();
    return () => { requestId.current += 1; };
  }, [filter, accountKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => subscribeAssetChanges(({ domain }) => {
    if (domain === 'recycle' || domain === 'focus') load();
  }), [load]);

  async function run(action, success) {
    setBusy(true); setNotice('');
    try {
      const response = await action();
      const result = response?.operation_id ? await waitForAssetOperation(response.operation_id, assetManagementApi.operations.get) : response;
      setNotice(success(result)); setDialog(null); return result;
    } catch (actionError) {
      setNotice(getErrorMessage(actionError, '操作失败，请重试')); return null;
    } finally { setBusy(false); }
  }

  async function restore() {
    const ids = chosen.map((item) => item.id);
    const result = await run(() => assetManagementApi.recycle.restore(ids), (response) => {
      const renamed = (response?.items || []).filter((item) => item.renamed).length;
      return renamed ? '已恢复 ' + ids.length + ' 项，其中 ' + renamed + ' 项因同名自动改名' : '已恢复 ' + ids.length + ' 项';
    });
    if (result) { setItems((current) => current.filter((item) => !ids.includes(item.id))); setSelected(new Set()); publishAssetChange('recycle'); publishAssetChange('history'); publishAssetChange('library'); }
  }

  async function purge() {
    const ids = chosen.map((item) => item.id);
    const result = await run(() => assetManagementApi.recycle.purge(ids), () => '已彻底删除 ' + ids.length + ' 项');
    if (result) { setItems((current) => current.filter((item) => !ids.includes(item.id))); setSelected(new Set()); publishAssetChange('recycle'); }
  }

  async function empty() {
    const result = await run(() => assetManagementApi.recycle.empty(), (response) => response?.operation_id ? '清空任务已创建，正在由服务端处理' : '回收站已清空');
    if (result && !result.operation_id) { setItems([]); setSelected(new Set()); publishAssetChange('recycle'); }
  }

  return (
    <section className={panelShell} aria-label="回收站">
      <div className="flex h-[48px] shrink-0 items-center border-b border-white/5 px-6">
        <Tabs options={FILTERS} value={filter} onChange={setFilter} variant="plain-ghost" gap="24px" />
        <Button className="ml-auto" variant="danger" disabled={!items.length || busy} onClick={() => setDialog({ type: 'empty' })}>清空回收站</Button>
      </div>
      <SelectionBar count={chosen.length} busy={busy} onClear={() => setSelected(new Set())}>
        <Button variant="secondary" disabled={busy} onClick={restore}>恢复</Button>
        <Button variant="danger" disabled={busy} onClick={() => setDialog({ type: 'purge' })}>彻底删除</Button>
      </SelectionBar>
      {notice && <InlineNotice tone={notice.includes('失败') ? 'error' : 'neutral'}>{notice}</InlineNotice>}
      <AssetPanelStatus loading={loading} error={error} empty={!items.length} emptyText="回收站为空" onRetry={() => load()}>
        <div className={contentShell}>
          <div className="overflow-hidden rounded-xl border border-white/10">
            <div className="grid grid-cols-[minmax(180px,2fr)_110px_minmax(160px,1fr)_150px_100px] gap-4 bg-white/[0.04] px-4 py-3 text-xs text-white/40"><span>名称</span><span>类型</span><span>来源 / 原路径</span><span>删除时间</span><span>剩余天数</span></div>
            {items.map((item) => {
              const key = stableKey(item);
              return <button key={key} className={'grid w-full grid-cols-[minmax(180px,2fr)_110px_minmax(160px,1fr)_150px_100px] gap-4 border-t px-4 py-4 text-left text-sm ' + (selected.has(key) ? 'border-[#24E0C0]/50 bg-[#24E0C0]/10' : 'border-white/10 hover:bg-white/[0.03]')} onClick={() => setSelected((value) => toggleSelected(value, key))}>
                <span className="truncate">{item.name || '未命名'}</span>
                <span className="text-white/55">{TYPE_NAME[item.root_type] || item.root_type || '其他'}</span>
                <span className="truncate text-white/45">{item.original_path || item.source_snapshot?.name || '—'}</span>
                <span className="text-white/45">{item.deleted_at ? new Date(item.deleted_at).toLocaleString('zh-CN') : '—'}</span>
                <span className="text-white/55">{Number.isFinite(item.remaining_days) ? item.remaining_days + ' 天' : '—'}</span>
              </button>;
            })}
          </div>
          <LoadMore cursor={cursor} loading={moreLoading} error={moreError} onLoad={() => load({ append: true, pageCursor: cursor })} />
        </div>
      </AssetPanelStatus>
      {dialog?.type === 'purge' && <ConfirmDialog title="彻底删除" danger busy={busy} confirmText="彻底删除" description="彻底删除后无法恢复。已被角色、分镜、画布等位置使用的内容不受影响。" onCancel={() => setDialog(null)} onConfirm={purge} />}
      {dialog?.type === 'empty' && <ConfirmDialog title="清空回收站" danger busy={busy} confirmText="确认清空" description="清空后无法恢复。已被角色、分镜、画布等位置使用的内容不受影响。清空只冻结当前回收批次，新删除内容不会无提示加入本次任务。" onCancel={() => setDialog(null)} onConfirm={empty} />}
    </section>
  );
}
