import ListLoading from '../feedback/ListLoading';
import { useEffect, useRef, useState, useId } from 'react';
import { createPortal } from 'react-dom';
import { Folder, ChevronRight, ArrowLeft, FolderOpen, FolderPlus } from 'lucide-react';
import { Button } from '../ui';
import ConfirmDialog from '../ConfirmDialog';
import Radio from '../ui/Radio';
import ModalCloseButton from '../ui/ModalCloseButton';
import useCanvasLibraryBrowser from './UseCanvasLibraryBrowser';

export function CanvasLibraryDialog({ title, busy, onClose, children, footer, fixedHeight = false, radiusClass = 'rounded-[8px]' }) {
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.focus();
    return () => previous?.focus();
  }, []);
  const handleKey = (event) => {
    if (event.key === 'Escape' && !busy) onClose();
    if (event.key !== 'Tab') return;
    const controls = Array.from(ref.current.querySelectorAll('button:not(:disabled),input:not(:disabled),[tabindex="0"]'));
    const first = controls[0];
    const last = controls.at(-1);
    if (!first) { event.preventDefault(); return; }
    if (event.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  return createPortal(<div className="fixed inset-0 z-[2100] flex items-center justify-center bg-black/60 p-[16px] backdrop-blur-[12px]" onClick={() => !busy && onClose()}>
      <section ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} onKeyDown={handleKey} onClick={(event) => event.stopPropagation()} style={fixedHeight ? { height: '520px' } : undefined} className={`flex max-h-[85vh] w-[480px] max-w-full flex-col overflow-hidden ${radiusClass} border border-white/10 bg-surface-modal text-text-primary`}>
      <header className="flex shrink-0 items-center justify-between gap-[16px] p-[24px]"><h2 className="text-[16px]">{title}</h2><ModalCloseButton disabled={busy} onClick={onClose} /></header>
      <div className={`min-h-0 overflow-auto px-[24px] pb-[24px] text-[14px] ${fixedHeight ? 'flex flex-1 flex-col' : ''}`}>{children}</div>
      <footer className="flex shrink-0 flex-wrap justify-end gap-[8px] border-t border-white/10 p-[16px]">{footer}</footer>
    </section>
  </div>, document.body);
}

export function CanvasLibraryDestinationDialog({ collection, selection, sourceFolderId, busy, onClose, onConfirm }) {
  const browser = useCanvasLibraryBrowser(collection);
  const { path, page, loading, error } = browser;
  const forbidden = new Set(selection.filter((item) => item.type === 'folder').map((item) => item.id));
  forbidden.add(sourceFolderId);
  const root = { id: collection.root_folder_id, name: '项目根目录' };

  return (
    <FolderDestinationDialog
      title="移动到"
      root={root}
      path={path}
      page={page}
      loading={loading}
      error={error}
      busy={busy}
      forbiddenIds={forbidden}
      onClose={onClose}
      onConfirm={onConfirm}
      onRoot={browser.root}
      onBack={browser.back}
      onEnter={browser.enter}
      onRetry={browser.retry}
      onMore={browser.more}
    />
  );
}

/**
 * 通用目录目标选择视图。
 * 2026-12-03：画布资产库与“我的资产”移动/复制/保存共用同一弹窗结构和交互。
 */
