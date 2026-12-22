import NameField from '../ui/NameField';
import { validateName } from '../../utils/nameRules';
import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, SquarePlus, FileInput, Ellipsis, Pencil, Copy, Trash2 } from 'lucide-react';
import { DropdownMenu, IconButton, Tooltip } from '../ui';
import ConfirmDialog from '../ConfirmDialog';

export default function CanvasListMenu({ canvases, archivedCanvases, activeCanvasId, busy, onSelectCanvas, onCreateCanvas, onRenameCanvas, onDuplicateCanvas, onDeleteCanvas, onImport, onClose }) {
  const [more, setMore] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const confirm = (canvas, purge) => setDeleting({ ...canvas, purge, requestId: crypto.randomUUID() });
  const [editing, setEditing] = useState(null);
  const [name, setName] = useState('');
  const submitting = useRef(false);
  const submit = async () => {
    if (submitting.current || busy || Boolean(validateName(name))) return;
    submitting.current = true;
    try {
      if (await onRenameCanvas(editing, name)) setEditing(null);
    } finally { submitting.current = false; }
  };
  return <div role="dialog" aria-label="项目画布列表" className="absolute top-[calc(100%+8px)] left-0 z-30 w-[176px] rounded-[8px] border border-stroke-normal bg-surface-card p-[4px]" style={{ boxShadow: '0 4px 16px var(--color-shadow)' }} onKeyDown={(event) => {
    event.stopPropagation();
    if (event.key === 'Escape' && !busy) { event.preventDefault(); if (deleting) setDeleting(null); else if (more) setMore(null); else if (editing) setEditing(null); else onClose(); }
  }}>
    <div className="max-h-[280px] overflow-y-auto" onScroll={() => setMore(null)}>
      {canvases.map((canvas) => <div key={canvas.id} className={`group/canvas-item flex h-[36px] items-center gap-[4px] rounded-[6px] px-[6px] ${canvas.id === activeCanvasId ? 'bg-white-10' : 'hover:bg-white-5'}`}>
        {editing === canvas.id ? <NameField compact autoFocus aria-label="画布名称" value={name} disabled={busy}
          wrapperClassName="min-w-0 flex-1" wrapperStyle={{ height: 28, padding: '0 4px' }}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing && event.keyCode !== 229) { event.preventDefault(); void submit(); }
          }} /> : <button type="button" disabled={busy} onClick={() => onSelectCanvas(canvas.id)} title={canvas.name}
          className="min-w-0 flex-1 truncate border-0 bg-transparent py-[6px] text-left text-[13px] text-text-secondary hover:text-text-primary disabled:cursor-wait">{canvas.name || '未命名画布'}</button>}
        <Tooltip variant="canvas" label={editing === canvas.id ? '保存名称' : '更多选项'}>
          <span className={`shrink-0 ${editing === canvas.id || more?.canvas.id === canvas.id ? '' : 'invisible group-hover/canvas-item:visible group-focus-within/canvas-item:visible'}`}><IconButton aria-label={editing === canvas.id ? '保存名称' : `${canvas.name}更多选项`} aria-haspopup={editing === canvas.id ? undefined : 'menu'} aria-expanded={more?.canvas.id === canvas.id} variant="link" className="!size-[24px]" disabled={busy || (editing === canvas.id && Boolean(validateName(name)))}
            contentClassName="!text-text-secondary group-hover:!text-text-primary group-active:!text-text-secondary"
            onClick={(event) => {
              if (editing === canvas.id) { void submit(); return; }
              const rect = event.currentTarget.getBoundingClientRect();
              setMore(more?.canvas.id === canvas.id ? null : { canvas,
                left: Math.max(8, rect.right + 168 <= window.innerWidth ? rect.right + 4 : rect.left - 164),
                top: Math.max(8, Math.min(rect.top, window.innerHeight - 160)),
              });
            }}>
            {editing === canvas.id ? <Check size={14} /> : <Ellipsis size={16} />}
          </IconButton></span>
        </Tooltip>
      </div>)}
      {archivedCanvases.length > 0 && <div className="px-[6px] py-[4px] text-[12px] text-text-secondary">已归档</div>}
      {archivedCanvases.map(canvas => <div key={canvas.id} className="flex items-center px-[6px]">
        <span className="flex-1 truncate text-[13px] text-text-secondary">{canvas.title}</span>
        <IconButton aria-label={`永久删除已归档画布${canvas.title}`} variant="link" disabled={busy} onClick={() => confirm(canvas, true)}><Trash2 size={14} /></IconButton>
      </div>)}
    </div>
    <div className="my-[4px] h-[1px] bg-stroke-normal" />
    <button type="button" disabled={busy} onClick={onCreateCanvas} className="flex h-[32px] w-full items-center gap-[4px] rounded-[6px] border-0 bg-transparent px-[10px] text-[13px] text-text-secondary hover:bg-white-5 hover:text-text-primary disabled:cursor-wait"><SquarePlus size={16} strokeWidth={1.7} />新增画布</button>
    <button type="button" disabled={busy} onClick={onImport} className="flex h-[32px] w-full items-center gap-[4px] rounded-[6px] border-0 bg-transparent px-[10px] text-[13px] text-text-secondary hover:bg-white-5 hover:text-text-primary disabled:cursor-wait"><FileInput size={16} strokeWidth={1.7} />导入画布文件</button>
    {more && createPortal(<div onPointerDown={(event) => event.stopPropagation()} onMouseDown={(event) => event.stopPropagation()}>
      <DropdownMenu width={160} onClose={() => setMore(null)} style={{ position: 'fixed', left: more.left, top: more.top, bottom: 'auto', right: 'auto', zIndex: 110 }} items={[
        { key: 'rename', label: '重命名', icon: <Pencil size={16} />, disabled: busy, onClick: () => { setEditing(more.canvas.id); setName(more.canvas.name || ''); } },
        { key: 'copy', label: '复制', icon: <Copy size={16} />, disabled: busy, onClick: () => onDuplicateCanvas(more.canvas.id) },
        { key: 'archive', label: '归档', disabled: busy || canvases.length <= 1, onClick: () => confirm(more.canvas, false) },
        { key: 'purge', label: '永久删除', icon: <Trash2 size={16} />, danger: true, disabled: busy || canvases.length <= 1, onClick: () => confirm(more.canvas, true) },
      ]} />
    </div>, document.body)}
    {deleting && <div onPointerDown={(event) => event.stopPropagation()} onMouseDown={(event) => event.stopPropagation()}><ConfirmDialog busy={busy} title={deleting.purge ? '永久删除画布？' : '归档画布？'}
      description={deleting.purge ? `「${deleting.title}」及全部节点版本将永久删除，无法恢复。独立引用、已导入副本和生成历史仍保留。` : `「${deleting.title}」归档后仍占用存储空间。`}
      confirmText={deleting.purge ? '永久删除' : '归档'} onCancel={() => { if (!busy) setDeleting(null); }}
      onConfirm={async () => { if (!busy && await onDeleteCanvas(deleting.id, deleting)) setDeleting(null); }} /></div>}
  </div>;
}
