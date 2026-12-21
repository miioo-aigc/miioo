/**
 * @file ProjectList.jsx
 * @structure-index 归档筛选与永久删除共用卡片和确认弹窗，按回执刷新。
 * 页面职责：项目筛选、卡片操作与弹窗编排；新建入口复用 CreateCard。
 * FONT L37
 * 图标组件 L43
 * MoreMenu L90
 * RenameModal L110
 * NewProjectCard L221
 * ProjectCard L225
 * ProjectList L357
 * ─── 更新记录 ───────────────────────────────────────────────────────
 *   2026-07-22  项目删除二次确认改用标准 ConfirmDialog
 *   2026-07-22  移除更多操作下拉菜单选项的黑色描边
 *   2026-07-22  按标准元素修正更多操作菜单项内边距和高度
 *   2026-09-22  项目卡片更多操作菜单按最长菜单项内容自适应宽度
 *   2026-07-22  按反馈将项目卡片标题信息列间距调整为 4px
 *   2026-07-15  抽离通用按钮组件并迁移弹窗操作按钮
 *   2026-07-15  将项目操作菜单项迁移到 Button 基础能力
 *   2026-07-15  按当前代码补齐结构索引行号

 *   2026-10-27 新建项目与新建草稿共用 CreateCard 视觉。
 *   2026-11-02 项目和画布列表复用素材库网格，卡片宽度统一为 216–270px。
 *   2026-11-23  列表加载统一青色圆点，首屏居中、追加置底。
 *   2026-11-27  重命名弹窗的项目名称限制为 50 字并显示字数计数器；历史超长名称可原样保存。
 */
import ListLoading from '../components/feedback/ListLoading';
import { useState, useRef, useEffect } from 'react';
import defaultCover from '../assets/project-default-cover.png';
import { formatRelativeTime } from '../utils/formatTime';
import { normalizeImageUrl } from '../utils/imageUrl';
import { Button, ButtonGroup, CreateCard, DeleteIcon, DropdownMenu, IconButton, TextButton, TextField } from '../components/ui';
import ConfirmDialog from '../components/ConfirmDialog';
import RemoteReadStatus from '../components/feedback/RemoteReadStatus';
import AssetFolderGrid from '../components/assets/AssetFolderGrid';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const PROJECT_NAME_MAX_LENGTH = 50;

// ── Icons ──────────────────────────────────────────────────────────────────

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
      <path d="M7 12.667C10.13 12.667 12.667 10.13 12.667 7C12.667 3.87 10.13 1.333 7 1.333C3.87 1.333 1.333 3.87 1.333 7C1.333 10.13 3.87 12.667 7 12.667Z" stroke="#FFFFFF" strokeLinejoin="round" />
      <path d="M11.074 11.074L13.902 13.902" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
      <path d="M8 5C8.552 5 9 4.552 9 4C9 3.448 8.552 3 8 3C7.448 3 7 3.448 7 4C7 4.552 7.448 5 8 5Z" fill="#FFFFFF" />
      <path d="M8 9C8.552 9 9 8.552 9 8C9 7.448 8.552 7 8 7C7.448 7 7 7.448 7 8C7 8.552 7.448 9 8 9Z" fill="#FFFFFF" />
      <path d="M8 12.667C8.552 12.667 9 12.219 9 11.667C9 11.114 8.552 10.667 8 10.667C7.448 10.667 7 11.114 7 11.667C7 12.219 7.448 12.667 8 12.667Z" fill="#FFFFFF" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
      <path d="M9.625 2.625L11.375 4.375L4.375 11.375H2.625V9.625L9.625 2.625Z" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ flexShrink: 0 }}>
      <rect x="5" y="5" width="7.5" height="7.5" rx="1.5" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M9 5V3.5C9 2.672 8.328 2 7.5 2H3.5C2.672 2 2 2.672 2 3.5V7.5C2 8.328 2.672 9 3.5 9H5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M2.667 2.667L13.333 13.333" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M2.667 13.333L13.333 2.667" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ── More Menu Dropdown ─────────────────────────────────────────────────────

function MoreMenu({ onRename, onCopy, onDelete, onClose, archived, canPurge }) {
  return (
    <DropdownMenu
      width="max-content"
      className="whitespace-nowrap"
      onClose={onClose}
      items={[
        ...(!archived ? [
        { key: 'rename', icon: <PencilIcon />, label: '重命名', onClick: onRename },
        { key: 'copy', icon: <CopyIcon />, label: '复制项目', onClick: onCopy },
        { key: 'delete', icon: <DeleteIcon size={16} color="currentColor" />, label: canPurge ? '归档' : '删除', onClick: () => onDelete(false) },
        ] : []),
        ...(canPurge ? [{ key: 'purge', icon: <DeleteIcon size={16} color="currentColor" />, label: '永久删除', danger: true, onClick: () => onDelete(true) }] : []),
      ]}
    />
  );
}

