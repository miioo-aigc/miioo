import { useActiveAssetSelection } from './AssetTabActivity';
import { useEffect, useRef } from 'react';
/* eslint-disable react-refresh/only-export-components -- 资产面板共享的小型展示组件和纯选择工具集中维护。 */
import { X } from 'lucide-react';
import { showGlobalToast } from '../../stores/toastStore';
import { createContext, useContext } from 'react';
import Button from '../ui/Button';
import CanvasToolbarButton from '../canvas/CanvasToolbarButton';
import AssetFloatingToolbar from './AssetFloatingToolbar';
import { EmptyAssetState } from './AssetsEmptyState';

const FloatingActionsContext = createContext(false);

export const panelShell = 'flex min-h-0 flex-1 flex-col bg-[#161616] text-white';
export const toolbarShell = 'flex min-h-[64px] flex-wrap items-center gap-3 border-b border-white/10 px-6 py-3';
export const contentShell = 'min-h-0 flex-1 overflow-y-auto px-6 py-5';

export function AssetReadFailure() {
  return <div role="alert" className="flex min-h-[140px] flex-1 flex-col items-center justify-center gap-[8px] px-[24px] py-[24px] text-center"><EmptyAssetState /><p className="m-0 text-font-size-14 text-text-hint">获取失败</p></div>;
}

export function AssetPanelStatus({ loading, error, empty, emptyText, children }) {
  if (loading && empty) return <div className="flex flex-1 items-center justify-center text-sm text-white/55">正在加载…</div>;
  if (error && !loading) return <AssetReadFailure />;
  if (empty) return <div className="flex flex-1 items-center justify-center text-sm text-white/45">{emptyText}</div>;
  return children;
}

export function notifyAssetNotice(message) {
  if (!message) return;
  showGlobalToast(message, /失败|错误|无法|失效/.test(message) ? 'error' : 'info');
}

export function BatchTextAction({
  icon,
  children,
  onClick,
  disabled = false,
  dangerOnHover = false,
  iconOnly = false,
  className = '',
  ...props
}) {
  const floating = useContext(FloatingActionsContext);
  if (floating) return (
    <CanvasToolbarButton label={typeof children === 'string' ? children : undefined} showLabel={!iconOnly} disabled={disabled} onClick={onClick} className={`${dangerOnHover ? 'asset-floating-toolbar__danger' : ''} ${className}`} {...props}>
      {icon}{!iconOnly && children}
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
  const tabActive = useActiveAssetSelection(count, onClear);
  if (!count) return null;
  if (!tabActive) return null;
  return (
    <AssetFloatingToolbar anchor={anchor} label={`已选择 ${count} 项`}>
      <FloatingActionsContext.Provider value={true}>
        <span className="mr-[4px] shrink-0 whitespace-nowrap text-[14px] leading-[20px] text-white/45">已选 {count} 项</span>
        {children}
        <BatchTextAction iconOnly disabled={busy} icon={<X size={16} />} onClick={onClear}>取消选择</BatchTextAction>
      </FloatingActionsContext.Provider>
    </AssetFloatingToolbar>
  );
}

export function AutoPage({ cursor, loading, error, onLoad }) {
  const marker = useRef(null);
  useEffect(() => {
    const target = marker.current;
    if (!target || !cursor || loading || error) return;
    const root = target.parentElement;
    let active = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!active || !entry.isIntersecting || !root.clientHeight) return;
      active = false;
      observer.disconnect();
      onLoad();
    }, { root });
    observer.observe(target);
    return () => { active = false; observer.disconnect(); };
  }, [cursor, loading, error, onLoad]);

  if (!cursor) return null;
  if (error) return <LoadMore cursor={cursor} loading={loading} error={error} onLoad={onLoad} />;
  return <div ref={marker} aria-hidden="true" className="h-px shrink-0" />;
}

export function LoadMore({ cursor, loading, error, onLoad }) {
  if (error) return <AssetReadFailure />;
  if (!cursor && !error) return null;
  return (
    <div className="flex items-center justify-center gap-3 py-6">
      <Button variant="secondary" loading={loading} onClick={onLoad}>加载更多</Button>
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