export function FolderDestinationDialog({
  title,
  root,
  path,
  page,
  loading,
  error,
  busy,
  forbiddenIds = new Set(),
  getDisabledReason,
  onClose,
  onConfirm,
  onRoot,
  onBack,
  onEnter,
  onRetry,
  onMore,
  onNavigate,
  onCreateFolder,
  rootHint,
  emptyText = '没有子文件夹',
}) {
  const radioName = useId();
  const [target, setTarget] = useState(null);
  const destination = target || (path.length > 1 ? path.at(-1) : null);
  const items = Array.isArray(page?.items) ? page.items : [];
  const visibleFolders = items.filter((item) => item.type === 'folder');
  const targetPath = (item) => {
    if (item.id === root.id) return root.name;
    const parents = path.slice(1).map((entry) => entry.name).filter(Boolean);
    return [root.name, ...parents, item.name].filter(Boolean).join(' / ');
  };

  const renderRow = (item, isRoot = false) => {
    const reason = getDisabledReason?.(item) || (forbiddenIds.has(item.id) ? '不能选择此目录' : '');
    const disabled = busy || loading || Boolean(error) || Boolean(reason);
    return <div key={item.id} title={reason || undefined} className="group/folder-row flex items-center gap-[12px] rounded-[6px] px-[12px] py-[12px] hover:bg-white/5">
      <label className={`flex min-w-0 flex-1 items-center gap-[12px] ${disabled ? 'cursor-not-allowed opacity-30' : 'cursor-pointer'}`}>
        <Radio name={radioName} value={item.id} checked={target?.id === item.id} disabled={disabled} onChange={() => setTarget({ ...item, path: targetPath(item) })} />
        <Folder size={18} className="shrink-0" /><span className="truncate">{item.name}</span>{isRoot && rootHint && <span className="shrink-0 text-white/50">{rootHint}</span>}
      </label>
      {(!isRoot || path.length > 1) && <button type="button" disabled={busy || loading || Boolean(error) || forbiddenIds.has(item.id)} aria-label={isRoot ? '浏览根目录' : `进入${item.name}`} onClick={() => { setTarget(null); if (isRoot) onRoot?.(); else onEnter?.(item); }} className="flex h-[24px] shrink-0 cursor-pointer items-center justify-center gap-[4px] rounded-[6px] text-white/60 opacity-0 group-hover/folder-row:opacity-100 group-focus-within/folder-row:opacity-100 focus-visible:opacity-100">展开<ChevronRight size={16} /></button>}
    </div>;
  };

  return <CanvasLibraryDialog fixedHeight radiusClass="rounded-[16px]" title={title} busy={busy} onClose={onClose} footer={<>
    {onCreateFolder && <Button variant="link" className="mr-auto" icon={<FolderPlus size={16} />} contentClassName="!text-white/80 group-hover:!text-white" disabled={busy || loading || Boolean(error)} onClick={onCreateFolder}>新建文件夹</Button>}
    <Button variant="secondary" disabled={busy} onClick={onClose}>取消</Button>
    <Button loading={busy} disabled={busy || loading || Boolean(error) || !destination || forbiddenIds.has(destination.id) || Boolean(destination && getDisabledReason?.(destination))} onClick={() => onConfirm(destination.id)}>确认</Button>
  </>}>
    {path.length > 1 && <nav aria-label="目标文件夹路径" className="mb-[12px] flex flex-wrap items-center gap-[8px]">
      <button type="button" aria-label="返回上一级" title="返回上一级" disabled={busy || loading} onClick={() => { setTarget(null); onBack?.(); }} className="flex h-[24px] w-[24px] cursor-pointer shrink-0 items-center justify-center self-start rounded-[6px] text-white-60 hover:text-white disabled:opacity-30"><ArrowLeft size={16} /></button>
      {path.map((entry, index) => <span key={entry.id ?? 'root'} className="flex min-w-0 items-center gap-[8px]">
        {index > 0 && <span className="text-white/30">/</span>}
        <button type="button" disabled={busy || loading || index === path.length - 1} className="max-w-[160px] cursor-pointer truncate text-white/60 hover:text-white disabled:cursor-default disabled:text-white" onClick={() => { setTarget(null); if (onNavigate) onNavigate(index); else if (index === 0) onRoot?.(); }}>{entry.name}</button>
      </span>)}
    </nav>}
    <div role="group" aria-label="目标文件夹">
      {path.length === 1 && !forbiddenIds.has(root.id) && renderRow(root, true)}
      {!loading && !error && visibleFolders.map((item) => renderRow(item))}
    </div>
    {loading && <ListLoading />}
    {error && <div role="alert">{error}<Button variant="link" onClick={() => { setTarget(null); onRetry?.(); }}>重试</Button></div>}
    {!loading && !error && visibleFolders.length === 0 && !page?.next_cursor && <div role="status" className="flex min-h-[100px] flex-1 flex-col items-center justify-center gap-[12px] text-text-secondary"><FolderOpen size={64} strokeWidth={1} className="text-white/20" aria-hidden="true" /><p>{emptyText}</p></div>}
    {page?.next_cursor && <Button disabled={busy || loading} onClick={onMore}>加载更多</Button>}
  </CanvasLibraryDialog>;
}

export function CanvasLibraryDeleteDialog({ preview, collection, busy, onClose, onConfirm }) {
  const impact = preview.impact;
  return <ConfirmDialog title="确认删除" busy={busy} manageFocus onCancel={onClose} onConfirm={onConfirm} confirmText="确认删除">
    <div>
      {collection && <p className="mb-[12px]">删除资产集合不会删除对应的画布项目。</p>}
      <p>将删除 {impact.folder_count} 个文件夹、{impact.native_asset_count} 个原生素材，并移除 {impact.reference_only_count} 条引用收录。</p>
      {impact.native_asset_count > 0 && <p className="mt-[12px] text-text-danger">原生素材的所有收录及画布引用将失效。节点与连线保留，只清空媒体内容。</p>}
      {impact.reference_only_count > 0 && <p className="mt-[12px] text-text-secondary">仅移除引用收录时，不删除外部原件，也不清空画布节点的内容。</p>}
      <p className="mt-[12px] text-text-secondary">影响 {impact.affected_project_count} 个项目、{impact.affected_canvas_count} 个画布、{impact.affected_node_count} 个节点。此操作没有前端恢复入口。</p>
      {preview.affected_projects?.length > 0 && <p className="mt-[12px] break-words">涉及项目：{preview.affected_projects.map((item) => item.name).join('、')}{preview.next_projects_cursor ? '等' : ''}</p>}
    </div>
  </ConfirmDialog>;
}