// ── Rename Modal ───────────────────────────────────────────────────────────

function RenameModal({ initialName, onConfirm, onCancel }) {
  const [value, setValue] = useState(initialName || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const savingRef = useRef(false);
  const cancel = () => { if (!savingRef.current) onCancel(); };
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  async function handleConfirm() {
    const trimmed = value.trim();
    if (!trimmed || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try { await onConfirm(trimmed); }
    catch (cause) { setError(cause.message || '保存项目名称失败，请重试'); }
    finally { savingRef.current = false; setSaving(false); }
  }

  function handleKeyDown(e) {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') handleConfirm();
    if (e.key === 'Escape') cancel();
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(0,0,0,0.5)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
      }}
      onClick={cancel}
    >
      <div
        style={{
          width: '400px',
          background: '#161616',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: '16px',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 24px',
            background: '#161616',
          }}
        >
          <span style={{ fontFamily: FONT_MEDIUM, fontWeight: 500, fontSize: '16px', lineHeight: '20px', color: '#FFFFFF' }}>
            重命名
          </span>
          <IconButton
            icon={<CloseIcon />}
            aria-label="关闭重命名弹窗"
            variant="secondary"
            size="small"
            onClick={cancel}
            className="size-[28px] rounded-[6px] border-0 bg-transparent p-0 shadow-none hover:bg-white-5 active:bg-white-10"
          />
        </div>

        {/* Input area */}
        <div style={{ padding: '8px 24px', background: '#161616' }}>
          <TextField
            label="项目名称"
            value={value}
            placeholder="请输入项目名称"
            maxLength={PROJECT_NAME_MAX_LENGTH}
            disabled={saving}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            inputRef={inputRef}
            wrapperClassName="gap-[4px]"
          />
        </div>

        {error && <p role="alert" className="px-[24px] text-text-secondary">{error}</p>}
        {/* Footer */}
        <ButtonGroup
          className="gap-[16px] px-[24px] py-[16px]"
          style={{ background: '#161616' }}
        >
          <TextButton disabled={saving} onClick={cancel}>取消</TextButton>
          <Button variant="primary" onClick={handleConfirm} disabled={saving || !value.trim()}>{saving ? '保存中…' : '确认'}</Button>
        </ButtonGroup>
      </div>
    </div>
  );
}

// ── Project Card ───────────────────────────────────────────────────────────

function NewProjectCard({ onClick }) {
  return <CreateCard onClick={onClick} label="新建项目" />;
}

