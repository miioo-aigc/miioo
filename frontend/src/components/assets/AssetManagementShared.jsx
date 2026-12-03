/* eslint-disable react-refresh/only-export-components -- 资产面板共享的小型展示组件和纯选择工具集中维护。 */
import { X } from 'lucide-react';
import { createContext, useContext } from 'react';
import Button from '../ui/Button';
import CanvasToolbarButton from '../canvas/CanvasToolbarButton';
import AssetFloatingToolbar from './AssetFloatingToolbar';

const FloatingActionsContext = createContext(false);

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

export function BatchTextAction({
  icon,
  children,
  onClick,
  disabled = false,
  dangerOnHover = false,
  className = '',
  ...props
}) {
  const floating = useContext(FloatingActionsContext);
  if (floating) return (
    <CanvasToolbarButton label={typeof children === 'string' ? children : undefined} showLabel disabled={disabled} onClick={onClick} className={`${dangerOnHover ? 'asset-floating-toolbar__danger' : ''} ${className}`} {...props}>
      {icon}{children}
    </CanvasToolbarButton>
  );
  const color = dangerOnHover
    ? 'text-white/80 hover:text-text-danger focus-visible:text-text-danger'
    : 'text-white/80 hover:text-white focus-visible:text-white';
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex h-[32px] shrink-0 cursor-pointer items-center justify-center gap-[6px] whitespace-nowrap rounded-sm border-0 bg-transparent p-0 text-[14px] leading-[20px] transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-brand-main disabled:cursor-not-allowed disabled:text-white/30 ${color} ${className}`}
      {...props}
    >
      {icon && <span className="inline-flex size-[16px] shrink-0 items-center justify-center" aria-hidden="true">{icon}</span>}
      <span>{children}</span>
    </button>
  );
}

export function AssetBatchActions({ count, busy, onClear, children, anchor }) {
  if (!count) return null;
  return (
    <AssetFloatingToolbar anchor={anchor} label={`已选择 ${count} 项`}>
      <FloatingActionsContext.Provider value={true}>
        <span className="shrink-0 whitespace-nowrap text-[14px] leading-[20px] text-white/45">已选 {count} 项</span>
        {children}
        <BatchTextAction disabled={busy} icon={<X size={16} />} onClick={onClear}>取消选择</BatchTextAction>
      </FloatingActionsContext.Provider>
    </AssetFloatingToolbar>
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
