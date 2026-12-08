/** 项目概况共用卡片：主体、分镜定稿和成片共享视觉，不持有业务请求。 */
import { useState } from 'react';
import { CharIcon, SceneIcon, PropIcon } from '../subject/SubjectTypeIcons';
const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const SUBJECT_TYPE_ICON = { char: (size) => <CharIcon size={size} />, scene: (size) => <SceneIcon size={size} />, prop: (size) => <PropIcon size={size} /> };
export default function SubjectImageCard({ children, placeholder, subject, type = 'char', selected = false, onClick }) {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);
  const hasImage = !!subject.imageUrl || Boolean(children);
  const placeholderIcon = SUBJECT_TYPE_ICON[type] ?? SUBJECT_TYPE_ICON.char;
  const isClickable = !!onClick;

  // ── 边框颜色：激活 > 悬停 > 默认 ──────────────────────────────
  const borderColor = selected
    ? '#2DC3E1'
    : hovered
    ? '#FFFFFF26'
    : '#FFFFFF14';

  // ── 背景色：有图时压暗按下；无图时亮化悬停/压暗按下 ──────────
  const bgColor = hasImage
    ? 'transparent'
    : pressed ? '#2A2B2B' : '#262727';

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => { setHovered(false); setPressed(false); }}
      onMouseDown={() => isClickable && setPressed(true)}
      onMouseUp={() => setPressed(false)}
      onClick={onClick}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      aria-label={isClickable ? subject.name || '查看详情' : undefined}
      onKeyDown={isClickable ? (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onClick(event); }
      } : undefined}
      style={{
        width: '100%',
        height: '140px',
        borderRadius: '8px',
        overflow: 'hidden',
        position: 'relative',
        background: bgColor,
        border: `1px solid ${borderColor}`,
        outline: selected ? '2px solid #2DC3E133' : 'none',
        outlineOffset: '1px',
        boxSizing: 'border-box',
        cursor: isClickable ? 'pointer' : 'default',
        transition: 'border-color 0.15s, background 0.12s',
        flexShrink: 0,
      }}
    >
      {/* 图片 */}
      {children || (hasImage && (
        <img
          src={subject.imageUrl}
          alt={subject.name || ''}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
            opacity: pressed ? 0.82 : 1,
            transition: 'opacity 0.12s',
          }}
        />
      ))}

      {/* 无图占位图标：水平居中，向上偏移避免与底部渐变重叠 */}
      {!hasImage && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, calc(-50% - 10px))',
          pointerEvents: 'none',
        }}>
          {placeholder || placeholderIcon(32)}
        </div>
      )}

      {/* 底部渐变 + 主体名称（始终渲染，匹配 Paper 设计稿） */}
      <div style={{
        position: 'absolute',
        bottom: -1,
        left: -1,
        right: -1,
        height: '73px',          // h-18.25 × 4px = 73px
        paddingTop: '18px',      // pt-4.5
        paddingBottom: '12px',   // pb-3
        paddingLeft: '16px',     // 原设计稿水平内边距 16px
        paddingRight: '16px',
        display: 'flex',
        alignItems: 'flex-end',
        backgroundImage: 'linear-gradient(in oklab 180deg, oklab(0% 0 0 / 0%) 0%, oklab(0% 0 0) 100%)',
        borderRadius: '0 0 8px 8px',
        pointerEvents: 'none',
      }}>
        <span style={{
          fontFamily: FONT,
          fontSize: '14px',
          lineHeight: '16px',
          color: '#FFFFFF',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          display: 'block',
          flex: 1,
          minWidth: 0,
        }}>
          {subject.name || '未命名'}
        </span>
      </div>

      {/* 悬停 / 按下蒙层（图片卡片用，无图卡片靠背景色变化表达） */}
      {hasImage && hovered && (
        <div style={{
          position: 'absolute',
          inset: 0,
          background: pressed ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.05)',
          pointerEvents: 'none',
          transition: 'background 0.12s',
        }} />
      )}
    </div>
  );
}