function ProjectCard({ project, archived, canPurge, onRename, onCopy, onDelete, onOpen }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const moreRef = useRef(null);
  const canOperate = Boolean(onRename || onCopy || onDelete);

  function handleMoreClick(e) {
    e.stopPropagation();
    setMenuOpen((v) => !v);
  }

  function handleCardClick() {
    if (!menuOpen && !archived) onOpen?.(project);
  }

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      onClick={handleCardClick}
      style={{
        width: '100%',
        aspectRatio: '3/2',
        borderRadius: '8px',
        background: '#1D1E1E',
        border: `1px solid ${hovered ? 'rgba(255,255,255,0.22)' : '#FFFFFF14'}`,
        position: 'relative',
        overflow: 'visible',
        cursor: 'pointer',
        transform: pressed ? 'scale(0.985)' : 'scale(1)',
        transition: 'border-color 150ms, transform 120ms cubic-bezier(0.4, 0, 0.2, 1)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: '8px',
          overflow: 'hidden',
          background: project.cover ? 'transparent' : '#2A2B2B',
        }}
      >
        <img
          src={normalizeImageUrl(project.cover) || defaultCover}
          alt=""
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      </div>
      {hovered && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: '8px',
            background: 'rgba(255,255,255,0.04)',
            pointerEvents: 'none',
          }}
        />
      )}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height: '80px',
          background: 'linear-gradient(to top, #000000CC, transparent)',
          borderRadius: '0 0 8px 8px',
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          padding: '12px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0, flex: 1 }}>
          <span style={{ fontFamily: FONT_MEDIUM, fontSize: '14px', color: '#FFFFFF', lineHeight: '1.2', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {project.name}
          </span>
          <span style={{ fontFamily: FONT, fontSize: '12px', color: '#FFFFFF66' }}>
            {formatRelativeTime(project.created_at || project.updated_at || project.date)}
          </span>
        </div>
        {canOperate && (hovered || menuOpen) && (
          <div ref={moreRef} style={{ position: 'relative', flexShrink: 0, marginLeft: '8px' }}>
            <div
              onClick={handleMoreClick}
              onMouseEnter={(e) => { if (!menuOpen) e.currentTarget.style.background = 'rgba(0,0,0,0.55)'; }}
              onMouseLeave={(e) => { if (!menuOpen) e.currentTarget.style.background = 'rgba(0,0,0,0.40)'; }}
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                background: menuOpen ? 'rgba(0,0,0,0.65)' : 'rgba(0,0,0,0.40)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'background 120ms',
              }}
            >
              <MoreIcon />
            </div>
            {menuOpen && (
              <MoreMenu
                onRename={() => { setMenuOpen(false); onRename?.(project); }}
                onCopy={() => { setMenuOpen(false); onCopy?.(project); }}
                archived={archived}
                canPurge={canPurge}
                onDelete={(purge) => { setMenuOpen(false); onDelete?.(project, purge); }}
                onClose={() => setMenuOpen(false)}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────

export default function ProjectList({ title = '所有项目', projects = [], loading = false, error = '', onRetry, onNewProject, onRenameProject, onCopyProject, onDeleteProject, onOpenProject, status, onStatusChange }) {
  const archived = status === 'archived';
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [searchValue, setSearchValue] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchHovered, setSearchHovered] = useState(false);
  const [renameTarget, setRenameTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const filtered = projects.filter((p) =>
    p.name.toLowerCase().includes(searchValue.toLowerCase())
  );

  const searchBorderColor = searchFocused
    ? 'var(--color-input-border-focus)'
    : searchHovered
    ? 'var(--color-input-border-hover)'
    : '#FFFFFF14';

  return (
    <div style={{ flex: '1 1 0%', overflow: 'auto', padding: '0px 24px 24px 0px', height: '100%', boxSizing: 'border-box' }}>
      <div
        style={{
          borderRadius: '16px',
          padding: '16px 24px',
          background: 'rgb(22, 22, 22)',
          border: '1px solid rgba(255, 255, 255, 0.08)',
          minHeight: '100%',
          display: 'flex', flexDirection: 'column',
        }}
      >
        <RemoteReadStatus error={loading ? null : error} onRetry={onRetry} />
        {/* Header row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '16px',
          }}
        >
          <span style={{ fontFamily: FONT_MEDIUM, fontSize: '16px', color: '#FFFFFF' }}>{title}</span>
          {onStatusChange && <TextButton disabled={busy} onClick={() => onStatusChange(archived ? 'active' : 'archived')}>
            {archived ? '返回活动项目' : '查看已归档'}
          </TextButton>}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              height: '36px',
              width: '232px',
              paddingLeft: '12px',
              paddingRight: '6px',
              borderRadius: '8px',
              background: '#1D1E1E',
              border: `1px solid ${searchBorderColor}`,
              outline: '1px solid #00000080',
              outlineOffset: '0',
              transition: 'border-color 150ms',
            }}
            onMouseEnter={() => setSearchHovered(true)}
            onMouseLeave={() => setSearchHovered(false)}
          >
            <SearchIcon />
            <input
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              placeholder="搜索项目"
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                fontFamily: FONT,
                fontSize: '14px',
                color: '#FFFFFF',
                caretColor: '#2DC3E1',
              }}
            />
          </div>
        </div>

        {/* Card grid */}
        {loading ? <ListLoading /> : <AssetFolderGrid>
          {!archived && <NewProjectCard onClick={onNewProject} />}
          {filtered.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onRename={(p) => setRenameTarget(p)}
              onCopy={(p) => onCopyProject?.(p)}
              archived={archived}
              canPurge={Boolean(onStatusChange)}
              onDelete={(p, purge) => {
                setDeleteError('');
                setDeleteTarget({ ...p, purge, requestId: crypto.randomUUID() });
              }}
              onOpen={(p) => onOpenProject?.(p)}
            />
          ))}
        </AssetFolderGrid>}
      </div>

      {renameTarget && (
        <RenameModal
          initialName={renameTarget.name}
          onConfirm={async (newName) => {
            if (!onRenameProject) throw new Error('项目重命名暂不可用');
            await onRenameProject(renameTarget.id, newName);
            setRenameTarget(null);
          }}
          onCancel={() => setRenameTarget(null)}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          busy={busy}
          title={!onStatusChange ? '删除项目？' : deleteTarget.purge ? '永久删除项目？' : '归档项目？'}
          description={(!onStatusChange ? `确定删除「${deleteTarget.name}」吗？` : deleteTarget.purge
            ? `「${deleteTarget.name}」及其全部画布（含已归档）将永久删除，无法恢复。生成历史、独立副本和其他引用仍保留。`
            : `「${deleteTarget.name}」将移入已归档，仍占用存储空间。`) + deleteError}
          confirmText={!onStatusChange ? '删除' : deleteTarget.purge ? '永久删除' : '归档'}
          onConfirm={async () => {
            setBusy(true);
            try {
              await onDeleteProject(deleteTarget.id, deleteTarget);
              setDeleteTarget(null);
            } catch (cause) {
              setDeleteError(' ' + cause.message);
            } finally { setBusy(false); }
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
