/**
 * 2026-12-07 公共外观统一采用创作会话页的半透明填充和背景模糊。
 * 无业务输入卡外观层；编辑器和工具栏由调用方提供，禁用仅影响视觉。
 * 2026-09-21 从创作、剧本输入卡提取公共布局与状态样式。
 * 2026-09-23 统一接入 BorderBeam，保留业务插槽及原有尺寸。
 * 2026-09-23 聚焦时冻结边框动效，移除蓝色高亮；失焦后继续。
 */
import { createContext, useContext, useCallback, useMemo, useState } from 'react';
import { BorderBeam } from 'border-beam';
import './ComposerSurface.css';

// 调整节点大小时仅更新内容插槽，保持边框组件的配置和事件引用稳定。

const SurfaceContent = createContext(null);

function SurfaceSlots() {
  const { children, toolbar } = useContext(SurfaceContent);
  return <>
      <div className="composer-surface__backdrop" aria-hidden="true" />
      <div className="composer-surface__inner">
        <div className="composer-surface__body">{children}</div>
        <div className="composer-surface__toolbar">{toolbar}</div>
      </div>
  </>;
}

export default function ComposerSurface({
  width,
  focused = false,
  disabled = false,
  dimmed = disabled,
  stretch = false,
  beamActive = true,
  beamStrength = 0.7,
  beamColorVariant = 'colorful',
  children,
  toolbar,
}) {
  const [hovered, setHovered] = useState(false);
  const style = useMemo(() => ({ width, display: 'flex', overflow: 'visible' }), [width]);
  const enter = useCallback(() => { if (!disabled) setHovered(true); }, [disabled]);
  const leave = useCallback(() => setHovered(false), []);

  // 边框依赖子元素引用重置内部状态；内容通过上下文更新，拖动时不重建插槽。
  const surface = useMemo(() => <SurfaceSlots />, []);
  return (
    <SurfaceContent.Provider value={{ children, toolbar }}>
    <BorderBeam
      size="md"
      colorVariant={beamColorVariant}
      strength={beamStrength}
      active={beamActive && !disabled}
      theme="dark"
      borderRadius={20}
      className="composer-surface"
      data-focused={focused}
      data-hovered={hovered}
      data-dimmed={dimmed}
      data-stretch={stretch}
      style={style}
      onMouseEnter={enter}
      onMouseLeave={leave}
    >
      {surface}
    </BorderBeam>
    </SurfaceContent.Provider>
  );
}
