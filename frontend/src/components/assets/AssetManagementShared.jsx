/* eslint-disable react-refresh/only-export-components -- 资产面板共享的小型展示组件和纯选择工具集中维护。 */
import Button from '../ui/Button';

export const panelShell = 'flex min-h-0 flex-1 flex-col bg-[#161616] text-white';
export const toolbarShell = 'flex min-h-[64px] flex-wrap items-center gap-3 border-b border-white/10 px-6 py-3';
export const contentShell = 'min-h-0 flex-1 overflow-y-auto px-6 py-5';

export function AssetPanelStatus({ loading, error, empty, emptyText, onRetry, children }) {
  if (loading && empty) return <div className="flex flex-1 items-center justify-center text-sm text-white/55">正在加载…</div>;
  if (error && empty) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <div className="text-sm text-white/70">{error}</div>
        <Button variant="secondary" onClick={onRetry}>重新加载</Button>
      </div>
    );
  }
  if (empty) return <div className="flex flex-1 items-center justify-center text-sm text-white/45">{emptyText}</div>;
  return children;
}

export function InlineNotice({ tone = 'neutral', children, action }) {
  const color = tone === 'error' ? 'border-red-400/30 bg-red-400/10 text-red-100' : 'border-white/10 bg-white/[0.04] text-white/65';
  return (
    <div className={`mx-6 mt-4 flex items-center justify-between gap-4 rounded-lg border px-4 py-3 text-sm ${color}`}>
      <span>{children}</span>{action}
    </div>
  );
}

export function SelectionBar({ count, busy, onClear, children }) {
  if (!count) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#202020] px-6 py-3">
      <span className="mr-2 text-sm text-white/70">已选择 {count} 项</span>
      {children}
      <Button variant="text" disabled={busy} onClick={onClear}>取消选择</Button>
    </div>
  );
}

export function ConfirmDialog({ title, description, confirmText = '确认', danger = false, busy, onCancel, onConfirm, children }) {
  return (
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 px-5" role="dialog" aria-modal="true" aria-label={title}>
      <div className="w-full max-w-[460px] rounded-2xl border border-white/10 bg-[#202020] p-6 shadow-2xl">
        <h2 className="text-lg font-semibold">{title}</h2>
        {description && <p className="mt-3 text-sm leading-6 text-white/65">{description}</p>}
        {children}
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="secondary" disabled={busy} onClick={onCancel}>取消</Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={onConfirm}>{confirmText}</Button>
        </div>
      </div>
    </div>
  );
}

export function LoadMore({ cursor, loading, error, onLoad }) {
  if (!cursor && !error) return null;
  return (
    <div className="flex items-center justify-center gap-3 py-6">
      {error && <span className="text-sm text-red-200">{error}</span>}
      <Button variant="secondary" loading={loading} onClick={onLoad}>{error ? '重试加载' : '加载更多'}</Button>
    </div>
  );
}

export const stableKey = (item) => `${item.node_type || item.root_type || item.media_type || 'item'}:${item.id}`;
export const selectedItems = (items, selected) => items.filter((item) => selected.has(stableKey(item)));

export function toggleSelected(previous, key) {
  const next = new Set(previous);
  if (next.has(key)) next.delete(key); else next.add(key);
  return next;
}
