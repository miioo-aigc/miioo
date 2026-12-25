import { createPortal } from 'react-dom';
import { Copy, CopyPlus, ClipboardPaste, Group, Ungroup, Layers, Layers2, Trash2, LogOut, FolderInput, Plus, Undo2, Redo2, Download, Upload } from 'lucide-react';
import CanvasAssetLibraryIcon from './CanvasAssetLibraryIcon';
import { DropdownMenu } from '../ui';
import ConfirmDialog from '../ConfirmDialog';
import { canMoveCanvasNodesInto } from './CanvasGroupTransfer';
import CanvasNodeIcon from './CanvasNodeIcon';
import { CANVAS_NODE_MENU_ITEMS } from './CanvasNodeAddMenuConfig';
import { canvasDescendantIds } from './CanvasNodeActions';

export default function CanvasNodeActionOverlays({ menu, dialog, nodes, canPaste, canUndo, canRedo, onAction, onCloseMenu, onCloseDialog, onConfirm, onAddNode, onUpload, onSelectAssets }) {
  const node = nodes.find((item) => item.id === menu?.id);
  const selected = nodes.filter((item) => item.selected);
  const groups = nodes.filter((item) => item.type === 'canvasGroup');
  const addToGroup = {
    key: 'moveInto', label: '添加到组', icon: <FolderInput size={16} />,
    submenuMaxVisible: 6, submenuWidth: 200,
    items: groups.length ? groups.map((group) => ({
      key: group.id, label: <span className="block truncate" title={group.data.label}>{group.data.label}</span>,
      disabled: !canMoveCanvasNodesInto(nodes, selected.map((item) => item.id), group.id),
      onClick: () => onAction('moveInto', group.id),
    })) : [{ key: 'empty', label: '暂无分组', disabled: true }],
  };
  const item = (key, label, shortcut, Icon, disabled = false) => ({ key,
    label: <span className="flex items-center justify-between gap-[16px]"><span>{label}</span><span className="shrink-0 text-[12px] text-text-hint">{shortcut}</span></span>,
    icon: <Icon size={16} />, disabled, danger: key === 'clear', dangerOnHover: key === 'delete', onClick: () => onAction(key),
  });
  // 空白处右键不带组归属；展开组右键把新素材归入当前组，与菜单里的四类新建节点一致。
  const createNodeTarget = { flowPosition: menu?.flowPosition, parentId: node?.type === 'canvasGroup' ? node.id : undefined };
  const createNode = {
    key: 'create', label: '新建节点', icon: <Plus size={16} />,
    items: [
      ...CANVAS_NODE_MENU_ITEMS.map(({ value, label }) => ({
        key: value, label, icon: <CanvasNodeIcon nodeType={value} />,
        onClick: () => onAddNode(value, menu.flowPosition, null, null, createNodeTarget.parentId),
      })),
      ...(onUpload || onSelectAssets ? [{ key: 'create-divider', type: 'separator' }] : []),
      ...(onUpload ? [{ key: 'create-upload', label: '本地上传', icon: <Upload size={16} />, onClick: () => onUpload(createNodeTarget) }] : []),
      ...(onSelectAssets ? [{ key: 'create-assets', label: '从资产中选择', icon: <CanvasAssetLibraryIcon />, onClick: () => onSelectAssets(createNodeTarget) }] : []),
    ],
  };
  const downloadIds = canvasDescendantIds(nodes, selected.map((item) => item.id));
  const downloadable = nodes.some((item) => downloadIds.has(item.id) && item.type !== 'canvasGroup' && (item.type === 'text' ? item.data?.content?.trim() : item.data?.asset?.url));
  const items = menu?.kind === 'pane' ? [
    createNode,
    item('paste', '粘贴节点', '⌘V', ClipboardPaste, !canPaste),
    item('undo', '撤销', '⌘Z', Undo2, !canUndo),
    item('redo', '重做', '⌘⇧Z', Redo2, !canRedo),
    item('clear', '清空画布', '', Trash2, !nodes.length),
  ] : node?.type === 'canvasGroup' ? [
    ...(!node.data.stacked && menu?.flowPosition ? [createNode, { key: 'create-divider', type: 'separator' }] : []),
    item('duplicate', '创建副本', '⌘D', CopyPlus),
    item('copy', '复制节点', '⌘C', Copy),
    { key: 'copy-divider', type: 'separator' },
    item('ungroup', '解组', '⌘⇧G', Ungroup),
    node.data.stacked ? item('unstack', '取消堆叠', '⌘⌥⇧G', Layers2) : item('stack', '堆叠组', '⌘⌥G', Layers),
    addToGroup,
    item('moveOut', '移出组', '', LogOut, !node?.parentId),
    { key: 'delete-divider', type: 'separator' },
    item('download', '下载', '', Download, !downloadable),
    item('delete', '删除组', '⌫ / del', Trash2),
  ] : [
    item('duplicate', '创建副本', '⌘D', CopyPlus),
    item('copy', '复制节点', '⌘C', Copy),
    { key: 'copy-divider', type: 'separator' },
    item('group', '组合', '⌘G', Group),
    addToGroup,
    item('moveOut', '移出组', '', LogOut, !node?.parentId),
    { key: 'delete-divider', type: 'separator' },
    ...(node?.type === 'clip' ? [] : [item('download', '下载', '', Download, !downloadable)]),
    item('delete', '删除节点', '⌫ / del', Trash2),
  ];
  return <>
    {menu && (node || menu.kind === 'pane') && createPortal(<DropdownMenu items={items} onClose={onCloseMenu}
      triggerSelector={node ? '[data-canvas-more-trigger]' : undefined} width="200px" style={{
      ...(['text', 'image', 'video', 'audio', 'clip'].includes(node?.type) ? { borderColor: 'rgba(255, 255, 255, 0.15)' } : {}),
      '--dropdown-menu-item-gap': '6px',
      position: 'fixed', bottom: 'auto', right: 'auto', zIndex: 100,
      maxWidth: 'calc(100vw - 16px)', maxHeight: 'calc(100vh - 16px)', overflowY: 'auto',
      left: Math.max(8, Math.min(menu.x, window.innerWidth - 208)),
      top: Math.max(8, Math.min(menu.y, window.innerHeight - (items.reduce((height, entry) => height + (entry.type === 'separator' ? 9 : 34), 18)))),
    }} />, document.body)}
    {dialog?.type === 'clear' && <ConfirmDialog title="创作任务执行中，确定要清空画布吗？"
      description="画布中存在执行中或排队中的任务。撤销仅恢复画布中的节点，不能保证找回本次生成结果。"
      confirmText="仍然清空" onConfirm={onConfirm} onCancel={onCloseDialog} />}
    {dialog?.type === 'delete' && <ConfirmDialog title="AI创作任务执行中，确定要删除吗？"
      description="所选节点或组内存在执行中或排队中的任务。撤销仅恢复画布中的节点，不能保证找回本次生成结果。"
      confirmText="仍然删除" onConfirm={onConfirm} onCancel={onCloseDialog} />}
  </>;
}
