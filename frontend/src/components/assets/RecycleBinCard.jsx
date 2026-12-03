import { useState } from 'react';
import { File, Folder, Image, Music2, Video } from 'lucide-react';
import Checkbox from '../Checkbox';

const TYPE_NAME = {
  generation_history: '生成历史',
  file: '文件',
  folder: '文件夹',
};

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif', 'svg']);
const VIDEO_EXTENSIONS = new Set(['mp4', 'webm', 'mov', 'm4v']);
const AUDIO_EXTENSIONS = new Set(['mp3', 'wav', 'aac', 'm4a', 'flac', 'ogg']);

function itemExtension(name = '') {
  const match = String(name).match(/\.([a-z0-9]+)$/i);
  return match?.[1]?.toLowerCase() || '';
}

function getVisual(item) {
  if (item.root_type === 'folder') {
    return { Icon: Folder, label: '文件夹', iconClassName: 'text-[#E8C46A]' };
  }
  const extension = itemExtension(item.name);
  if (IMAGE_EXTENSIONS.has(extension)) {
    return { Icon: Image, label: '图片', iconClassName: 'text-[#63D4B3]' };
  }
  if (VIDEO_EXTENSIONS.has(extension)) {
    return { Icon: Video, label: '视频', iconClassName: 'text-[#6EC8FF]' };
  }
  if (AUDIO_EXTENSIONS.has(extension)) {
    return { Icon: Music2, label: '音频', iconClassName: 'text-[#C3A6FF]' };
  }
  return { Icon: File, label: TYPE_NAME[item.root_type] || '其他', iconClassName: 'text-white/45' };
}

function formatDeletedAt(value) {
  if (!value) return '删除时间未知';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '删除时间未知' : date.toLocaleString('zh-CN');
}

function getSecondaryText(item) {
  if (item.root_type === 'generation_history') {
    const sourceName = item.source_snapshot?.name;
    if (sourceName) return item.source_snapshot.source_deleted ? `${sourceName}（来源已删除）` : sourceName;
  }
  return item.original_path || '原路径未知';
}

export default function RecycleBinCard({ item, selected = false, onToggleSelect }) {
  const [hovered, setHovered] = useState(false);
  const { Icon, label, iconClassName } = getVisual(item);
  const name = item.name || '未命名';
  const rootType = TYPE_NAME[item.root_type] || item.root_type || '其他';
  const remainingDays = Number.isFinite(item.remaining_days) ? `${item.remaining_days} 天` : '剩余天数未知';

  function handleKeyDown(event) {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onToggleSelect?.();
  }

  return (
    <article
      role="button"
      tabIndex={0}
      aria-label={selected ? `取消选择${name}` : `选择${name}`}
      aria-pressed={selected}
      className={`group overflow-hidden rounded-xl border bg-[#202020] text-left transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-brand-main ${
        selected ? 'border-[#2DC3E1]' : 'border-white/10 hover:border-white/20'
      }`}
      onClick={() => onToggleSelect?.()}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="relative flex aspect-video items-center justify-center overflow-hidden border-b border-white/[0.06] bg-[radial-gradient(circle_at_50%_35%,rgba(255,255,255,0.09),transparent_62%)]">
        <Icon size={58} strokeWidth={1.15} className={iconClassName} aria-hidden="true" />
        {(hovered || selected) && (
          <span
            className="absolute left-2 top-2 z-[1]"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => event.stopPropagation()}
          >
            <Checkbox
              checked={selected}
              onChange={() => onToggleSelect?.()}
              aria-label={selected ? `取消选择${name}` : `选择${name}`}
            />
          </span>
        )}
        <span className="absolute right-2 top-2 rounded-[4px] bg-black/45 px-2 py-1 text-[11px] leading-none text-white/65">
          {label}
        </span>
      </div>
      <div className="space-y-2 p-4">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <h3 className="min-w-0 truncate text-[14px] leading-5 text-white/90" title={name}>{name}</h3>
          <span className="shrink-0 text-[12px] leading-5 text-white/35">{rootType}</span>
        </div>
        <p className="truncate text-[12px] leading-5 text-white/45" title={getSecondaryText(item)}>
          {getSecondaryText(item)}
        </p>
        <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-2 text-[12px] leading-5 text-white/35">
          <time dateTime={item.deleted_at || undefined} className="min-w-0 truncate" title={formatDeletedAt(item.deleted_at)}>
            {formatDeletedAt(item.deleted_at)}
          </time>
          <span className="shrink-0">{remainingDays}</span>
        </div>
      </div>
    </article>
  );
}
