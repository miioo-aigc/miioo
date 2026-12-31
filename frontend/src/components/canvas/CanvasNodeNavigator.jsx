/**
 * @file CanvasNodeNavigator.jsx
 * @structure-index
 *   CanvasNodeNavigator 左下角节点导航器；收起为计数入口，展开为可搜索、筛选、分组浏览和定位的侧拉窗。
 *   2026-11-06 宫格和列表图标接入 morphicons 平滑变形，宫格采用四个独立方块。
 *   2026-12-08 分组筛选展示匹配搜索词的组内普通节点卡片。
 *   2026-12-08 节点数量只统计普通节点，组合仅作为容器展示。
 *   搜索命中组名时默认收起并保留完整子树，仅命中节点时展开路径。
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, CircleX } from 'lucide-react';
import { MorphIcon } from 'morphicons/react';
import AsyncImagePreview from '../AsyncImagePreview';
import { Button } from '../ui/Button';
import TextField from '../ui/TextField';
import Tooltip from '../ui/Tooltip';
import CanvasNodeIcon from './CanvasNodeIcon';
import { ClipCover } from './ClipCanvasNode';
import { CANVAS_SEARCH_TYPES, canvasSearchName, canvasSearchParts } from './CanvasSearch.js';
import { getCanvasNodeNavigator } from './CanvasNodeNavigatorData.js';
import { getCanvasImagePreview, getCanvasVideoPoster } from './CanvasMediaSources.js';
import CanvasSearchNodeRow from './CanvasSearchNodeRow';
import './CanvasNodeNavigator.css';
import nodeNavigatorEmptyIcon from '../../assets/node-navigator-empty.svg';

const EMPTY_COLLAPSED_GROUPS = new Set();

// Morphicons consumes icon data, not React components.
const GRID_ICON = [
  ['rect', { width: 7, height: 7, x: 3, y: 3, rx: 1 }],
  ['rect', { width: 7, height: 7, x: 14, y: 3, rx: 1 }],
  ['rect', { width: 7, height: 7, x: 3, y: 14, rx: 1 }],
  ['rect', { width: 7, height: 7, x: 14, y: 14, rx: 1 }],
];
const LIST_ICON = [
  ['path', { d: 'M3 5h.01' }],
  ['path', { d: 'M3 12h.01' }],
  ['path', { d: 'M3 19h.01' }],
  ['path', { d: 'M8 5h13' }],
  ['path', { d: 'M8 12h13' }],
  ['path', { d: 'M8 19h13' }],
];

function PanelGlyph() {
  return <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M4 2.5H12C12.828 2.5 13.5 3.172 13.5 4V12C13.5 12.828 12.828 13.5 12 13.5H4C3.172 13.5 2.5 12.828 2.5 12V4C2.5 3.172 3.172 2.5 4 2.5Z" fill="none" stroke="currentColor" />
    <path d="M4 2.5H5C5.828 2.5 6.5 3.172 6.5 4V12C6.5 12.828 5.828 13.5 5 13.5H4C3.172 13.5 2.5 12.828 2.5 12V4C2.5 3.172 3.172 2.5 4 2.5Z" fill="none" stroke="currentColor" />
  </svg>;
}

function CollapseGlyph() {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M4.7002 7.99719H14" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M8.66663 12L4.66663 8L8.66663 4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M2 12V4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

function GroupGlyph() {
  return <svg width="16" height="16" viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M1.333 3V13.667L3 7H13.167V5C13.167 4.632 12.868 4.333 12.5 4.333H8L6.333 2.333H2C1.632 2.333 1.333 2.632 1.333 3Z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M13.333 13.667L14.667 7H2.938L1.333 13.667H13.333Z" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

function HighlightedName({ name, query }) {
  return canvasSearchParts(name, query).map((part, index) => part.match
    ? <mark key={index} className="canvas-node-navigator__match">{part.text}</mark>
    : <span key={index}>{part.text}</span>);
}

function PreviewFallback({ type }) {
  return <span className="canvas-node-navigator__preview-fallback"><CanvasNodeIcon nodeType={type} size={20} /></span>;
}

function NodeCard({ item, nodes, query, onLocate, viewMode }) {
  const { node } = item;
  const asset = node.data?.asset;
  const preview = node.type === 'image'
    ? getCanvasImagePreview(asset)
    : node.type === 'video' ? getCanvasVideoPoster(asset) : '';
  const name = canvasSearchName(node);

  if (viewMode === 'list') {
    return <CanvasSearchNodeRow node={node} nodes={nodes} query={query} active={Boolean(node.selected)}
      onClick={() => onLocate(node.id)} />;
  }

  return <button type="button" className="canvas-node-navigator__card" data-selected={Boolean(node.selected)}
    onClick={() => onLocate(node.id)} title={name}>
    <span className="canvas-node-navigator__card-title">
      <span className="canvas-node-navigator__node-icon"><CanvasNodeIcon nodeType={node.type} /></span>
      <span className="canvas-node-navigator__card-name"><HighlightedName name={name} query={query} /></span>
    </span>
    <span className="canvas-node-navigator__preview">
      {node.type === 'clip'
        ? <ClipCover clip={node.data?.clip} nodes={nodes} fallback={<PreviewFallback type="clip" />} />
        : preview
        ? <AsyncImagePreview plain decorative automaticRecovery src={preview} alt="" draggable={false}
          imageStyle={{ objectFit: 'cover' }} />
        : <PreviewFallback type={node.type} />}
    </span>
  </button>;
}

function GroupSection({ group, nodes, query, collapsedGroups, onToggleGroup, onLocate, viewMode, depth = 0 }) {
  const expanded = !collapsedGroups.has(group.id);
  const name = canvasSearchName(group.node);
  return <section className="canvas-node-navigator__group" data-depth={depth}>
    <div className="canvas-node-navigator__group-header">
      <button type="button" className="canvas-node-navigator__group-name" onClick={() => onLocate(group.node.id)} title={name}>
        <span className="canvas-node-navigator__group-icon"><GroupGlyph /></span>
        <span><HighlightedName name={name} query={query} /></span>
      </button>
      <button type="button" className="canvas-node-navigator__group-toggle" aria-label={expanded ? `收起${name}` : `展开${name}`}
        aria-expanded={expanded} onClick={() => onToggleGroup(group.id)}>
        <ChevronDown size={12} strokeWidth={1.7} aria-hidden="true" />
      </button>
    </div>
    {expanded && <div className="canvas-node-navigator__group-body">
      {group.childNodes.length > 0 && <div className="canvas-node-navigator__grid">
        {group.childNodes.map((item) => <NodeCard key={item.node.id} item={item} nodes={nodes} query={query}
          onLocate={onLocate} viewMode={viewMode} />)}
      </div>}
      {group.childGroups.map((childGroup) => <GroupSection key={childGroup.id} group={childGroup} nodes={nodes} query={query}
        collapsedGroups={collapsedGroups} onToggleGroup={onToggleGroup} onLocate={onLocate} viewMode={viewMode}
        depth={depth + 1} />)}
    </div>}
  </section>;
}

export default function CanvasNodeNavigator({ nodes, open, onOpenChange, onLocate }) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [viewMode, setViewMode] = useState('grid');
  const [browseCollapsed, setBrowseCollapsed] = useState(EMPTY_COLLAPSED_GROUPS);
  const [searchToggles, setSearchToggles] = useState(EMPTY_COLLAPSED_GROUPS);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  const data = useMemo(() => getCanvasNodeNavigator(nodes, query, type), [nodes, query, type]);
  const searching = query.trim().length > 0;
  const collapsedGroups = useMemo(() => {
    if (!searching) return browseCollapsed;
    const result = new Set(data.initiallyCollapsed);
    for (const id of searchToggles) {
      if (!result.delete(id)) result.add(id);
    }
    return result;
  }, [searching, browseCollapsed, data, searchToggles]);

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => {
      cancelAnimationFrame(frame);
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      const otherModal = event.target.closest?.('[role="dialog"][aria-modal="true"]');
      if (otherModal && !panelRef.current?.contains(otherModal)) return;
      event.preventDefault();
      event.stopPropagation();
      onOpenChange(false);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onOpenChange, open]);

  const close = () => onOpenChange(false);
  const updateQuery = (value) => {
    setQuery(value);
    setSearchToggles(EMPTY_COLLAPSED_GROUPS);
  };
  const toggleGroup = (id) => {
    const setCollapsedGroups = searching ? setSearchToggles : setBrowseCollapsed;
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  return <div className="canvas-node-navigator-shell" data-open={open ? 'true' : 'false'}
    onContextMenu={(event) => event.stopPropagation()}>
    <Tooltip variant="canvas" label="展开节点侧栏" placement="top" offset={8}>
    <button type="button" className="canvas-node-navigator__collapsed"
      aria-haspopup="dialog" aria-expanded={open} aria-hidden={open ? 'true' : undefined}
      tabIndex={open ? -1 : undefined} aria-label={`展开节点导航器，共 ${data.totalNodeCount} 节点`}
      onClick={() => onOpenChange(true)}>
      <span className="canvas-node-navigator__panel-glyph"><PanelGlyph /></span>
      <span>共 {data.totalNodeCount} 节点</span>
    </button>
    </Tooltip>
    <aside ref={panelRef} className="canvas-node-navigator" role="dialog" aria-label="节点导航器"
      aria-hidden={!open} inert={open ? undefined : true}>
      <form className="canvas-node-navigator__search-row" role="search"
        onSubmit={(event) => { event.preventDefault(); inputRef.current?.focus(); }}>
        <TextField inputRef={inputRef} value={query} onChange={(event) => updateQuery(event.target.value)}
          aria-label="搜索节点名称" placeholder="搜索节点" autoComplete="off" spellCheck="false" showFocusState={false}
          wrapperClassName="canvas-node-navigator__search-field"
          inputClassName="canvas-node-navigator__search-input"
          suffix={<span className="flex shrink-0 items-center gap-1">
            {query && <button type="button" aria-label="清空搜索" title="清空搜索"
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-text-hint hover:text-text-primary focus-visible:text-text-primary"
              onClick={() => {
                updateQuery('');
                inputRef.current?.focus();
              }}>
              <CircleX size={16} aria-hidden="true" />
            </button>}
            <Button type="submit" variant="secondary" size="small"
              className="canvas-node-navigator__search-button !h-[24px] !rounded-[6px] !px-[8px]">搜索</Button>
          </span>} />
        <Tooltip variant="canvas" label={viewMode === 'grid' ? '切换为列表展示' : '切换为宫格展示'}>
          <Button variant="secondary" size="large" iconOnly
            className="canvas-node-navigator__view-toggle"
            aria-label={viewMode === 'grid' ? '切换为列表展示' : '切换为宫格展示'}
            aria-pressed={viewMode === 'list'}
            onClick={() => setViewMode((current) => current === 'grid' ? 'list' : 'grid')}
            icon={<MorphIcon icon={viewMode === 'grid' ? GRID_ICON : LIST_ICON}
              className={viewMode === 'grid' ? 'canvas-node-navigator__view-glyph--grid' : undefined}
              size={14} strokeWidth={1.5} absoluteStrokeWidth
              spring="smooth" reducedMotion="user" aria-hidden="true" />} />
        </Tooltip>
      </form>
      <div className="canvas-node-navigator__filters" role="group" aria-label="节点类型筛选">
        {CANVAS_SEARCH_TYPES.map((item) => <button key={item.value} type="button" aria-pressed={type === item.value}
          onClick={() => {
            if (type !== item.value) setSearchToggles(EMPTY_COLLAPSED_GROUPS);
            setType(item.value);
          }}>{item.label}</button>)}
      </div>
      <div className="canvas-node-navigator__content" aria-live="polite" data-view={viewMode}>
        {!nodes.length && <div className="canvas-node-navigator__empty" role="status"><img src={nodeNavigatorEmptyIcon} width={48} height={48} alt="" aria-hidden="true" /><span>暂无节点</span></div>}
        {nodes.length > 0 && data.count === 0 && <div className="canvas-node-navigator__empty" role="status">未找到匹配节点</div>}
        {open && data.groups.map((group) => <GroupSection key={group.id} group={group} nodes={nodes} query={query}
          collapsedGroups={collapsedGroups} onToggleGroup={toggleGroup} onLocate={onLocate} viewMode={viewMode} />)}
        {open && data.ungrouped.length > 0 && <div className="canvas-node-navigator__grid">
          {data.ungrouped.map((item) => <NodeCard key={item.node.id} item={item} nodes={nodes} query={query}
            onLocate={onLocate} viewMode={viewMode} />)}
        </div>}
      </div>
      <div className="canvas-node-navigator__footer">
        <Tooltip variant="canvas" label="收起节点侧栏" placement="top" offset={8}>
        <button type="button" className="canvas-node-navigator__back" aria-label="收起节点侧栏"
          onClick={close}>
          <CollapseGlyph />
        </button>
        </Tooltip>
        <span aria-live="polite">共 {data.nodeCount} 节点</span>
      </div>
    </aside>
  </div>;
}
