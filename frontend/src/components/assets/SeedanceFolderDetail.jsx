/**
 * Seedance 素材库文件夹详情。
 * 2026-12-08：组内素材支持多选下载和删除；未选中时点击查看详情。
 * 负责图片/视频展示和上传入口，数据请求与页面状态由父面板编排。
 * 2026-11-06 本地上传支持多选，onUpload 接收文件数组；保留 CreateCard 242×160px 尺寸及上传菜单。
 */

import ListLoading from '../feedback/ListLoading';
import { useEffect, useRef, useState } from 'react';
import SeedanceAssetCard from './SeedanceAssetCard';
import { CreateCard, DeleteIcon } from '../ui';
import { Download, RefreshCw } from 'lucide-react';
import ConfirmDialog from '../ConfirmDialog';
import { AssetBatchActions, BatchTextAction } from './AssetManagementShared';
import { useAssetAsyncScope } from '../../hooks/useAssetAsyncScope';
import { useAssetSelectionAnchor } from './AssetFloatingToolbar';
import { AssetReadFailure } from './AssetManagementShared';
import AssetFolderGrid from './AssetFolderGrid';
import { ASSET_CARD_ASPECT_RATIO } from './AssetFolderGridSizing';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";

export default function SeedanceFolderDetail({ folder, assets = [], loading = false, error = '', uploading = false, onBack, onUpload, onSelectFromLibrary, onPreview, onDownload, onDelete, onDeleteMany, onReauthenticate, onReauthenticateMany, reauthenticating = false }) {
  const captureAction = useAssetAsyncScope(folder.id);
  const [selected, setSelected] = useState(new Set());
  const [batchBusy, setBatchBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const selectionAnchor = useAssetSelectionAnchor();
  const chosen = assets.filter(asset => selected.has(asset.id) && asset.uploadState !== 'uploading');
  const busy = batchBusy || reauthenticating;
  const canReauthenticate = chosen.length > 0 && chosen.every(asset =>
    ['expired', 'revoked', 'invalid'].includes(String(asset.status || '').trim().toLowerCase()));
  const reauthenticateSelected = async () => {
    if (busy || !canReauthenticate) return;
    const ticket = captureAction();
    setBatchBusy(true);
    try { await onReauthenticateMany?.(chosen); }
    finally { if (ticket.isCurrent()) setBatchBusy(false); ticket.release(); }
  };
  const toggle = asset => setSelected(previous => {
    const next = new Set(previous);
    if (next.has(asset.id)) next.delete(asset.id); else next.add(asset.id);
    return next;
  });
  const downloadSelected = async () => {
    if (batchBusy) return;
    setBatchBusy(true);
    const ticket = captureAction();
    try { for (const asset of chosen) { if (!ticket.isCurrent()) break; await onDownload?.(asset); } }
    finally { if (ticket.isCurrent()) setBatchBusy(false); ticket.release(); }
  };
  const deleteSelected = async () => {
    if (batchBusy) return;
    setBatchBusy(true);
    try {
      await onDeleteMany?.(chosen);
      setSelected(new Set());
      setConfirmDelete(false);
    } finally { setBatchBusy(false); }
  };
  const inputRef = useRef(null);
  const uploadMenuRef = useRef(null);
  const [uploadMenuOpen, setUploadMenuOpen] = useState(false);
  const [uploadMenuPosition, setUploadMenuPosition] = useState({ x: 0, y: 0 });
  const [hoveredUploadMenuItem, setHoveredUploadMenuItem] = useState(null);
  const [pressedUploadMenuItem, setPressedUploadMenuItem] = useState(null);

  useEffect(() => {
    if (!uploadMenuOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!uploadMenuRef.current?.contains(event.target)) setUploadMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [uploadMenuOpen]);

  const handleFileChange = (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length) onUpload?.(files);
  };

  return (
    <div
      onClickCapture={selectionAnchor.onClickCapture}
      onKeyDownCapture={selectionAnchor.onKeyDownCapture}
      style={{
        flex: '1 1 0%',
        minHeight: 0,
        overflow: 'auto',
        padding: '0 24px 8px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        fontFamily: FONT,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px', flexShrink: 0 }}>
        <button
          type="button"
          onClick={onBack}
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF66' }}
        >
          返回/
        </button>
        <span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF' }}>{folder.name}</span>
      </div>

      <div style={{ position: 'relative', flex: '1 1 0%', minHeight: '200px', display: 'flex', flexDirection: 'column' }}>
        {error && !loading && <AssetReadFailure />}
        {loading && <ListLoading style={{ position: 'absolute', inset: 0, height: '100%' }} />}
        <AssetFolderGrid className={loading || error ? 'hidden' : 'content-start'}>
        <input
          ref={inputRef}
          accept=".jpeg,.jpg,.png,.webp,.gif,.heic,.mp4,.mov,.mp3,.wav,image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,audio/mpeg,audio/wav"
          type="file"
          multiple
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />
        <div ref={uploadMenuRef} style={{ position: 'relative', width: '100%', aspectRatio: ASSET_CARD_ASPECT_RATIO }}>
          <CreateCard
            label="上传"
            className="h-full"
            style={{ aspectRatio: ASSET_CARD_ASPECT_RATIO }}
            busy={uploading}
            disabled={loading}
            aria-haspopup="menu"
            aria-expanded={uploadMenuOpen}
            onClick={(event) => {
              if (uploadMenuOpen) {
                setUploadMenuOpen(false);
                return;
              }
              const menuWidth = 168;
              const menuHeight = 82;
              const gap = 8;
              setUploadMenuPosition({
                x: Math.min(event.clientX + gap, window.innerWidth - menuWidth - gap),
                y: Math.min(event.clientY + gap, window.innerHeight - menuHeight - gap),
              });
              setUploadMenuOpen(true);
            }}
          />
          {uploadMenuOpen && !uploading && !loading ? (
            <div role="menu" style={{ position: 'fixed', top: `${uploadMenuPosition.y}px`, left: `${uploadMenuPosition.x}px`, zIndex: 1202, minWidth: '148px', padding: '4px', border: '1px solid #FFFFFF14', borderRadius: '8px', background: '#1C1C1C', boxShadow: '0 8px 24px rgba(0,0,0,0.45)' }}>
              <button
                type="button"
                role="menuitem"
                onClick={() => { setUploadMenuOpen(false); inputRef.current?.click(); }}
                onMouseEnter={() => setHoveredUploadMenuItem('local')}
                onMouseLeave={() => { setHoveredUploadMenuItem(null); setPressedUploadMenuItem(null); }}
                onMouseDown={() => setPressedUploadMenuItem('local')}
                onMouseUp={() => setPressedUploadMenuItem(null)}
                style={{ display: 'block', width: '100%', height: '32px', padding: '0 12px', border: 0, borderRadius: '6px', background: pressedUploadMenuItem === 'local' ? '#FFFFFF1A' : hoveredUploadMenuItem === 'local' ? '#FFFFFF0F' : 'transparent', color: hoveredUploadMenuItem === 'local' ? '#FFFFFF' : '#FFFFFFCC', cursor: 'pointer', textAlign: 'left', fontFamily: FONT, fontSize: '14px', outline: 'none', transition: 'background 100ms, color 100ms' }}
                onFocus={(event) => { event.currentTarget.style.boxShadow = '0 0 0 2px rgba(45,195,225,0.6) inset'; }}
                onBlur={(event) => { event.currentTarget.style.boxShadow = 'none'; }}
              >从本地上传</button>
              <button
                type="button"
                role="menuitem"
                onClick={() => { setUploadMenuOpen(false); onSelectFromLibrary?.(); }}
                onMouseEnter={() => setHoveredUploadMenuItem('library')}
                onMouseLeave={() => { setHoveredUploadMenuItem(null); setPressedUploadMenuItem(null); }}
                onMouseDown={() => setPressedUploadMenuItem('library')}
                onMouseUp={() => setPressedUploadMenuItem(null)}
                style={{ display: 'block', width: '100%', height: '32px', padding: '0 12px', border: 0, borderRadius: '6px', background: pressedUploadMenuItem === 'library' ? '#FFFFFF1A' : hoveredUploadMenuItem === 'library' ? '#FFFFFF0F' : 'transparent', color: hoveredUploadMenuItem === 'library' ? '#FFFFFF' : '#FFFFFFCC', cursor: 'pointer', textAlign: 'left', fontFamily: FONT, fontSize: '14px', outline: 'none', transition: 'background 100ms, color 100ms' }}
                onFocus={(event) => { event.currentTarget.style.boxShadow = '0 0 0 2px rgba(45,195,225,0.6) inset'; }}
                onBlur={(event) => { event.currentTarget.style.boxShadow = 'none'; }}
              >从资产库选择</button>
            </div>
          ) : null}
        </div>
        {assets.map((asset) => <SeedanceAssetCard key={asset.id} asset={asset} width="100%" aspectRatio={ASSET_CARD_ASPECT_RATIO}
          showSelection selected={selected.has(asset.id)} disabled={busy || asset.uploadState === 'uploading'}
          onToggleSelect={toggle} onClick={chosen.length ? toggle : onPreview}
          onPreview={onPreview} onDownload={onDownload} onDelete={onDelete} onReauthenticate={onReauthenticate} />)}
        </AssetFolderGrid>
      </div>
      <AssetBatchActions count={chosen.length} busy={busy} anchor={selectionAnchor.anchor} onClear={() => setSelected(new Set())}>
        <BatchTextAction icon={<RefreshCw size={16} />} disabled={busy || !canReauthenticate} onClick={reauthenticateSelected}>重新认证</BatchTextAction>
        <BatchTextAction iconOnly icon={<Download size={16} />} disabled={busy} onClick={downloadSelected}>下载</BatchTextAction>
        <BatchTextAction iconOnly dangerOnHover icon={<DeleteIcon size={16} color="currentColor" />} disabled={busy} onClick={() => setConfirmDelete(true)}>删除</BatchTextAction>
      </AssetBatchActions>
      {confirmDelete && <ConfirmDialog title="确认删除" description={`所选${chosen.length}项素材将被永久删除，无法恢复。`} busy={batchBusy} manageFocus confirmText="删除" onCancel={() => setConfirmDelete(false)} onConfirm={deleteSelected} />}
    </div>
  );
}
