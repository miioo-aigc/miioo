/**
 * @file CanvasProjectHeader.jsx
 * @structure-index
 *   CanvasProjectHeader 左上角返回、双名称编辑和项目内画布管理。
 *   2026-11-04：画布菜单由底部迁至名称右侧，复用现有画布动作与保存保护。
 *   2026-12-08：顶部栏层级高于节点导航侧栏，确保画布切换菜单完整展示。
 */
import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { IconButton, Tooltip } from '../ui';
import HomeLogo from '../home/HomeLogo';
import CanvasSaveIndicator from './CanvasSaveIndicator';
import CanvasHeaderName from './CanvasHeaderName';
import CanvasListMenu from './CanvasListMenu';
import { normalizeProjectName, PROJECT_NAME_MAX_LENGTH, validateProjectName } from './CanvasProjectName';
import './CanvasProjectHeader.css';

const validateCanvasName = value => validateProjectName(value).replace(/^项目名称/, '画布名称');

export default function CanvasProjectHeader({ clip, saveStatus, projectName, canvasName, onBackHome, onBackProjects, onRename, onImport,
  canvases, archivedCanvases, activeCanvasId, canvasListBusy, onSelectCanvas, onCreateCanvas, onRenameCanvas, onDuplicateCanvas, onDeleteCanvas }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef(null);
  useEffect(() => {
    const closeOutside = (event) => {
      if (!headerRef.current?.contains(event.target)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);
  const closeAfter = (action) => async (...args) => {
    if (await action(...args)) setMenuOpen(false);
  };
  return <div ref={headerRef} onKeyDown={(event) => { if (event.key === 'Escape') setMenuOpen(false); }} className="canvas-project-header absolute left-0 right-0 top-0 z-50 flex h-[60px] items-end gap-[16px] px-[24px] py-[18px] antialiased">
    <HomeLogo clickable={Boolean(onBackHome) && !clip?.busy} onClick={onBackHome} />
    <div className="h-[16px] w-[1px] shrink-0 bg-stroke-accent" />
    <div className="flex min-w-0 items-center gap-[8px]">
      <Tooltip variant="canvas" label={clip ? '返回画布' : '返回画布项目列表'} placement="bottom" offset={8}>
        <IconButton aria-label={clip ? '返回画布' : '返回画布项目列表'} disabled={clip?.busy} variant="link" className="!size-[18px]" onClick={onBackProjects}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="white" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2.00001 8H14" /><path d="M6 4L2 8L6 12" />
          </svg>
        </IconButton>
      </Tooltip>
      {clip ? <div className="flex min-w-0 items-center gap-[6px] text-[14px]">
        <span className="max-w-52 truncate" title={projectName}>{projectName}</span>
        <span className="text-text-hint">/</span>
        <span className="max-w-52 truncate" title={canvasName}>{canvasName}</span>
        <span className="text-text-hint">/</span>
        <span className="max-w-52 truncate" title={clip.name}>{clip.name}</span>
        <button type="button" className="flex shrink-0 cursor-pointer items-center disabled:cursor-wait" title="手动保存" aria-label="手动保存剪辑工程" disabled={clip.busy || saveStatus === 'saving'} onClick={clip.save}>
          <CanvasSaveIndicator status={saveStatus} />
        </button>
      </div> : <div className="relative flex items-center gap-[6px]">
        {projectName ? <CanvasHeaderName key={'project-' + activeCanvasId} name={projectName} label="项目名称" onRename={onRename} onStart={() => setMenuOpen(false)} disabled={canvasListBusy}
          maxLength={PROJECT_NAME_MAX_LENGTH} normalize={normalizeProjectName} validate={validateProjectName} />
          : <span role="status" aria-label="正在加载项目名称" className="h-3 w-20 rounded-sm bg-white/10" />}
        <span className="text-[14px] text-text-hint" aria-hidden="true">/</span>
        {canvasName ? <CanvasHeaderName key={activeCanvasId} name={canvasName} label="画布名称" onRename={(name) => onRenameCanvas(activeCanvasId, name)} onStart={() => setMenuOpen(false)} disabled={canvasListBusy}
          maxLength={PROJECT_NAME_MAX_LENGTH} normalize={normalizeProjectName} validate={validateCanvasName} />
          : <span role="status" aria-label="正在加载画布名称" className="h-3 w-16 rounded-sm bg-white/10" />}
        <button type="button" aria-label="画布菜单" aria-haspopup="dialog" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className="flex size-[18px] cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-white-80 hover:text-text-primary active:text-text-secondary">
          <ChevronDown size={16} strokeWidth={1.7} />
        </button>
        <CanvasSaveIndicator status={saveStatus} />
        {menuOpen && <CanvasListMenu canvases={canvases} archivedCanvases={archivedCanvases} activeCanvasId={activeCanvasId} busy={canvasListBusy} onClose={() => setMenuOpen(false)}
          onSelectCanvas={closeAfter(onSelectCanvas)} onCreateCanvas={closeAfter(onCreateCanvas)} onRenameCanvas={onRenameCanvas}
          onDuplicateCanvas={closeAfter(onDuplicateCanvas)} onDeleteCanvas={onDeleteCanvas} onImport={() => { setMenuOpen(false); onImport(); }} />}
      </div>}
    </div>
    {clip && <div className="ml-auto flex shrink-0 items-center gap-3 self-center">{clip.actions}</div>}
  </div>;
}
