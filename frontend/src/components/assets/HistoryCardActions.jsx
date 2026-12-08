import { useState } from 'react';
import { Download } from 'lucide-react';
import { DeleteIcon, Tooltip } from '../ui';
import { SaveToAssetIcon, CanvasTabIcon } from '../ui/AssetShortcutIcons';
import ConfirmDialog from '../ConfirmDialog';

/** History card shortcuts; confirmation stays mounted when the pointer leaves the card. */
export default function HistoryCardActions({ visible, onSave, onAddToCanvas, onDownload, onDelete, deleteTitle, deleteDescription, deleteConfirmText }) {
  const [confirm, setConfirm] = useState(false);
  const actions = [
    { label: '保存到资产', icon: <SaveToAssetIcon />, onClick: onSave },
    ...(onAddToCanvas ? [{ label: '添加到画布', icon: <CanvasTabIcon />, onClick: onAddToCanvas }] : []),
    { label: '下载', icon: <Download size={16} />, onClick: onDownload },
    { label: '删除', icon: <DeleteIcon size={16} color="currentColor" />, onClick: () => setConfirm(true), danger: true },
  ];
  return <>
    <div className={'absolute bottom-[8px] right-[8px] z-[3] flex justify-end gap-[8px] focus-within:opacity-100 focus-within:pointer-events-auto ' + (visible ? 'opacity-100' : 'pointer-events-none opacity-0')}
      onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
      {actions.map(action => <Tooltip key={action.label} label={action.label}>
        <button type="button" aria-label={action.label} onClick={action.onClick}
          className={'flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[6px] border-0 bg-black/50 p-0 text-white/80 transition-colors hover:bg-black/70 focus-visible:outline focus-visible:outline-1 focus-visible:outline-white' + (action.danger ? ' hover:text-red-300' : ' hover:text-white')}>
          {action.icon}
        </button>
      </Tooltip>)}
    </div>
    {confirm && <ConfirmDialog title={deleteTitle} description={deleteDescription} confirmText={deleteConfirmText}
      onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); onDelete?.(); }} />}
  </>;
}
